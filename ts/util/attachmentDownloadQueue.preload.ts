// Copyright 2023 Signal Messenger, LLC
// SPDX-License-Identifier: AGPL-3.0-only

import type { MessageModel } from '../models/messages.dom.ts';

import { createLogger } from '../logging/log.std.ts';

import { DataWriter } from '../sql/Client.dom.ts';
import { getMessageById } from '../messages/getMessageById.dom.ts';
import { queueAttachmentDownloads } from './queueAttachmentDownloads.preload.ts';
import { postSaveUpdates } from './cleanup.preload.ts';
import { itemStorage } from '../textsecure/Storage.dom.ts';

const log = createLogger('attachmentDownloadQueue');

let isEnabled = true;
let attachmentDownloadQueue: Array<string> | undefined = [];
const queueEmptyCallbacks = new Set<() => void>();

export function shouldUseAttachmentDownloadQueue(): boolean {
  return isEnabled;
}

export function isAttachmentDownloadQueueEmpty(): boolean {
  return !(attachmentDownloadQueue ?? []).length;
}

export function registerQueueEmptyCallback(callback: () => void): void {
  queueEmptyCallbacks.add(callback);
}

function onQueueEmpty() {
  queueEmptyCallbacks.forEach(callback => callback());
  queueEmptyCallbacks.clear();
}

export function addToAttachmentDownloadQueue(
  idLog: string,
  message: MessageModel
): void {
  if (!attachmentDownloadQueue) {
    return;
  }

  attachmentDownloadQueue.unshift(message.id);

  log.info(
    `${idLog}: Adding to attachmentDownloadQueue`,
    message.get('sent_at')
  );
}

export async function flushAttachmentDownloadQueue(): Promise<void> {
  // NOTE: ts/models/messages.ts expects this global to become undefined
  // once we stop processing the queue.
  isEnabled = false;

  if (!attachmentDownloadQueue?.length) {
    onQueueEmpty();
    return;
  }

  // Queue every message, not just the newest few: an attachment we skip here
  // is lost once it expires from the transit tier, unless someone clicks it
  // in time.
  const messagesToSave: Array<MessageModel> = [];
  await Promise.all(
    attachmentDownloadQueue.map(async messageId => {
      // Not just the message cache: a long catch-up gives it time to evict
      // messages we queued at the start.
      const message = await getMessageById(messageId);
      if (!message) {
        log.warn('message not found, maybe it was deleted?');
        return;
      }

      const shouldSave = await queueAttachmentDownloads(message, {
        isManualDownload: false,
      });
      if (shouldSave) {
        messagesToSave.push(message);
      }
    })
  );

  log.info(
    `Queued attachment downloads for ${attachmentDownloadQueue.length} messages`
  );

  await DataWriter.saveMessages(
    messagesToSave.map(message => message.attributes),
    {
      ourAci: itemStorage.user.getCheckedAci(),
      postSaveUpdates,
    }
  );

  attachmentDownloadQueue = undefined;
  onQueueEmpty();
}
