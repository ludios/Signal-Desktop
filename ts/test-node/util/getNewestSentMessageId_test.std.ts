// Copyright 2026 Signal Messenger, LLC
// SPDX-License-Identifier: AGPL-3.0-only

import { assert } from 'chai';
import type { LastMessageStatus } from '../../model-types.std.ts';
import { getNewestSentMessageId } from '../../util/getNewestSentMessageId.std.ts';

type Message = {
  deletedForEveryone?: boolean;
  direction?: 'incoming' | 'outgoing';
  status?: LastMessageStatus;
};

function newest(messages: Record<string, Message>): string | undefined {
  return getNewestSentMessageId(Object.keys(messages), id => messages[id]);
}

describe('getNewestSentMessageId', () => {
  it('picks the newest sent message', () => {
    assert.strictEqual(
      newest({
        a: { status: 'sent' },
        b: { status: 'sent' },
        c: { status: 'sending' },
        d: { status: 'error' },
        e: { status: 'partial-sent' },
        f: { status: 'paused' },
        g: { status: 'sent', deletedForEveryone: true },
      }),
      'b'
    );
  });

  it('stops at a newer message with a receipt', () => {
    assert.isUndefined(
      newest({ a: { status: 'sent' }, b: { status: 'read' } })
    );
    assert.isUndefined(
      newest({
        a: { status: 'sent' },
        b: { status: 'delivered', deletedForEveryone: true },
      })
    );
    assert.strictEqual(
      newest({ a: { status: 'viewed' }, b: { status: 'sent' } }),
      'b'
    );
  });

  it('stops at a newer message from someone else', () => {
    assert.isUndefined(
      newest({ a: { status: 'sent' }, b: { direction: 'incoming' } })
    );
    assert.isUndefined(
      newest({
        a: { status: 'sent' },
        b: { direction: 'incoming', status: 'error' },
      })
    );
    assert.strictEqual(
      newest({
        a: { direction: 'incoming' },
        b: { direction: 'outgoing', status: 'sent' },
      }),
      'b'
    );
  });

  it('skips ids it has no message for', () => {
    assert.strictEqual(
      getNewestSentMessageId(['a', 'b'], id =>
        id === 'a' ? { status: 'sent' } : undefined
      ),
      'a'
    );
  });

  it('returns undefined without any sent message', () => {
    assert.isUndefined(newest({ a: { status: 'sending' }, b: {} }));
    assert.isUndefined(newest({}));
  });
});
