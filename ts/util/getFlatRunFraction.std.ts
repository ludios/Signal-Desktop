// Copyright 2026 Signal Messenger, LLC
// SPDX-License-Identifier: AGPL-3.0-only

const MIN_RUN_LENGTH = 64;

/**
 * Returns the fraction of pixels that sit in a horizontal run of at least 64
 * identical pixels.
 *
 * Screenshots of apps and web pages are mostly flat backgrounds and score
 * 0.2-0.9 even with photos in them, while photos, even ones with blown-out
 * snow or sky, score under 0.05: their noise breaks up runs within a few
 * pixels.
 *
 * @param pixels One element per pixel, e.g. a Uint32Array over RGBA ImageData
 */
export function getFlatRunFraction(pixels: Uint32Array, width: number): number {
  let pixelsInRuns = 0;
  for (let rowStart = 0; rowStart < pixels.length; rowStart += width) {
    const rowEnd = rowStart + width;
    let runStart = rowStart;
    for (let i = rowStart + 1; i <= rowEnd; i += 1) {
      if (i < rowEnd && pixels[i] === pixels[i - 1]) {
        continue;
      }
      if (i - runStart >= MIN_RUN_LENGTH) {
        pixelsInRuns += i - runStart;
      }
      runStart = i;
    }
  }
  return pixels.length === 0 ? 0 : pixelsInRuns / pixels.length;
}
