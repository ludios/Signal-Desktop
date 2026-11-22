// Copyright 2026 Signal Messenger, LLC
// SPDX-License-Identifier: AGPL-3.0-only

import { spawn } from 'node:child_process';
import PQueue from 'p-queue';

import { SECOND } from './durations/index.std.ts';

const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

// Attaching or sending a batch of screenshots quantizes them all at once,
// and pngquant 3 peaks at about 230 MB for a 4K screenshot
const queue = new PQueue({ concurrency: 4 });

/**
 * Quantizes a PNG to at most 256 colors with an external pngquant
 * (https://pngquant.org/).
 *
 * @param executablePath A path, or a bare name to look up on PATH
 */
export async function pngquant(
  executablePath: string,
  png: Uint8Array<ArrayBuffer>
): Promise<Uint8Array<ArrayBuffer>> {
  return queue.add(() => run(executablePath, png));
}

function run(
  executablePath: string,
  png: Uint8Array<ArrayBuffer>
): Promise<Uint8Array<ArrayBuffer>> {
  return new Promise((resolve, reject) => {
    const child = spawn(executablePath, ['--strip', '256', '-'], {
      timeout: 30 * SECOND,
      windowsHide: true,
    });
    const stdout: Array<Buffer<ArrayBuffer>> = [];
    const stderr: Array<Buffer<ArrayBuffer>> = [];
    child.stdout.on('data', chunk => stdout.push(chunk));
    child.stderr.on('data', chunk => stderr.push(chunk));
    // If pngquant exits without reading all of its input, writing fails with
    // EPIPE; the 'close' handler reports the exit instead.
    child.stdin.on('error', () => undefined);
    child.on('error', reject);
    child.on('close', (code, signal) => {
      const output = Buffer.concat(stdout);
      if (code !== 0) {
        const errors = Buffer.concat(stderr).toString().trim();
        reject(new Error(`pngquant exited with ${signal ?? code}: ${errors}`));
      } else if (
        !output.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)
      ) {
        // E.g. the configured path is some other program
        reject(new Error('pngquant: output is not a PNG'));
      } else {
        resolve(output);
      }
    });
    child.stdin.end(png);
  });
}
