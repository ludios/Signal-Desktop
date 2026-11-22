// Copyright 2026 Signal Messenger, LLC
// SPDX-License-Identifier: AGPL-3.0-only

import { assert } from 'chai';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

import { pngquant } from '../../util/pngquant.node.ts';

describe('pngquant', () => {
  it('rejects if the executable is missing', async () => {
    const missing = join(tmpdir(), 'no-such-dir', 'pngquant.exe');
    await assert.isRejected(pngquant(missing, new Uint8Array(1000)), /ENOENT/);
  });

  it('rejects if the executable succeeds without printing a PNG', async function (this: Mocha.Context) {
    if (process.platform === 'win32') {
      this.skip();
    }
    await assert.isRejected(
      pngquant('true', new Uint8Array(1000)),
      /output is not a PNG/
    );
  });
});
