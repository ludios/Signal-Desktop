// Copyright 2026 Signal Messenger, LLC
// SPDX-License-Identifier: AGPL-3.0-only

import { memoryUsage } from 'node:process';

import { createLogger } from '../logging/log.std.ts';

const log = createLogger('memoryPressure');

// Resident memory of this process above which we give memory back, e.g. by
//   discarding loaded messages that aren't on screen
const RSS_THRESHOLD = 2 * 1024 * 1024 * 1024;

let wasUnderMemoryPressure = false;

export function isUnderMemoryPressure(): boolean {
  let rss: number;
  try {
    rss = memoryUsage.rss();
  } catch {
    // See oomNotifier: this can throw on Linux. Assume the worst.
    rss = Infinity;
  }

  const isUnderPressure = rss >= RSS_THRESHOLD;
  if (isUnderPressure !== wasUnderMemoryPressure) {
    log.info(`rss=${rss}: ${isUnderPressure ? 'over' : 'under'} threshold`);
    wasUnderMemoryPressure = isUnderPressure;
  }
  return isUnderPressure;
}
