// Copyright 2026 Signal Messenger, LLC
// SPDX-License-Identifier: AGPL-3.0-only

import { assert } from 'chai';
import * as sinon from 'sinon';
import { v7 as generateUuid } from 'uuid';

import { AttachmentDownloadManager } from '../../jobs/AttachmentDownloadManager.preload.ts';
import { AttachmentBackfill } from '../../jobs/helpers/attachmentBackfill.preload.ts';
import { singleProtoJobQueue } from '../../jobs/singleProtoJobQueue.preload.ts';
import { MessageModel } from '../../models/messages.dom.ts';
import { SignalService as Proto } from '../../protobuf/index.std.ts';
import { AttachmentDownloadSource } from '../../sql/Interface.std.ts';
import { DataReader, DataWriter } from '../../sql/Client.dom.ts';
import {
  testAttachmentDigest,
  testAttachmentKey,
} from '../../test-helpers/attachments.node.ts';
import { generateAci } from '../../test-helpers/serviceIdUtils.std.ts';
import type {
  AttachmentBackfillAttachmentType,
  AttachmentBackfillResponseSyncEventData,
} from '../../textsecure/messageReceiverEvents.std.ts';
import { AttachmentBackfillResponseSyncEvent } from '../../textsecure/messageReceiverEvents.std.ts';
import type { ProcessedAttachment } from '../../textsecure/Types.d.ts';
import { itemStorage } from '../../textsecure/Storage.dom.ts';
import { AttachmentDownloadUrgency } from '../../types/AttachmentDownload.std.ts';
import type { AttachmentType } from '../../types/Attachment.std.ts';
import { IMAGE_JPEG } from '../../types/MIME.std.ts';
import type { AciString } from '../../types/ServiceId.std.ts';
import { MEBIBYTE } from '../../types/AttachmentSize.std.ts';
import { markAttachmentAsErrored } from '../../util/attachments/markAttachmentAsErrored.std.ts';

const { Status } = Proto.SyncMessage.AttachmentBackfillResponse.AttachmentData;

describe('AttachmentBackfill', () => {
  let sandbox: sinon.SinonSandbox;
  let addJob: sinon.SinonStub;
  let theirAci: AciString;
  let conversationId: string;
  let backfill: AttachmentBackfill;

  beforeEach(async () => {
    await DataWriter.removeAll();
    await itemStorage.user.setAciAndDeviceId(generateAci(), 2);
    window.ConversationController.reset();
    await window.ConversationController.load();
    theirAci = generateAci();
    const conversation = await window.ConversationController.getOrCreateAndWait(
      theirAci,
      'private'
    );
    conversationId = conversation.id;

    sandbox = sinon.createSandbox();
    sandbox
      .stub(window.ConversationController, 'areWePrimaryDevice')
      .returns(false);
    sandbox
      .stub(window.ConversationController, 'doWeHaveOtherDevices')
      .returns(true);
    sandbox.stub(singleProtoJobQueue, 'add').resolves();
    addJob = sandbox
      .stub(AttachmentDownloadManager, 'addJob')
      .callsFake(async ({ attachment }) => ({ ...attachment, pending: true }));
    backfill = new AttachmentBackfill();
  });

  afterEach(async () => {
    sandbox.restore();
    await DataWriter.removeAll();
    await itemStorage.fetch({ DataReader, DataWriter });
  });

  function getPointer(size = 128): ProcessedAttachment {
    return {
      cdnKey: generateUuid(),
      cdnNumber: 3,
      contentType: IMAGE_JPEG,
      digest: testAttachmentDigest(),
      key: testAttachmentKey(),
      size,
    };
  }

  // What's left of an attachment that the transit tier no longer has
  function getExpired(): AttachmentType {
    return markAttachmentAsErrored(
      getPointer(),
      'undownloadable-from-transit-tier'
    );
  }

  async function saveMessage(
    attachments: Array<AttachmentType>
  ): Promise<MessageModel> {
    const now = Date.now();
    const message = window.MessageCache.register(
      new MessageModel({
        id: generateUuid(),
        attachments,
        conversationId,
        received_at: 1,
        received_at_ms: now,
        sent_at: now,
        sourceServiceId: theirAci,
        timestamp: now,
        type: 'incoming',
      })
    );
    await window.MessageCache.saveMessage(message.attributes, {
      forceSave: true,
    });
    return message;
  }

  async function answer(
    message: MessageModel,
    attachments: Array<AttachmentBackfillAttachmentType>
  ): Promise<void> {
    const response: AttachmentBackfillResponseSyncEventData = {
      targetConversation: { type: 'aci', aci: theirAci },
      targetMessage: {
        type: 'aci',
        authorAci: theirAci,
        sentAt: message.get('sent_at'),
      },
      attachments,
      longText: undefined,
    };
    await backfill.handleResponse(
      new AttachmentBackfillResponseSyncEvent(
        response,
        Date.now(),
        generateUuid(),
        () => undefined
      )
    );
  }

  describe('after a quiet request', () => {
    it('downloads what the primary uploaded, as a backfill', async () => {
      const message = await saveMessage([getExpired(), getExpired()]);
      await backfill.request(message.attributes, { quiet: true });

      // Over the server's default maximum size for automatic downloads
      const pointers = [getPointer(), getPointer(500 * MEBIBYTE)];
      await answer(
        message,
        pointers.map(attachment => ({ attachment }))
      );

      assert.deepEqual(
        addJob.args.map(([job]) => ({
          cdnKey: job.attachment.cdnKey,
          isManualDownload: job.isManualDownload,
          source: job.source,
          urgency: job.urgency,
        })),
        pointers.map(({ cdnKey }) => ({
          cdnKey,
          isManualDownload: false,
          source: AttachmentDownloadSource.BACKFILL,
          urgency: AttachmentDownloadUrgency.STANDARD,
        }))
      );
    });

    it('lets a click ask again for what the primary could not upload', async () => {
      const expired = getExpired();
      const message = await saveMessage([expired]);
      await backfill.request(message.attributes, { quiet: true });

      await answer(message, [{ status: Status.TERMINAL_ERROR }]);

      assert.deepEqual(message.get('attachments'), [expired]);
    });
  });
});
