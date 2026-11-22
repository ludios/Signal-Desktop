// Copyright 2026 Signal Messenger, LLC
// SPDX-License-Identifier: AGPL-3.0-only

import { assert } from 'chai';
import * as sinon from 'sinon';

import { Sound, SoundType } from '../../util/Sound.std.ts';
import { explodePromise } from '../../util/explodePromise.std.ts';

class FakeSource extends EventTarget {
  buffer?: AudioBuffer;
  loop = false;
  connect = sinon.stub();
  start = sinon.stub();
  stop = sinon.stub().callsFake(() => this.end());

  end(): void {
    this.dispatchEvent(new Event('ended'));
  }
}

describe('Sound', () => {
  const sandbox = sinon.createSandbox();
  let sources: Array<FakeSource>;
  let context: {
    createBufferSource: sinon.SinonStub;
    createGain: sinon.SinonStub;
    decodeAudioData: sinon.SinonStub;
    resume: sinon.SinonStub;
    suspend: sinon.SinonStub;
    destination: object;
    currentTime: number;
  };

  function resetSharedState(): void {
    (Sound as unknown as { context?: AudioContext }).context = undefined;
    Sound.sounds.clear();
  }

  beforeEach(() => {
    resetSharedState();
    sources = [];
    context = {
      createBufferSource: sandbox.stub().callsFake(() => {
        const source = new FakeSource();
        sources.push(source);
        return source;
      }),
      createGain: sandbox.stub().callsFake(() => ({
        connect: sandbox.stub(),
        gain: { setValueAtTime: sandbox.stub() },
      })),
      decodeAudioData: sandbox.stub().resolves({}),
      resume: sandbox.stub().resolves(),
      suspend: sandbox.stub().resolves(),
      destination: {},
      currentTime: 0,
    };
    // Not enumerable, so that mocha's checkLeaks doesn't see it
    Object.defineProperty(globalThis, 'AudioContext', {
      configurable: true,
      value: sandbox.stub().returns(context),
    });
    sandbox.stub(Sound, 'loadSoundFile').resolves(new ArrayBuffer(0));
  });

  afterEach(() => {
    sandbox.restore();
    resetSharedState();
    delete (globalThis as { AudioContext?: unknown }).AudioContext;
  });

  function makeSound(loop = false): Sound {
    return new Sound({ soundType: SoundType.Ringtone, loop });
  }

  function getSource(index: number): FakeSource {
    const result = sources[index];
    assert.isDefined(result);
    return result;
  }

  // Holds every resume() until finishResume(); resuming settles on the first
  function holdResume(): { resuming: Promise<void>; finishResume: () => void } {
    const resuming = explodePromise<void>();
    const resumed = explodePromise<void>();
    context.resume.callsFake(() => {
      resuming.resolve();
      return resumed.promise;
    });
    return { resuming: resuming.promise, finishResume: resumed.resolve };
  }

  it('suspends the context while nothing plays', async () => {
    await makeSound().play();
    sinon.assert.callOrder(context.suspend, context.resume, getSource(0).start);

    getSource(0).end();
    sinon.assert.calledTwice(context.suspend);
  });

  it('keeps the context running until overlapping sounds have all ended', async () => {
    await makeSound().play();
    await makeSound().play();

    getSource(0).end();
    sinon.assert.calledOnce(context.suspend);
    getSource(1).end();
    sinon.assert.calledTwice(context.suspend);
  });

  it("doesn't start a looping sound stopped while resuming", async () => {
    const { resuming, finishResume } = holdResume();
    const sound = makeSound(true);

    const playing = sound.play();
    await resuming;
    sound.stop();
    finishResume();
    await playing;

    sinon.assert.notCalled(getSource(0).start);
    sinon.assert.calledTwice(context.suspend);
  });

  it('starts only the second play when stopped between the two', async () => {
    const { resuming, finishResume } = holdResume();
    const sound = makeSound(true);

    const first = sound.play();
    await resuming;
    sound.stop();
    const second = sound.play();
    finishResume();
    await Promise.all([first, second]);

    assert.lengthOf(sources, 2);
    sinon.assert.notCalled(getSource(0).start);
    sinon.assert.calledOnce(getSource(1).start);

    sound.stop();
    sinon.assert.calledOnce(getSource(1).stop);
    sinon.assert.calledTwice(context.suspend);
  });
});
