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
  let clock: sinon.SinonFakeTimers;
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
    (Sound as unknown as { playing: Set<unknown> }).playing.clear();
    Sound.sounds.clear();
  }

  beforeEach(() => {
    resetSharedState();
    clock = sandbox.useFakeTimers();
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

  it('suspends the context a second after the last sound ends', async () => {
    await makeSound().play();
    sinon.assert.callOrder(context.suspend, context.resume, getSource(0).start);

    getSource(0).end();
    clock.tick(999);
    sinon.assert.calledOnce(context.suspend);
    clock.tick(1);
    sinon.assert.calledTwice(context.suspend);
  });

  it('keeps the context running until overlapping sounds have all ended', async () => {
    await makeSound().play();
    await makeSound().play();

    getSource(0).end();
    clock.tick(1000);
    sinon.assert.calledOnce(context.suspend);
    getSource(1).end();
    clock.tick(1000);
    sinon.assert.calledTwice(context.suspend);
  });

  it('waits a second again after a sound that plays during the wait', async () => {
    await makeSound().play();
    getSource(0).end();
    clock.tick(500);
    await makeSound().play();
    getSource(1).end();

    clock.tick(999);
    sinon.assert.calledOnce(context.suspend);
    clock.tick(1);
    sinon.assert.calledTwice(context.suspend);
  });

  it('starts a sound without waiting for the context to resume', async () => {
    context.resume.returns(explodePromise<void>().promise);

    await makeSound().play();
    sinon.assert.calledOnce(getSource(0).start);
  });
});
