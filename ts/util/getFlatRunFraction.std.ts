// Copyright 2026 Signal Messenger, LLC
// SPDX-License-Identifier: AGPL-3.0-only

import { strictAssert } from './assert.std.ts';

const MIN_RUN_LENGTH = 64;

// What canvas reads back for every fully transparent pixel
const TRANSPARENT = 0;

/**
 * Returns the fraction of visible pixels that sit in a horizontal run of at
 * least 64 identical pixels.
 *
 * Screenshots of apps and web pages are mostly flat backgrounds and score
 * 0.2-0.9 even with photos in them, while photos, even ones with blown-out
 * snow or sky, score under 0.05: their noise breaks up runs within a few
 * pixels. Fully transparent pixels don't count, so a photo cut out onto a
 * transparent background still scores like a photo.
 *
 * @param pixels One element per pixel, e.g. a Uint32Array over RGBA ImageData
 */
export function getFlatRunFraction(pixels: Uint32Array, width: number): number {
  strictAssert(
    width > 0 && pixels.length % width === 0,
    'getFlatRunFraction: pixels must be whole rows of a positive width'
  );
  let visiblePixels = 0;
  let pixelsInRuns = 0;
  for (let rowStart = 0; rowStart < pixels.length; rowStart += width) {
    const rowEnd = rowStart + width;
    let runStart = rowStart;
    for (let i = rowStart + 1; i <= rowEnd; i += 1) {
      if (i < rowEnd && pixels[i] === pixels[i - 1]) {
        continue;
      }
      const runLength = i - runStart;
      if (pixels[runStart] !== TRANSPARENT) {
        visiblePixels += runLength;
        if (runLength >= MIN_RUN_LENGTH) {
          pixelsInRuns += runLength;
        }
      }
      runStart = i;
    }
  }
  return visiblePixels === 0 ? 0 : pixelsInRuns / visiblePixels;
}
