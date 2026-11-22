// Copyright 2026 Signal Messenger, LLC
// SPDX-License-Identifier: AGPL-3.0-only

import { assert } from 'chai';
import type { LastMessageStatus } from '../../model-types.std.ts';
import { getNewestReceiptMessageId } from '../../util/getNewestReceiptMessageId.std.ts';

type Message = { deletedForEveryone?: boolean; status?: LastMessageStatus };

function newest(messages: Record<string, Message>): string | undefined {
  return getNewestReceiptMessageId(Object.keys(messages), id => messages[id]);
}

describe('getNewestReceiptMessageId', () => {
  it('picks the newest message with a receipt', () => {
    assert.strictEqual(
      newest({
        a: { status: 'read' },
        b: { status: 'viewed' },
        c: { status: 'delivered' },
        d: {},
      }),
      'c'
    );
  });

  it('skips messages without a receipt, or deleted for everyone', () => {
    assert.strictEqual(
      newest({
        a: { status: 'read' },
        b: { status: 'read', deletedForEveryone: true },
        c: { status: 'sent' },
        d: { status: 'sending' },
        e: { status: 'error' },
        f: { status: 'partial-sent' },
        g: { status: 'paused' },
      }),
      'a'
    );
  });

  it('skips ids it has no message for', () => {
    assert.strictEqual(
      getNewestReceiptMessageId(['a', 'b'], id =>
        id === 'a' ? { status: 'read' } : undefined
      ),
      'a'
    );
  });

  it('returns undefined without any receipt', () => {
    assert.isUndefined(newest({ a: { status: 'sent' }, b: {} }));
    assert.isUndefined(newest({}));
  });
});
