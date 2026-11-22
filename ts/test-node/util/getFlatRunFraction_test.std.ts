// Copyright 2026 Signal Messenger, LLC
// SPDX-License-Identifier: AGPL-3.0-only

import { assert } from 'chai';

import { getFlatRunFraction } from '../../util/getFlatRunFraction.std.ts';

const OPAQUE_WHITE = 0xffffffff;

describe('getFlatRunFraction', () => {
  it('counts a whole flat image', () => {
    const pixels = new Uint32Array(100 * 3).fill(OPAQUE_WHITE);
    assert.strictEqual(getFlatRunFraction(pixels, 100), 1);
  });

  it('counts runs of 64 pixels but not of 63', () => {
    const width = 200;
    const row = new Uint32Array(width);
    row.fill(1, 0, 64);
    row.fill(2, 64, 127);
    row.fill(3, 127);
    assert.strictEqual(getFlatRunFraction(row, width), (64 + 73) / width);
  });

  it("doesn't join runs across rows", () => {
    // A 40-pixel run at the end of one row continues into a 40-pixel run at
    // the start of the next
    const width = 100;
    const pixels = new Uint32Array(width * 2).map((_, i) => i + 1);
    pixels.fill(7, 60, 140);
    assert.strictEqual(getFlatRunFraction(pixels, width), 0);
  });

  it('ignores fully transparent pixels', () => {
    // 100 transparent pixels, then a 64-pixel run, then 36 distinct pixels
    const width = 200;
    const row = new Uint32Array(width).map((_, i) => i + 1);
    row.fill(0, 0, 100);
    row.fill(OPAQUE_WHITE, 100, 164);
    assert.strictEqual(getFlatRunFraction(row, width), 64 / 100);
  });

  it('rejects pixels that are not whole rows', () => {
    // Without the check, a width of 0 loops forever
    assert.throws(() => getFlatRunFraction(new Uint32Array(10), 0));
    assert.throws(() => getFlatRunFraction(new Uint32Array(10), 3));
  });

  it('returns 0 for an image with no visible pixels', () => {
    assert.strictEqual(getFlatRunFraction(new Uint32Array(0), 100), 0);
    assert.strictEqual(getFlatRunFraction(new Uint32Array(300), 100), 0);
  });
});
