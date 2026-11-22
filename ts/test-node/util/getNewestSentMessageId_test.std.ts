// Copyright 2026 Signal Messenger, LLC
// SPDX-License-Identifier: AGPL-3.0-only

import { assert } from 'chai';
import type { LastMessageStatus } from '../../model-types.std.ts';
import { getNewestSentMessageId } from '../../util/getNewestSentMessageId.std.ts';

type Message = {
  deletedForEveryone?: boolean;
  direction?: 'incoming' | 'outgoing';
  status?: LastMessageStatus;
  timestamp?: number;
};

// Unless given, a message was sent in the order it arrived
function newest(messages: Record<string, Message>): string | undefined {
  const ids = Object.keys(messages);
  return getNewestSentMessageId(ids, id => {
    const message = messages[id];
    return message && { timestamp: ids.indexOf(id), ...message };
  });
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
      newest({ a: { status: 'sent' }, b: { status: 'viewed' } })
    );
    assert.isUndefined(
      newest({
        a: { status: 'sent' },
        b: { status: 'delivered', deletedForEveryone: true },
      })
    );
    assert.strictEqual(
      newest({ a: { status: 'read' }, b: { status: 'sent' } }),
      'b'
    );
  });

  it('stops at a message that someone else sent after it', () => {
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

  it("doesn't stop at a message from someone else sent before it", () => {
    assert.strictEqual(
      newest({
        a: { status: 'sent', timestamp: 2 },
        b: { direction: 'incoming', timestamp: 1 },
      }),
      'a'
    );
    assert.isUndefined(
      newest({
        a: { status: 'sent', timestamp: 2 },
        b: { direction: 'incoming', timestamp: 3 },
        c: { direction: 'incoming', timestamp: 1 },
      })
    );
  });

  it('skips ids it has no message for', () => {
    assert.strictEqual(
      getNewestSentMessageId(['a', 'b'], id =>
        id === 'a' ? { status: 'sent', timestamp: 1 } : undefined
      ),
      'a'
    );
  });

  it('returns undefined without any sent message', () => {
    assert.isUndefined(newest({ a: { status: 'sending' }, b: {} }));
    assert.isUndefined(newest({}));
  });
});
