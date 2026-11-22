// Copyright 2026 Signal Messenger, LLC
// SPDX-License-Identifier: AGPL-3.0-only

import { assert } from 'chai';

import { getFlatRunFraction } from '../../util/getFlatRunFraction.std.ts';

describe('getFlatRunFraction', () => {
  it('counts a whole flat image', () => {
    assert.strictEqual(getFlatRunFraction(new Uint32Array(100 * 3), 100), 1);
  });

  it('counts runs of 64 pixels but not of 63', () => {
    const width = 200;
    const row = new Uint32Array(width);
    row.fill(1, 0, 64);
    row.fill(2, 64, 127);
    // The remaining 73 pixels form one more run, of zeroes
    assert.strictEqual(getFlatRunFraction(row, width), (64 + 73) / width);
  });

  it("doesn't join runs across rows", () => {
    // A 40-pixel run at the end of one row continues into a 40-pixel run at
    // the start of the next
    const width = 100;
    const pixels = new Uint32Array(width * 2).map((_, i) => i);
    pixels.fill(7, 60, 140);
    assert.strictEqual(getFlatRunFraction(pixels, width), 0);
  });

  it('returns 0 for an image with no pixels', () => {
    assert.strictEqual(getFlatRunFraction(new Uint32Array(0), 0), 0);
  });
});
