// Copyright 2026 Signal Messenger, LLC
// SPDX-License-Identifier: AGPL-3.0-only

import { createLogger } from '../logging/log.std.ts';
import * as Errors from '../types/errors.std.ts';
import { DataReader } from '../sql/Client.dom.ts';
import { getMessageById } from '../messages/getMessageById.dom.ts';
import { AttachmentDownloadManager } from '../jobs/AttachmentDownloadManager.preload.ts';
import { DAY } from './durations/index.std.ts';
import { drop } from './drop.std.ts';
import { getMessageQueueTime } from './getMessageQueueTime.std.ts';
import { handleAttachmentDownloadsForNewMessage } from './queueAttachmentDownloads.preload.ts';

const log = createLogger('attachmentDownloadSweep');

let isStarted = false;

// Once we've caught up after starting, and then every day, handle recent
// messages whose attachments have neither a file nor a download job as if
// they had just come in, so that we download them before the transit tier
// drops them. That covers messages that came in while we caught up but that
// flushAttachmentDownloadQueue didn't queue, downloads that gave up after
// their last attempt, and attachments that the primary uploaded again after
// we stopped waiting for its answer.
export function startAttachmentDownloadSweeps(): void {
  if (isStarted) {
    return;
  }
  isStarted = true;

  drop(sweep());
  setInterval(() => drop(sweep()), DAY);
}

async function sweep(): Promise<void> {
  let messageIds: Array<string>;
  try {
    // Let the query see the jobs queued just before, as by the startup flush
    await AttachmentDownloadManager.saveBatchedJobs();
    messageIds = await DataReader.getMessageIdsWithUndownloadedAttachments({
      // Generous, like the cutoff for backup imports in
      // AttachmentDownloadManager, so as to cover whatever the transit tier
      // may still have
      sentAfter: Date.now() - 2 * getMessageQueueTime(),
    });
  } catch (error) {
    log.error('failed to find messages', Errors.toLogFormat(error));
    return;
  }
  log.info(`${messageIds.length} messages with undownloaded attachments`);

  // One at a time, so as not to compete much with whatever else is going on
  for (const messageId of messageIds) {
    try {
      // oxlint-disable-next-line no-await-in-loop
      const message = await getMessageById(messageId);
      const conversation =
        message &&
        window.ConversationController.get(message.get('conversationId'));
      if (message && conversation) {
        // oxlint-disable-next-line no-await-in-loop
        await handleAttachmentDownloadsForNewMessage(message, conversation);
      }
    } catch (error) {
      log.error(`failed for message ${messageId}`, Errors.toLogFormat(error));
    }
  }

  // The query leaves out what the transit tier no longer has
  try {
    await AttachmentDownloadManager.repeatQuietBackfillRequests();
  } catch (error) {
    log.error('failed to repeat requests', Errors.toLogFormat(error));
  }
}
