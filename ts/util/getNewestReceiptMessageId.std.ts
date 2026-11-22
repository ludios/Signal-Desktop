// Copyright 2026 Signal Messenger, LLC
// SPDX-License-Identifier: AGPL-3.0-only

import type { LastMessageStatus } from '../model-types.std.ts';

const RECEIPT_STATUSES: ReadonlySet<LastMessageStatus | undefined> = new Set([
  'delivered',
  'read',
  'viewed',
]);

type MessageType = Readonly<{
  deletedForEveryone?: boolean;
  status?: LastMessageStatus;
}>;

/**
 * Of the messages with the given ids, oldest first, the newest that shows a
 * delivered, read or viewed checkmark. The IRC layout hides those checkmarks
 * on other rows, as noise, unless a row is focused or has a popup open.
 */
export function getNewestReceiptMessageId(
  ids: ReadonlyArray<string>,
  getMessage: (id: string) => MessageType | undefined
): string | undefined {
  return ids.findLast(id => {
    const message = getMessage(id);
    // A message deleted for everyone has no checkmark
    return (
      message != null &&
      !message.deletedForEveryone &&
      RECEIPT_STATUSES.has(message.status)
    );
  });
}
