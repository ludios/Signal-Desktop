// Copyright 2014 Signal Messenger, LLC
// SPDX-License-Identifier: AGPL-3.0-only

import { assert } from 'chai';
import { v7 as generateUuid } from 'uuid';

import { DataReader, DataWriter } from '../../sql/Client.dom.ts';
import { SendStatus } from '../../messages/MessageSendState.std.ts';
import { IMAGE_PNG } from '../../types/MIME.std.ts';
import { MessageModel } from '../../models/messages.dom.ts';
import { DurationInSeconds } from '../../util/durations/index.std.ts';
import { ConversationModel } from '../../models/conversations.preload.ts';
import { loadAllAndReinitializeRedux } from '../../services/allLoaders.preload.ts';
import { itemStorage } from '../../textsecure/Storage.dom.ts';
import { strictAssert } from '../../util/assert.std.ts';
import {
  generateAci,
  generatePni,
} from '../../test-helpers/serviceIdUtils.std.ts';

describe('Conversations', () => {
  async function resetConversationController(): Promise<void> {
    window.ConversationController.reset();
    await window.ConversationController.load();
  }

  after(async () => {
    await DataWriter.removeAll();
    await itemStorage.fetch({ DataReader, DataWriter });
  });

  beforeEach(async () => {
    await DataWriter.removeAll();
    await itemStorage.user.setCredentials({
      number: '+15550000000',
      aci: generateAci(),
      pni: generatePni(),
      deviceId: 2,
      deviceName: 'my device',
      password: 'password',
    });
    await resetConversationController();
  });

  it('updates lastMessage even in race conditions with db', async () => {
    // Creating a fake conversation
    const conversation = new ConversationModel({
      avatars: [],
      id: generateUuid(),
      e164: '+15551234567',
      serviceId: generateAci(),
      type: 'private',
      inbox_position: 0,
      isPinned: false,
      markedUnread: false,
      lastMessageDeletedForEveryone: false,
      messageCount: 0,
      sentMessageCount: 0,
      profileSharing: true,
      version: 0,
      expireTimerVersion: 1,
      lastMessage: 'starting value',
    });

    await window.ConversationController.load();
    await window.ConversationController.getOrCreateAndWait(
      conversation.attributes.e164 ?? null,
      conversation.attributes.type,
      conversation.attributes
    );

    // Creating a fake message
    const now = Date.now();
    let message = new MessageModel({
      attachments: [],
      body: 'bananas',
      conversationId: conversation.id,
      expirationStartTimestamp: now,
      id: generateUuid(),
      received_at: now,
      sent_at: now,
      timestamp: now,
      type: 'outgoing',
      sendStateByConversationId: {
        [conversation.id]: {
          status: SendStatus.Sent,
          updatedAt: now,
        },
      },
    });

    // Saving to db and updating the convo's last message
    await window.MessageCache.saveMessage(message.attributes, {
      forceSave: true,
    });
    message = window.MessageCache.register(message);
    await DataWriter.updateConversation(conversation.attributes);
    await conversation.updateLastMessage();

    // Should be set to bananas because that's the last message sent.
    assert.strictEqual(conversation.get('lastMessage'), 'bananas');

    // Erasing message contents (DOE)
    message.set({
      isErased: true,
      body: '',
      bodyRanges: undefined,
      attachments: [],
      quote: undefined,
      contact: [],
      sticker: undefined,
      preview: [],
    });

    // Not saving the message to db on purpose
    // to simulate that a save hasn't taken place yet.

    // Updating convo's last message, should pick it up from memory
    await conversation.updateLastMessage();

    assert.strictEqual(conversation.get('lastMessage'), '');
  });

  it('only produces attachments on a quote with an image', async () => {
    // Creating a fake conversation
    const conversation = new ConversationModel({
      avatars: [],
      id: generateUuid(),
      e164: '+15551234567',
      serviceId: generateAci(),
      type: 'private',
      inbox_position: 0,
      isPinned: false,
      markedUnread: false,
      lastMessageDeletedForEveryone: false,
      messageCount: 0,
      sentMessageCount: 0,
      profileSharing: true,
      version: 0,
      expireTimerVersion: 1,
    });

    const resultNoImage = await conversation.getQuoteAttachment(
      [],
      [
        {
          url: 'https://sometest.signal.org/',
          isCallLink: false,
        },
      ]
    );

    assert.deepEqual(resultNoImage, []);

    const [resultWithImage] = await conversation.getQuoteAttachment(
      [],
      [
        {
          url: 'https://sometest.signal.org/',
          image: {
            contentType: IMAGE_PNG,
            size: 100,
          },
          isCallLink: false,
        },
      ]
    );

    assert.equal(resultWithImage?.contentType, 'image/png');
    assert.equal(resultWithImage?.fileName, null);
  });

  describe('updateExpirationTimer', () => {
    it('always updates if `isInitialSync` is true', async () => {
      const conversation =
        await window.ConversationController.getOrCreateAndWait(
          generateUuid(),
          'private',
          {
            expireTimerVersion: 42,
            expireTimer: DurationInSeconds.WEEK,
          }
        );

      // Without isInitialSync, ignores
      await conversation.updateExpirationTimer(DurationInSeconds.DAY, {
        reason: 'test',
        source: 'test',
        version: 3,
      });

      assert.equal(conversation.getExpireTimerVersion(), 42);
      assert.equal(conversation.get('expireTimer'), DurationInSeconds.WEEK);

      // With isInitialSync, overwrites
      await conversation.updateExpirationTimer(DurationInSeconds.DAY, {
        reason: 'test',
        source: 'test',
        version: 3,
        isInitialSync: true,
      });

      assert.equal(conversation.getExpireTimerVersion(), 3);
      assert.equal(conversation.get('expireTimer'), DurationInSeconds.DAY);
    });
  });

  it('setting a duplicate username clears it from existing conversations', async () => {
    const alice = await window.ConversationController.getOrCreateAndWait(
      generateAci(),
      'private',
      { active_at: 10 }
    );
    const bob = await window.ConversationController.getOrCreateAndWait(
      generateAci(),
      'private',
      { active_at: 1 }
    );

    await alice.updateUsername('username.12');
    await bob.updateUsername('username.12');

    assert.strictEqual(alice.get('username'), undefined);
    assert.strictEqual(bob.get('username'), 'username.12');

    await DataWriter.flushUpdateConversationBatcher();

    const aliceInDb = await DataReader.getConversationById(alice.attributes.id);
    const bobInDb = await DataReader.getConversationById(bob.attributes.id);

    strictAssert(aliceInDb, 'must exist');
    strictAssert(bobInDb, 'must exist');

    assert.strictEqual(aliceInDb.username, undefined);
    assert.strictEqual(bobInDb.username, 'username.12');
  });

  describe('loadOlderMessages and loadNewerMessages', () => {
    async function createConversation(
      messageCount: number
    ): Promise<{ conversation: ConversationModel; ids: Array<string> }> {
      await loadAllAndReinitializeRedux();
      const conversation =
        await window.ConversationController.getOrCreateAndWait(
          generateAci(),
          'private'
        );
      const ids = Array.from({ length: messageCount }, () => generateUuid());
      await DataWriter.saveMessages(
        ids.map((id, index) => ({
          id,
          body: `message ${index}`,
          conversationId: conversation.id,
          received_at: index + 1,
          received_at_ms: index + 1,
          sent_at: index + 1,
          timestamp: index + 1,
          type: 'incoming',
        })),
        {
          forceSave: true,
          ourAci: itemStorage.user.getCheckedAci(),
          postSaveUpdates: async () => undefined,
        }
      );
      return { conversation, ids };
    }

    function getLoadedIds(conversation: ConversationModel) {
      const { messagesByConversation } =
        window.reduxStore.getState().conversations;
      const loaded = messagesByConversation[conversation.id];
      strictAssert(loaded, 'conversation has no messages');
      assert.isUndefined(loaded.messageLoadingState);
      return loaded.messageIds;
    }

    it('add the messages next to the loaded ones', async () => {
      const { conversation, ids } = await createConversation(400);

      await conversation.loadAndScroll(ids[200] ?? '');
      assert.deepEqual(getLoadedIds(conversation), ids.slice(170, 231));

      await conversation.loadOlderMessages(ids[170] ?? '');
      await conversation.loadNewerMessages(ids[230] ?? '');
      assert.deepEqual(getLoadedIds(conversation), ids.slice(50, 351));
    });

    it('leave no gap when a jump replaces the messages first', async () => {
      const { conversation, ids } = await createConversation(1000);

      await conversation.loadAndScroll(ids[200] ?? '');
      await Promise.all([
        conversation.loadAndScroll(ids[800] ?? ''),
        conversation.loadNewerMessages(ids[230] ?? ''),
      ]);
      assert.deepEqual(getLoadedIds(conversation), ids.slice(770, 831));

      await Promise.all([
        conversation.loadAndScroll(ids[200] ?? ''),
        conversation.loadOlderMessages(ids[770] ?? ''),
      ]);
      assert.deepEqual(getLoadedIds(conversation), ids.slice(170, 231));
    });
  });
});
