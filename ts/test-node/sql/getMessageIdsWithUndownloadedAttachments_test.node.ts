// Copyright 2026 Signal Messenger, LLC
// SPDX-License-Identifier: AGPL-3.0-only

import { cwd } from 'node:process';
import { assert } from 'chai';

import type { WritableDB } from '../../sql/Interface.std.ts';
import type { AttachmentType } from '../../types/Attachment.std.ts';
import { DataReader, DataWriter, setupTests } from '../../sql/Server.node.ts';
import { IMAGE_JPEG } from '../../types/MIME.std.ts';
import { createAttachmentDownloadJob } from '../../test-helpers/attachmentDownloads.std.ts';
import { generateAci } from '../../test-helpers/serviceIdUtils.std.ts';
import { createDB } from './helpers.node.ts';

describe('SQL/getMessageIdsWithUndownloadedAttachments', () => {
  const ourAci = generateAci();
  const sentAfter = 1000;

  let db: WritableDB;

  beforeEach(() => {
    db = createDB();
    setupTests(db, { userDataPath: cwd() });
  });

  afterEach(() => {
    db.close();
  });

  function saveMessage(
    id: string,
    sentAt: number,
    attachments: Array<Partial<AttachmentType>>
  ): void {
    DataWriter.saveMessage(
      db,
      {
        id,
        type: 'incoming',
        conversationId: 'conversationId',
        sent_at: sentAt,
        received_at: sentAt,
        timestamp: sentAt,
        attachments: attachments.map(attachment => ({
          size: 128,
          contentType: IMAGE_JPEG,
          cdnKey: 'cdnKey',
          cdnNumber: 3,
          ...attachment,
        })),
      },
      { forceSave: true, ourAci }
    );
  }

  function getMessageIds(): Array<string> {
    return DataReader.getMessageIdsWithUndownloadedAttachments(db, {
      sentAfter,
    });
  }

  it('returns messages with an attachment the transit tier may still have', () => {
    saveMessage('undownloaded', sentAfter + 1, [{}]);
    saveMessage('downloaded', sentAfter + 1, [{ path: 'path' }]);
    saveMessage('errored', sentAfter + 1, [{ error: true }]);
    saveMessage('withoutCdnKey', sentAfter + 1, [{ cdnKey: undefined }]);
    saveMessage('tooOld', sentAfter, [{}]);

    assert.deepStrictEqual(getMessageIds(), ['undownloaded']);
  });

  it('skips messages with a download job', () => {
    saveMessage('queued', sentAfter + 1, [{}, {}]);
    DataWriter.saveAttachmentDownloadJob(
      db,
      createAttachmentDownloadJob(0, { messageId: 'queued' })
    );

    assert.deepStrictEqual(getMessageIds(), []);
  });

  it('returns a message once, whatever else it has', () => {
    saveMessage('mixed', sentAfter + 1, [{}, {}, { path: 'path' }]);

    assert.deepStrictEqual(getMessageIds(), ['mixed']);
  });
});
