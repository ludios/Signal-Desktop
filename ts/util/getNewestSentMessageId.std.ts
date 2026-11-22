// Copyright 2026 Signal Messenger, LLC
// SPDX-License-Identifier: AGPL-3.0-only

import type { LastMessageStatus } from '../model-types.std.ts';
import { RECEIPT_STATUSES } from './getNewestReceiptMessageId.std.ts';

type MessageType = Readonly<{
  deletedForEveryone?: boolean;
  direction?: 'incoming' | 'outgoing';
  status?: LastMessageStatus;
  // When it was sent
  timestamp: number;
}>;

/**
 * Of the messages with the given ids, oldest first, the newest that shows a
 * sent checkmark (no receipt yet), unless a message with a receipt comes
 * after it, or one that someone else sent after it: either means the
 * message likely got through, and its receipt will likely never come. Ids
 * are in the order messages arrived, so a message from someone else that
 * arrived later but was sent earlier doesn't count. The IRC layout hides
 * other sent checkmarks, as noise, unless a row is focused or has a popup
 * open.
 */
export function getNewestSentMessageId(
  ids: ReadonlyArray<string>,
  getMessage: (id: string) => MessageType | undefined
): string | undefined {
  let newestIncomingTimestamp = -Infinity;
  for (const id of ids.toReversed()) {
    const message = getMessage(id);
    if (message == null) {
      continue;
    }
    if (RECEIPT_STATUSES.has(message.status)) {
      return undefined;
    }
    if (message.direction === 'incoming') {
      newestIncomingTimestamp = Math.max(
        newestIncomingTimestamp,
        message.timestamp
      );
      continue;
    }
    // A message deleted for everyone has no checkmark
    if (!message.deletedForEveryone && message.status === 'sent') {
      return message.timestamp >= newestIncomingTimestamp ? id : undefined;
    }
  }
  return undefined;
}
