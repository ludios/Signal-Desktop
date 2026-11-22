// Copyright 2026 Signal Messenger, LLC
// SPDX-License-Identifier: AGPL-3.0-only

import { createLogger } from '../logging/log.std.ts';
import { itemStorage } from '../textsecure/Storage.dom.ts';
import { toLogFormat } from '../types/errors.std.ts';
import { IMAGE_PNG } from '../types/MIME.std.ts';
import { strictAssert } from './assert.std.ts';
import { getFlatRunFraction } from './getFlatRunFraction.std.ts';
import { pngquant } from './pngquant.node.ts';

const log = createLogger('quantizeScreenshot');

// Screenshots measured 0.2-0.9, even HiDPI ones with photos in them; photos
// saved as PNG, which is what pasting a copied image gives us, measured under
// 0.05.
const MIN_SCREENSHOT_FLAT_RUN_FRACTION = 0.1;

/**
 * Returns the pngquant to run screenshots through, or undefined if the user
 * hasn't turned that on.
 */
function getPngquantPath(): string | undefined {
  if (!itemStorage.get('pngquant-screenshots')) {
    return undefined;
  }
  const path = itemStorage.get('pngquant-path')?.trim() ?? '';
  // Strip the quotes that Windows Explorer's "Copy as path" adds
  return path.replace(/^"(.*)"$/, '$1') || 'pngquant';
}

function isScreenshot(canvas: HTMLCanvasElement): boolean {
  const context = canvas.getContext('2d');
  strictAssert(context, 'isScreenshot: no 2d context');
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  const flatRunFraction = getFlatRunFraction(
    new Uint32Array(data.buffer),
    canvas.width
  );
  log.info(
    `isScreenshot: ${canvas.width}x${canvas.height}, ` +
      `flat-run fraction ${flatRunFraction.toFixed(3)}`
  );
  return flatRunFraction >= MIN_SCREENSHOT_FLAT_RUN_FRACTION;
}

/**
 * If the user has turned this on, runs a PNG of `canvas` through pngquant if
 * the image looks like a screenshot. Canvas always encodes PNGs as truecolor,
 * so this has to come after canvasToBlob.
 */
export async function quantizeScreenshot(
  png: Blob,
  canvas: HTMLCanvasElement
): Promise<Blob> {
  const pngquantPath = getPngquantPath();
  if (pngquantPath == null) {
    return png;
  }
  try {
    if (!isScreenshot(canvas)) {
      return png;
    }
    const start = Date.now();
    const quantized = await pngquant(
      pngquantPath,
      new Uint8Array(await png.arrayBuffer())
    );
    log.info(
      `${png.size} -> ${quantized.byteLength} bytes in ${Date.now() - start}ms`
    );
    if (quantized.byteLength < png.size) {
      return new Blob([quantized], { type: IMAGE_PNG });
    }
  } catch (error) {
    log.warn('failed', toLogFormat(error));
  }
  return png;
}
