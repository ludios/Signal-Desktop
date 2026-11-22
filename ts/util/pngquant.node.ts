// Copyright 2026 Signal Messenger, LLC
// SPDX-License-Identifier: AGPL-3.0-only

import { spawn } from 'node:child_process';

import { SECOND } from './durations/index.std.ts';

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
      if (code === 0) {
        resolve(Buffer.concat(stdout));
        return;
      }
      const output = Buffer.concat(stderr).toString().trim();
      reject(new Error(`pngquant exited with ${signal ?? code}: ${output}`));
    });
    child.stdin.end(png);
  });
}
