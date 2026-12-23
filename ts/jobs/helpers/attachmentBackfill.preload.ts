// Copyright 2025 Signal Messenger, LLC
// SPDX-License-Identifier: AGPL-3.0-only

import lodash from 'lodash';

import type { AttachmentBackfillResponseSyncEvent } from '../../textsecure/messageReceiverEvents.std.ts';
import { MessageSender } from '../../textsecure/SendMessage.preload.ts';
import { createLogger } from '../../logging/log.std.ts';
import * as Errors from '../../types/errors.std.ts';
import type { ReadonlyMessageAttributesType } from '../../model-types.std.ts';
import { itemStorage } from '../../textsecure/Storage.dom.ts';
import type { StorageAccessType } from '../../types/StorageKeys.std.ts';
import type { AttachmentType } from '../../types/Attachment.std.ts';
import {
  isDownloading,
  isDownloaded,
  getUndownloadedAttachmentSignature,
} from '../../util/Attachment.std.ts';
import {
  type MessageAttachmentType,
  AttachmentDownloadUrgency,
} from '../../types/AttachmentDownload.std.ts';
import { AttachmentDownloadSource } from '../../sql/Interface.std.ts';
import { APPLICATION_OCTET_STREAM } from '../../types/MIME.std.ts';
import {
  getConversationIdentifier,
  getAddressableMessage,
  findMessageFromTarget,
} from '../../util/syncIdentifiers.dom.ts';
import { strictAssert } from '../../util/assert.std.ts';
import { drop } from '../../util/drop.std.ts';
import { missingCaseError } from '../../util/missingCaseError.std.ts';
import { isStagingServer } from '../../util/isStagingServer.dom.ts';
import {
  ensureBodyAttachmentsAreSeparated,
  queueAttachmentDownloads,
} from '../../util/queueAttachmentDownloads.preload.ts';
import { SECOND, WEEK } from '../../util/durations/index.std.ts';
import { showDownloadFailedToast } from '../../util/showDownloadFailedToast.dom.ts';
import { singleProtoJobQueue } from '../singleProtoJobQueue.preload.ts';
import { MessageModel } from '../../models/messages.dom.ts';
import { getMessageById } from '../../messages/getMessageById.dom.ts';
import { addAttachmentToMessage } from '../../messageModifiers/AttachmentDownloads.preload.ts';
import { SignalService as Proto } from '../../protobuf/index.std.ts';
import * as RemoteConfig from '../../RemoteConfig.std.ts';
import { isTestOrMockEnvironment } from '../../environment.std.ts';
import { BackfillFailureModalKind } from '../../components/BackfillFailureModal.dom.tsx';
import { markAttachmentAsErrored } from '../../util/attachments/markAttachmentAsErrored.std.ts';
import { isOlderThan } from '../../util/timestamp.std.ts';
import { isReservedConversation } from '../../util/isReservedConversation.dom.ts';

const { omit } = lodash;

const log = createLogger('attachmentBackfill');

const REQUEST_TIMEOUT = isTestOrMockEnvironment() ? 5 * SECOND : 10 * SECOND;

// How long to wait for an answer before repeating a quiet request, and how often
// to send one at most
const QUIET_REQUEST_INTERVAL = WEEK;
const MAX_QUIET_REQUESTS = 5;

const PLACEHOLDER_ATTACHMENT: AttachmentType = {
  error: true,
  contentType: APPLICATION_OCTET_STREAM,
  size: 0,
};

function isMessageErased(message: MessageModel): boolean {
  if (message.get('isErased')) {
    return true;
  }
  return message.get('deletedForEveryone') === true;
}

function isBackfillEnabled(): boolean {
  if (window.ConversationController.areWePrimaryDevice()) {
    return false;
  }
  if (isStagingServer() || isTestOrMockEnvironment()) {
    return true;
  }
  if (RemoteConfig.isEnabled('desktop.internalUser')) {
    return true;
  }
  const ourConversation = window.ConversationController.getOurConversation();
  return ourConversation?.get('capabilities')?.attachmentBackfill === true;
}

// We make `quiet` requests on our own rather than for a click. They show no
// failures and mark no attachment as pending. The primary may be offline for
// days, so we remember them across restarts until it answers.
function getQuietRequests(): StorageAccessType['quietBackfillRequests'] {
  return itemStorage.get('quietBackfillRequests', {});
}

async function setQuietRequest(
  messageId: string,
  request: { askedAt: number; count: number }
): Promise<void> {
  await itemStorage.put('quietBackfillRequests', {
    ...getQuietRequests(),
    [messageId]: request,
  });
}

async function forgetQuietRequest(messageId: string): Promise<void> {
  await itemStorage.put(
    'quietBackfillRequests',
    omit(getQuietRequests(), messageId)
  );
}

export class AttachmentBackfill {
  // The requests made for a click
  readonly #pendingRequests = new Map<
    ReadonlyMessageAttributesType['id'],
    NodeJS.Timeout
  >();

  // A quiet request can get lost: we may have had no other device then, given
  // up sending it, or replaced the primary before it answered.
  public async repeatQuietRequests(): Promise<void> {
    if (
      !isBackfillEnabled() ||
      !window.ConversationController.doWeHaveOtherDevices()
    ) {
      return;
    }
    for (const [messageId, { askedAt, count }] of Object.entries(
      getQuietRequests()
    )) {
      if (!isOlderThan(askedAt, QUIET_REQUEST_INTERVAL)) {
        continue;
      }
      // oxlint-disable no-await-in-loop
      const message = await getMessageById(messageId);
      if (getQuietRequests()[messageId] == null) {
        // The primary answered meanwhile
        continue;
      }
      if (message == null || count >= MAX_QUIET_REQUESTS) {
        await forgetQuietRequest(messageId);
        continue;
      }
      await setQuietRequest(messageId, {
        askedAt: Date.now(),
        count: count + 1,
      });
      try {
        await this.#send(message.attributes, { quiet: true });
      } catch (error) {
        log.error(
          `repeatQuietRequests: failed for ${messageId}`,
          Errors.toLogFormat(error)
        );
      }
      // oxlint-enable no-await-in-loop
    }
  }

  public async request(
    message: ReadonlyMessageAttributesType,
    { quiet = false }: { quiet?: boolean } = {}
  ): Promise<void> {
    if (quiet) {
      // The answer will be about all of the message's attachments
      if (getQuietRequests()[message.id] != null) {
        return;
      }
      await setQuietRequest(message.id, { askedAt: Date.now(), count: 1 });
    }
    if (this.#pendingRequests.has(message.id)) {
      return;
    }
    await this.#send(message, { quiet });
  }

  async #send(
    message: ReadonlyMessageAttributesType,
    { quiet }: { quiet: boolean }
  ): Promise<void> {
    if (!window.ConversationController.doWeHaveOtherDevices()) {
      log.info(
        'attachmentBackfill: We have no other devices; not sending sync message'
      );
      return;
    }

    const convo = window.ConversationController.get(message.conversationId);
    strictAssert(convo != null, 'Missing message conversation');

    if (isReservedConversation(convo.attributes)) {
      log.info(
        'attachmentBackfill: reserved conversation; not sending sync request'
      );
      return;
    }

    const addr = getAddressableMessage(message);
    if (addr == null) {
      throw new Error('No address for message');
    }

    if (!quiet) {
      this.#pendingRequests.set(message.id, this.#startTimeout(message.id));
    }

    await singleProtoJobQueue.add(
      MessageSender.getAttachmentBackfillSyncMessage(
        getConversationIdentifier(convo.attributes),
        addr
      )
    );
  }

  public async handleResponse({
    timestamp,
    response,
  }: AttachmentBackfillResponseSyncEvent): Promise<void> {
    let logId = `onAttachmentBackfillResponseSync(${timestamp})`;
    if (!isBackfillEnabled()) {
      log.info(`${logId}: disabled`);
      return;
    }

    log.info(`${logId}: start`);

    const {
      Error: ErrorEnum,
      AttachmentData: { Status },
    } = Proto.SyncMessage.AttachmentBackfillResponse;

    const attributes = await findMessageFromTarget(response);
    if (attributes == null) {
      log.error(`${logId}: message not found`);
      return;
    }

    const message = window.MessageCache.register(new MessageModel(attributes));
    logId += `(${message.get('sent_at')})`;

    const pendingRequest = this.#pendingRequests.get(message.id);
    if (pendingRequest != null) {
      clearTimeout(pendingRequest);
    }
    const hadQuietRequest = getQuietRequests()[message.id] != null;
    const isQuiet = hadQuietRequest && pendingRequest == null;

    if ('error' in response) {
      if (hadQuietRequest) {
        await forgetQuietRequest(message.id);
      }

      // Don't show error if we didn't request the data or already timed out
      if (pendingRequest == null) {
        return;
      }

      // Or later clicks wouldn't ask again, and the spinners would stay
      this.#pendingRequests.delete(message.id);
      await this.#clearPending(message);

      if (response.error === ErrorEnum.MESSAGE_NOT_FOUND) {
        window.reduxActions.globalModals.showBackfillFailureModal(
          BackfillFailureModalKind.NotFound
        );
      } else {
        throw missingCaseError(response.error);
      }
      return;
    }

    if (isMessageErased(message)) {
      log.warn(`${logId}: message was erased, ignoring response`);
      this.#pendingRequests.delete(message.id);
      if (hadQuietRequest) {
        await forgetQuietRequest(message.id);
      }
      return;
    }

    // IMPORTANT: no awaits until we finish modifying attachments

    // Since we are matching remote attachments with local attachments we need
    // to make sure things are normalized before starting.
    message.set(
      ensureBodyAttachmentsAreSeparated(message.attributes, {
        logId,
        logger: log,
      })
    );

    // We will be potentially modifying these attachments below
    let updatedSticker = message.get('sticker');
    let updatedBodyAttachment = message.get('bodyAttachment');
    const updatedAttachments = message.get('attachments')?.slice() ?? [];
    let changeCount = 0;

    // If `true` - show a toast at the end of the process
    let showToast = false;
    let shouldRepeatQuietRequest = false;

    const attachmentSignaturesToDownload = new Set<string>();

    // The primary sends a terminal error even if only its upload failed. A click
    // shows the failure and won't ask again. If nobody clicked this attachment,
    // but we made a quiet request, leave the attachment as it is, so that a click
    // or repeatQuietRequests can still ask.
    const markAsFailed = (attachment: AttachmentType) => {
      if (hadQuietRequest && !isDownloading(attachment)) {
        shouldRepeatQuietRequest = true;
        return attachment;
      }
      showToast = true;
      return markAttachmentAsErrored(attachment, 'backfill-terminal-error');
    };

    // Track number of pending attachments to decide when the request is
    // fully processed by the phone.
    let pendingCount = 0;

    const remoteAttachments = response.attachments.slice();
    if (updatedSticker?.data != null) {
      const remoteSticker = remoteAttachments.shift();
      if (remoteSticker == null) {
        log.error(`${logId}: no attachment for sticker`);
        return;
      }

      const existing = updatedSticker.data;
      if (isDownloaded(existing)) {
        log.info(`${logId}: not updating, sticker downloaded`);
      } else if ('status' in remoteSticker) {
        if (remoteSticker.status === Status.PENDING) {
          pendingCount += 1;
          // Keep sticker as is
        } else if (remoteSticker.status === Status.TERMINAL_ERROR) {
          changeCount += 1;
          updatedSticker = {
            ...updatedSticker,
            data: markAsFailed(existing),
          };
        } else {
          throw missingCaseError(remoteSticker.status);
        }
      } else {
        // If the attachment is not in pending state and we didn't make a quiet
        // request - we got a response for other device's backfill request.
        // Update the CDN info without queueing a download.
        if (hadQuietRequest || isDownloading(updatedSticker.data)) {
          attachmentSignaturesToDownload.add(
            getUndownloadedAttachmentSignature(remoteSticker.attachment)
          );
        }
        updatedSticker = {
          ...updatedSticker,
          data: remoteSticker.attachment,
        };
        changeCount += 1;
      }
    }

    // Pad local attachments until they match remote
    let padding = 0;
    while (updatedAttachments.length < remoteAttachments.length) {
      updatedAttachments.push(PLACEHOLDER_ATTACHMENT);
      changeCount += 1;
      padding += 1;
    }

    if (padding !== 0) {
      log.warn(`${logId}: padded with ${padding} attachments`);
    }

    if (response.longText != null) {
      if (updatedBodyAttachment == null) {
        updatedBodyAttachment = PLACEHOLDER_ATTACHMENT;
        changeCount += 1;
        log.warn(`${logId}: padded with a body attachment`);
      }

      if (isDownloaded(updatedBodyAttachment)) {
        log.info(`${logId}: not updating long body`);
      } else if ('status' in response.longText) {
        if (response.longText.status === Status.PENDING) {
          // Keep attachment as is
          pendingCount += 1;
        } else if (response.longText.status === Status.TERMINAL_ERROR) {
          changeCount += 1;
          updatedBodyAttachment = markAsFailed(updatedBodyAttachment);
        } else {
          throw missingCaseError(response.longText.status);
        }
      } else {
        // See sticker handling code above for the reasoning
        if (hadQuietRequest || isDownloading(updatedBodyAttachment)) {
          attachmentSignaturesToDownload.add(
            getUndownloadedAttachmentSignature(response.longText.attachment)
          );
        }
        updatedBodyAttachment = response.longText.attachment;
        changeCount += 1;
      }
    }

    for (const [index, entry] of remoteAttachments.entries()) {
      const existing = updatedAttachments[index];

      if (isDownloaded(existing)) {
        log.info(`${logId}: not updating ${index}, downloaded`);
        continue;
      }

      if ('status' in entry) {
        if (entry.status === Status.PENDING) {
          // Keep attachment as is
          pendingCount += 1;
        } else if (entry.status === Status.TERMINAL_ERROR) {
          changeCount += 1;
          // @ts-expect-error - broken after renaming model-types
          updatedAttachments[index] = markAsFailed(existing);
        } else {
          throw missingCaseError(entry.status);
        }
        continue;
      }

      changeCount += 1;

      // See sticker handling code above for the reasoning
      if (hadQuietRequest || isDownloading(existing)) {
        attachmentSignaturesToDownload.add(
          getUndownloadedAttachmentSignature(entry.attachment)
        );
      }
      updatedAttachments[index] = entry.attachment;
    }

    if (showToast) {
      log.warn(`${logId}: showing toast`);
      showDownloadFailedToast(message.id);
    }

    if (pendingCount === 0) {
      log.info(`${logId}: no pending attachments, fulfilled`);
      this.#pendingRequests.delete(message.id);
    }
    // If the primary couldn't upload something, ask again later
    const shouldForgetQuietRequest =
      hadQuietRequest && pendingCount === 0 && !shouldRepeatQuietRequest;

    if (changeCount === 0) {
      log.info(`${logId}: no changes`);
      if (shouldForgetQuietRequest) {
        await forgetQuietRequest(message.id);
      }
      return;
    }

    log.info(`${logId}: updating ${changeCount} attachments`);
    message.set({
      attachments: updatedAttachments,
      bodyAttachment: updatedBodyAttachment,
      sticker: updatedSticker,
      editHistory: message.get('editHistory')?.map(edit => ({
        ...edit,
        attachments: updatedAttachments,
      })),
    });

    // It is fine to await below this line
    if (attachmentSignaturesToDownload.size) {
      log.info(
        `${logId}: queueing ${attachmentSignaturesToDownload.size} download(s)`
      );
      // For a quiet request, download them as if the message had just come in,
      // except for the source: with BACKFILL, we don't ask the primary again if
      // the new location doesn't work either, which could go on forever.
      await queueAttachmentDownloads(message, {
        source: AttachmentDownloadSource.BACKFILL,
        urgency: isQuiet
          ? AttachmentDownloadUrgency.STANDARD
          : AttachmentDownloadUrgency.IMMEDIATE,
        signaturesToQueue: attachmentSignaturesToDownload,
        isManualDownload: !isQuiet,
      });
    }

    // Save after queueing because queuing might update attributes
    await window.MessageCache.saveMessage(message.attributes);
    if (shouldForgetQuietRequest) {
      await forgetQuietRequest(message.id);
    }
  }

  public static canRequestForAttachment({
    attachment,
    attachmentType,
    isStory,
  }: {
    attachment: AttachmentType;
    attachmentType: MessageAttachmentType;
    isStory: boolean;
  }): boolean {
    if (attachment.backfillError) {
      return false;
    }
    if (isStory) {
      return false;
    }
    switch (attachmentType) {
      // Supported
      case 'long-message':
        break;
      case 'attachment':
        break;
      case 'sticker':
        break;

      // Not supported
      case 'contact':
        return false;
      case 'preview':
        return false;
      case 'quote':
        return false;

      default:
        throw missingCaseError(attachmentType);
    }

    return isBackfillEnabled();
  }

  #startTimeout(messageId: string): NodeJS.Timeout {
    return setTimeout(() => drop(this.#onTimeout(messageId)), REQUEST_TIMEOUT);
  }

  async #onTimeout(messageId: string): Promise<void> {
    const message = await getMessageById(messageId);

    this.#pendingRequests.delete(messageId);

    // Message already removed
    if (message == null) {
      return;
    }

    const logId = `attachmentBackfill.onTimeout(${message.get('sent_at')})`;
    log.info(`${logId}: onTimeout`);

    if (isMessageErased(message)) {
      log.warn(`${logId}: message was erased, ignoring timeout`);
      return;
    }

    await this.#clearPending(message);

    window.reduxActions.globalModals.showBackfillFailureModal(
      BackfillFailureModalKind.Timeout
    );
  }

  async #clearPending(message: MessageModel): Promise<void> {
    const logId = `attachmentBackfill.clearPending(${message.get('sent_at')})`;

    const bodyAttachment = message.get('bodyAttachment');
    if (bodyAttachment != null && isDownloading(bodyAttachment)) {
      log.info(`${logId}: clearing long text download`);
      await addAttachmentToMessage(
        message.id,
        {
          ...bodyAttachment,
          pending: false,
        },
        'attachmentBackfillTimeout',
        { type: 'long-message' }
      );
    }

    const sticker = message.get('sticker');
    if (sticker?.data != null && isDownloading(sticker.data)) {
      log.info(`${logId}: clearing long text download`);
      await addAttachmentToMessage(
        message.id,
        {
          ...sticker.data,
          pending: false,
        },
        'attachmentBackfillTimeout',
        { type: 'sticker' }
      );
    }

    const pendingAttachments = (message.get('attachments') ?? []).filter(
      isDownloading
    );

    if (pendingAttachments.length !== 0) {
      log.info(
        `${logId}: clearing attachment downloads ${pendingAttachments.length}`
      );
      await Promise.all(
        pendingAttachments.map(attachment => {
          return addAttachmentToMessage(
            message.id,
            {
              ...attachment,
              pending: false,
            },
            'attachmentBackfillTimeout',
            { type: 'attachment' }
          );
        })
      );
    }
  }
}
