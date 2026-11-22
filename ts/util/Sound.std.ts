// Copyright 2020 Signal Messenger, LLC
// SPDX-License-Identifier: AGPL-3.0-only

import { isTestOrMockEnvironment } from '../environment.std.ts';
import { createLogger } from '../logging/log.std.ts';
import { drop } from './drop.std.ts';
import { missingCaseError } from './missingCaseError.std.ts';

const log = createLogger('Sound');

export enum SoundType {
  CallingHangUp,
  CallingHandRaised,
  CallingPresenting,
  Pop,
  Ringtone,
  TriTone,
  VoiceNoteEnd,
  VoiceNoteStart,
  Whoosh,
}

export type SoundOpts = {
  loop?: boolean;
  soundType: SoundType;
};

export class Sound {
  static sounds = new Map<SoundType, AudioBuffer>();

  private static context: AudioContext | undefined;

  // A running context wakes the CPU hundreds of times a second even while it
  // plays nothing, so it's suspended whenever this is empty
  private static readonly playing = new Set<AudioBufferSourceNode>();

  readonly #loop: boolean;
  #node?: AudioBufferSourceNode;
  // Lets a play() that is still loading or resuming see that stop() was
  // called meanwhile, so that it doesn't start (a ringtone would never stop)
  #stopCount = 0;
  readonly #soundType: SoundType;

  constructor(options: SoundOpts) {
    this.#loop = Boolean(options.loop);
    this.#soundType = options.soundType;
  }

  async play(): Promise<void> {
    const stopCount = this.#stopCount;
    let soundBuffer = Sound.sounds.get(this.#soundType);

    if (!soundBuffer) {
      try {
        const src = Sound.getSrc(this.#soundType);
        const buffer = await Sound.loadSoundFile(src);
        const decodedBuffer = await this.#context.decodeAudioData(buffer);
        Sound.sounds.set(this.#soundType, decodedBuffer);
        soundBuffer = decodedBuffer;
      } catch (err) {
        log.error(`error: ${err}`);
        return;
      }
    }

    const soundNode = this.#context.createBufferSource();
    soundNode.buffer = soundBuffer;

    const volumeNode = this.#context.createGain();
    soundNode.connect(volumeNode);
    volumeNode.connect(this.#context.destination);

    if (isTestOrMockEnvironment()) {
      // Mute sounds in tests
      volumeNode.gain.setValueAtTime(0, this.#context.currentTime);
    }

    soundNode.loop = this.#loop;

    // Added before resuming, so that another sound ending meanwhile doesn't
    // suspend the context again. 'ended' also fires after stop().
    Sound.playing.add(soundNode);
    soundNode.addEventListener('ended', () => {
      Sound.release(soundNode);
    });

    try {
      await this.#context.resume();
    } catch (err) {
      log.error(`failed to resume audio context: ${err}`);
      Sound.release(soundNode);
      return;
    }

    if (this.#stopCount !== stopCount) {
      Sound.release(soundNode);
      return;
    }

    soundNode.start(0, 0);

    this.#node = soundNode;
  }

  stop(): void {
    this.#stopCount += 1;
    if (this.#node) {
      this.#node.stop(0);
      this.#node = undefined;
    }
  }

  private static release(node: AudioBufferSourceNode): void {
    Sound.playing.delete(node);
    if (Sound.playing.size === 0) {
      drop(Sound.suspend());
    }
  }

  // A play() that resumes the context after this still plays, because a
  // context handles suspend() and resume() in the order they're called
  private static async suspend(): Promise<void> {
    try {
      await Sound.context?.suspend();
    } catch (err) {
      log.error(`failed to suspend audio context: ${err}`);
    }
  }

  get #context(): AudioContext {
    if (!Sound.context) {
      // FIXME
      // oxlint-disable-next-line no-undef
      Sound.context = new AudioContext();
      // A context starts out running, and decoding works while it's suspended
      drop(Sound.suspend());
    }
    return Sound.context;
  }

  static async loadSoundFile(src: string): Promise<ArrayBuffer> {
    // FIXME
    // oxlint-disable-next-line no-undef
    const xhr = new XMLHttpRequest();

    xhr.open('GET', src, true);
    xhr.responseType = 'arraybuffer';

    return new Promise((resolve, reject) => {
      xhr.onload = () => {
        if (xhr.status === 200) {
          resolve(xhr.response);
          return;
        }

        reject(new Error(`Request failed: ${xhr.statusText}`));
      };
      xhr.onerror = () => {
        reject(new Error(`Request failed, most likely file not found: ${src}`));
      };
      xhr.send();
    });
  }

  static getSrc(soundStyle: SoundType): string {
    if (soundStyle === SoundType.CallingHandRaised) {
      return 'sounds/notification_simple-01.ogg';
    }

    if (soundStyle === SoundType.CallingHangUp) {
      return 'sounds/navigation-cancel.ogg';
    }

    if (soundStyle === SoundType.CallingPresenting) {
      return 'sounds/navigation_selection-complete-celebration.ogg';
    }

    if (soundStyle === SoundType.Pop) {
      return 'sounds/pop.ogg';
    }

    if (soundStyle === SoundType.TriTone) {
      return 'sounds/notification.ogg';
    }

    if (soundStyle === SoundType.Ringtone) {
      return 'sounds/ringtone_minimal.ogg';
    }

    if (soundStyle === SoundType.VoiceNoteEnd) {
      return 'sounds/state-change_confirm-up.ogg';
    }

    if (soundStyle === SoundType.VoiceNoteStart) {
      return 'sounds/state-change_confirm-down.ogg';
    }

    if (soundStyle === SoundType.Whoosh) {
      return 'sounds/whoosh.ogg';
    }

    throw missingCaseError(soundStyle);
  }
}
