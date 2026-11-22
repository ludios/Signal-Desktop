// Copyright 2026 Signal Messenger, LLC
// SPDX-License-Identifier: AGPL-3.0-only

import type { LastMessageStatus } from '../model-types.std.ts';
import { RECEIPT_STATUSES } from './getNewestReceiptMessageId.std.ts';

type MessageType = Readonly<{
  deletedForEveryone?: boolean;
  direction?: 'incoming' | 'outgoing';
  status?: LastMessageStatus;
}>;

/**
 * Of the messages with the given ids, oldest first, the newest that shows a
 * sent checkmark (no receipt yet), unless a message with a receipt or one
 * from someone else comes after it: either means the message got through,
 * and its receipt will likely never come. The IRC layout hides other sent
 * checkmarks, as noise, unless a row is focused or has a popup open.
 */
export function getNewestSentMessageId(
  ids: ReadonlyArray<string>,
  getMessage: (id: string) => MessageType | undefined
): string | undefined {
  for (const id of ids.toReversed()) {
    const message = getMessage(id);
    if (message == null) {
      continue;
    }
    if (
      message.direction === 'incoming' ||
      RECEIPT_STATUSES.has(message.status)
    ) {
      return undefined;
    }
    // A message deleted for everyone has no checkmark
    if (!message.deletedForEveryone && message.status === 'sent') {
      return id;
    }
  }
  return undefined;
}
