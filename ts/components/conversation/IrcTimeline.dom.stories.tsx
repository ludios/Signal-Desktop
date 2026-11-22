// Copyright 2026 Signal Messenger, LLC
// SPDX-License-Identifier: AGPL-3.0-only

// A realistic mix of timeline items, with the same grouping logic as the real
// timeline, for eyeballing the IRC-style message layout.

import type { JSX } from 'react';
import { useContext } from 'react';
import classNames from 'classnames';
import { action } from '@storybook/addon-actions';
import type { Meta } from '@storybook/react';
import type { TimelineItemType } from './TimelineItem.dom.tsx';
import { TimelineItem } from './TimelineItem.dom.tsx';
import { ReactionPicker } from './ReactionPicker.dom.tsx';
import type { PropsData as TimelineMessageProps } from './TimelineMessage.dom.tsx';
import { MessageInteractivity, TextDirection } from './Message.dom.tsx';
import { StorybookThemeContext } from '../../../.storybook/StorybookThemeContext.std.ts';
import { getDefaultConversation } from '../../test-helpers/getDefaultConversation.std.ts';
import { fakeAttachment } from '../../test-helpers/fakeAttachment.std.ts';
import { ReadStatus } from '../../messages/MessageReadStatus.std.ts';
import {
  IMAGE_JPEG,
  IMAGE_PNG,
  IMAGE_WEBP,
  stringToMIMEType,
} from '../../types/MIME.std.ts';
import { DurationInSeconds } from '../../util/durations/index.std.ts';
import { DAY, HOUR, MINUTE, SECOND } from '../../util/durations/index.std.ts';
import {
  areMessagesInSameGroup,
  getWidthBreakpoint,
  shouldCurrentMessageHideMetadata,
} from '../../util/timelineUtil.std.ts';
import { isSameDay } from '../../util/timestamp.std.ts';
import { getNewestReceiptMessageId } from '../../util/getNewestReceiptMessageId.std.ts';
import { getNewestSentMessageId } from '../../util/getNewestSentMessageId.std.ts';
import { WidthBreakpoint } from '../_util.std.ts';
import { TargetedMessageSource } from '../../state/ducks/conversationsEnums.std.ts';
import { Emoji } from '@signalapp/emoji';
import { FakeEmoji } from '../../test-helpers/fakeEmoji.std.ts';
import { getDefaultPreferredReactionEmojis } from '../../reactions/preferredReactionEmoji.std.ts';
import type { ConversationType } from '../../state/ducks/conversations.preload.ts';
import type { ContactNameColorType } from '../../types/ContactNameColor.std.ts';

const { i18n } = window.SignalContext;

export default {
  title: 'Components/Conversation/IrcTimeline',
} satisfies Meta;

const T0 = new Date(2026, 10, 20, 19, 48, 12).valueOf();

const alice = getDefaultConversation({
  id: 'alice',
  title: 'Alice',
  profileName: 'Alice',
});
const bart = getDefaultConversation({
  id: 'bart',
  title: 'Bartholomew Featherstonehaugh-Smythe',
  profileName: 'Bartholomew Featherstonehaugh-Smythe',
});
const chen = getDefaultConversation({
  id: 'chen',
  title: 'Chen',
  profileName: 'Chen',
});
const me = getDefaultConversation({
  id: 'me',
  title: 'Sam Rivera',
  profileName: 'Sam Rivera',
  isMe: true,
});

const nameColors = new Map<string, ContactNameColorType>([
  ['alice', '200'],
  ['bart', '120'],
  ['chen', '300'],
  ['me', '010'],
]);

let nextId = 1;
type MessageData = Partial<TimelineMessageProps> & {
  author: ConversationType;
  timestamp: number;
};

function message(data: MessageData): TimelineItemType {
  const { author } = data;
  const direction = author.isMe ? 'outgoing' : 'incoming';
  const id = `message-${nextId}`;
  nextId += 1;
  return {
    type: 'message',
    data: {
      id,
      canCopy: true,
      canDeleteForEveryone: false,
      canDownload: true,
      canEditMessage: true,
      canEndPoll: false,
      canForward: true,
      canPinMessage: true,
      canReact: true,
      canReply: true,
      canReplyPrivately: false,
      canRetry: true,
      canRetryDeleteForEveryone: true,
      canSendPollVote: true,
      contactNameColor: nameColors.get(author.id),
      conversationId: 'conversation-id',
      conversationTitle: 'Climbing',
      conversationType: 'group',
      bubbleColor: { bubbleColorPreset: 'ultramarine' },
      direction,
      status: direction === 'outgoing' ? 'read' : undefined,
      stickerRef: undefined,
      isBlocked: false,
      isMessageRequestAccepted: true,
      isPinned: false,
      isSelected: false,
      isSelectMode: false,
      isSignalConversation: false,
      isSMS: false,
      isSpoilerExpanded: {},
      isFavoriteSticker: false,
      isTargeted: false,
      isTargetedCounter: null,
      isTargetedSource: null,
      isVoiceMessagePlayed: false,
      previews: [],
      readStatus: ReadStatus.Read,
      textDirection: TextDirection.Default,
      ...data,
    },
    timestamp: data.timestamp,
  };
}

function quoteOf(
  author: ConversationType,
  sentAt: number,
  text: string
): TimelineMessageProps['quote'] {
  return {
    authorId: author.id,
    authorTitle: author.title,
    bubbleColor: { bubbleColorPreset: 'ultramarine' },
    conversationTitle: 'Climbing',
    isFromMe: author.isMe,
    isGiftBadge: false,
    isViewOnce: false,
    referencedMessageNotFound: false,
    sentAt,
    text,
  };
}

const at = (offset: number) => T0 + offset;

const groupItems: Array<TimelineItemType> = [
  message({
    author: alice,
    timestamp: at(-DAY),
    text: 'Anyone up for the gym tomorrow?',
  }),
  message({
    author: me,
    timestamp: at(-DAY + 40 * SECOND),
    text: 'Yes, after work',
    // Hidden at rest: Alice wrote after it, and later messages have receipts
    status: 'sent',
  }),
  message({
    author: alice,
    timestamp: at(0),
    text: 'It looks really pretty there! The birds are so cute, I would try to domesticate all of them. I would ask what happened but I do not want to be intrusive.',
  }),
  message({
    author: me,
    timestamp: at(18 * SECOND),
    text: 'they are still alive',
  }),
  message({
    author: me,
    timestamp: at(25 * SECOND),
    text: 'just had poorly diagnosed and undiagnosed issues and neglect',
    isEditedMessage: true,
  }),
  message({
    author: me,
    timestamp: at(41 * SECOND),
    text: 'https://signal.org/blog/',
    previews: [
      {
        domain: 'signal.org',
        image: fakeAttachment({
          contentType: IMAGE_JPEG,
          fileName: 'nathan-anderson-316188-unsplash.jpg',
          height: 2000,
          url: '/fixtures/nathan-anderson-316188-unsplash.jpg',
          width: 3000,
        }),
        isStickerPack: false,
        isCallLink: false,
        title: 'Signal Blog',
        description:
          'Say "hello" to a different messaging experience. An unexpected focus on privacy, combined with all of the features you expect.',
        url: 'https://signal.org/blog/',
        date: new Date(2026, 2, 10).valueOf(),
      },
    ],
  }),
  message({
    author: alice,
    timestamp: at(1 * MINUTE + 3 * SECOND),
    text: 'Oooo I will check it out after work',
    quote: quoteOf(me, at(41 * SECOND), 'https://signal.org/blog/'),
  }),
  message({
    author: chen,
    timestamp: at(1 * MINUTE + 40 * SECOND),
    text: 'https://en.wikipedia.org/wiki/Bell_miner',
    previews: [
      {
        domain: 'en.wikipedia.org',
        isStickerPack: false,
        isCallLink: false,
        title: 'Bell miner - Wikipedia',
        description:
          'The bell miner, commonly known as the bellbird, is a colonial honeyeater endemic to southeastern Australia.',
        url: 'https://en.wikipedia.org/wiki/Bell_miner',
      },
    ],
  }),
  message({
    author: chen,
    timestamp: at(1 * MINUTE + 52 * SECOND),
    text: '🔥',
  }),
  message({
    author: bart,
    timestamp: at(2 * MINUTE),
    text: 'navigating the social services here is a nightmare, yesterday six parties had to engage with each other to approve a basic thing',
    contactLabel: {
      labelEmoji: Emoji.assertVariant('🍗'),
      labelString: 'Chicken Taster',
    },
    reactions: [
      {
        emoji: Emoji.getDefaultVariant(FakeEmoji.THUMBS_UP),
        from: alice,
        timestamp: at(3 * MINUTE),
      },
      {
        emoji: Emoji.getDefaultVariant(FakeEmoji.THUMBS_UP),
        from: me,
        timestamp: at(3 * MINUTE),
      },
      {
        emoji: FakeEmoji.JOY,
        from: chen,
        timestamp: at(3 * MINUTE),
      },
    ],
  }),
  message({
    author: bart,
    timestamp: at(2 * MINUTE + 30 * SECOND),
    attachments: [
      fakeAttachment({
        contentType: IMAGE_PNG,
        fileName: 'cat-screenshot.png',
        url: '/fixtures/cat-screenshot.png',
        width: 400,
        height: 332,
      }),
    ],
  }),
  message({
    author: alice,
    timestamp: at(4 * MINUTE),
    text: 'Here is the lighthouse',
    attachments: [
      fakeAttachment({
        contentType: IMAGE_JPEG,
        fileName: 'tina-rolf-269345-unsplash.jpg',
        url: '/fixtures/tina-rolf-269345-unsplash.jpg',
        width: 3000,
        height: 1680,
      }),
    ],
  }),
  message({
    author: alice,
    timestamp: at(4 * MINUTE + 10 * SECOND),
    attachments: [
      fakeAttachment({
        contentType: stringToMIMEType('application/pdf'),
        fileName: 'trip-itinerary.pdf',
        url: 'trip-itinerary.pdf',
        size: 1_350_000,
      }),
    ],
  }),
  {
    type: 'timerNotification',
    data: {
      disabled: false,
      expireTimer: DurationInSeconds.fromHours(8),
      title: alice.title,
      type: 'fromOther',
    },
    timestamp: at(5 * MINUTE),
  },
  message({
    author: me,
    timestamp: at(6 * MINUTE),
    isSticker: true,
    stickerRef: { packId: 'abc', stickerId: 1 },
    attachments: [
      fakeAttachment({
        url: '/fixtures/512x515-thumbs-up-lincoln.webp',
        fileName: '512x515-thumbs-up-lincoln.webp',
        contentType: IMAGE_WEBP,
        width: 128,
        height: 128,
      }),
    ],
  }),
  message({
    author: me,
    timestamp: at(6 * MINUTE + 20 * SECOND),
    text: 'did that one send?',
    status: 'error',
  }),
  message({
    author: chen,
    timestamp: at(7 * MINUTE),
    deletedForEveryone: true,
  }),
  message({
    author: chen,
    timestamp: at(7 * MINUTE + 5 * SECOND),
    text: 'This one will disappear',
    expirationLength: 8 * HOUR,
    // Relative to now, or the timer would show as expired
    expirationTimestamp: Date.now() + 6 * HOUR,
  }),
  {
    type: 'groupNotification',
    data: {
      changes: [{ type: 'name', newName: 'Climbing and birds' }],
      from: alice,
    },
    timestamp: at(8 * MINUTE),
  },
  message({
    author: me,
    timestamp: at(9 * MINUTE),
    text: 'Welcome back! Multiple\nlines\nof text, with a long one at the end that should wrap around to the content column of this message rather than under the name.',
    status: 'delivered',
  }),
  message({
    author: me,
    timestamp: at(9 * MINUTE + 3 * SECOND),
    text: 'see you all at the cliffs',
    status: 'sent',
  }),
  message({
    author: me,
    timestamp: at(9 * MINUTE + 5 * SECOND),
    text: 'sending...',
    status: 'sending',
  }),
];

const actions = {
  acknowledgeGroupMemberNameCollisions: action(
    'acknowledgeGroupMemberNameCollisions'
  ),
  blockGroupLinkRequests: action('blockGroupLinkRequests'),
  cancelAttachmentDownload: action('cancelAttachmentDownload'),
  clearTargetedMessage: action('clearTargetedMessage'),
  copyMessageText: action('copyMessageText'),
  doubleCheckMissingQuoteReference: action('doubleCheckMissingQuoteReference'),
  endPoll: action('endPoll'),
  handleClickCtaButton: action('handleClickCtaButton'),
  handleDebugMessage: action('handleDebugMessage'),
  kickOffAttachmentDownload: action('kickOffAttachmentDownload'),
  markAttachmentAsCorrupted: action('markAttachmentAsCorrupted'),
  markStickerAsFavorite: action('markStickerAsFavorite'),
  maybePeekGroupCall: action('maybePeekGroupCall'),
  messageExpanded: action('messageExpanded'),
  onOpenEditNicknameAndNoteModal: action('onOpenEditNicknameAndNoteModal'),
  onOpenMessageRequestActionsConfirmation: action(
    'onOpenMessageRequestActionsConfirmation'
  ),
  onOutgoingAudioCallInConversation: action(
    'onOutgoingAudioCallInConversation'
  ),
  onOutgoingVideoCallInConversation: action(
    'onOutgoingVideoCallInConversation'
  ),
  onPinnedMessageRemove: action('onPinnedMessageRemove'),
  onReplyToMessage: action('onReplyToMessage'),
  openGiftBadge: action('openGiftBadge'),
  pushPanelForConversation: action('pushPanelForConversation'),
  reactToMessage: action('reactToMessage'),
  replyPrivately: action('replyPrivately'),
  retryDeleteForEveryone: action('retryDeleteForEveryone'),
  retryMessageSend: action('retryMessageSend'),
  returnToActiveCall: action('returnToActiveCall'),
  saveAttachment: action('saveAttachment'),
  saveAttachments: action('saveAttachments'),
  scrollToPinnedMessage: action('scrollToPinnedMessage'),
  scrollToPollMessage: action('scrollToPollMessage'),
  scrollToQuotedMessage: action('scrollToQuotedMessage'),
  sendPollVote: action('sendPollVote'),
  setMessageToEdit: action('setMessageToEdit'),
  setQuoteByMessageId: action('setQuoteByMessageId'),
  showAttachmentDownloadStillInProgressToast: action(
    'showAttachmentDownloadStillInProgressToast'
  ),
  showContactModal: action('showContactModal'),
  showEditHistoryModal: action('showEditHistoryModal'),
  showConversation: action('showConversation'),
  showExpiredIncomingTapToViewToast: action(
    'showExpiredIncomingTapToViewToast'
  ),
  showExpiredOutgoingTapToViewToast: action(
    'showExpiredOutgoingTapToViewToast'
  ),
  showLightbox: action('showLightbox'),
  showLightboxForViewOnceMedia: action('showLightboxForViewOnceMedia'),
  showMediaNoLongerAvailableToast: action('showMediaNoLongerAvailableToast'),
  showPinMessageDialog: action('showPinMessageDialog'),
  showSpoiler: action('showSpoiler'),
  showTapToViewNotAvailableModal: action('showTapToViewNotAvailableModal'),
  startConversation: action('startConversation'),
  targetMessage: action('targetMessage'),
  toggleDeleteMessagesModal: action('toggleDeleteMessagesModal'),
  toggleForwardMessagesModal: action('toggleForwardMessagesModal'),
  toggleSafetyNumberModal: action('toggleSafetyNumberModal'),
  toggleSelectMessage: action('toggleSelectMessage'),
  viewStory: action('viewStory'),
};

function IrcTimeline({
  items,
  isGroup,
  isSelectMode = false,
  targetedIndex,
}: {
  items: ReadonlyArray<TimelineItemType>;
  isGroup: boolean;
  isSelectMode?: boolean;
  targetedIndex?: number;
}): JSX.Element {
  const theme = useContext(StorybookThemeContext);
  const widthBreakpoint = getWidthBreakpoint(window.innerWidth);
  const messages = items.flatMap(item =>
    item.type === 'message' ? [item.data] : []
  );
  const messageIds = messages.map(data => data.id);
  const getMessage = (id: string) => messages.find(data => data.id === id);
  const statusAtRestMessageIds = new Set([
    getNewestReceiptMessageId(messageIds, getMessage),
    getNewestSentMessageId(messageIds, getMessage),
  ]);
  return (
    <div
      className={classNames('module-timeline', {
        'module-timeline--width-medium':
          widthBreakpoint === WidthBreakpoint.Medium,
        'module-timeline--width-wide': widthBreakpoint === WidthBreakpoint.Wide,
      })}
      style={{ height: '100vh' }}
    >
      <main className="module-timeline__messages__container">
        <div
          className="module-timeline__messages module-timeline__messages--have-newest module-timeline__messages--have-oldest"
          role="list"
        >
          {items.map((item, index) => {
            const previous = items[index - 1];
            const next = items[index + 1];
            const isMessage = item.type === 'message';
            const isTargeted = index === targetedIndex;
            const isSelected = isSelectMode && index % 3 === 1;
            // A message's data takes precedence over TimelineItem's props
            const renderedItem =
              item.type === 'message'
                ? {
                    ...item,
                    data: {
                      ...item.data,
                      isSelected,
                      isSelectMode,
                      ...(isTargeted && {
                        isTargetedCounter: 1,
                        isTargetedSource:
                          TargetedMessageSource.NavigateToMessage,
                      }),
                    },
                  }
                : item;
            const shouldCollapseAbove =
              isMessage && areMessagesInSameGroup(previous, false, item);
            const shouldCollapseBelow =
              isMessage && areMessagesInSameGroup(item, false, next);
            return (
              <div
                key={item.data && 'id' in item.data ? item.data.id : index}
                className={
                  isMessage && statusAtRestMessageIds.has(item.data.id)
                    ? 'module-timeline__status-at-rest'
                    : undefined
                }
                role="listitem"
              >
                <TimelineItem
                  {...actions}
                  containerElementRef={{ current: null }}
                  containerWidthBreakpoint={widthBreakpoint}
                  conversationId="conversation-id"
                  getPreferredBadge={() => undefined}
                  getSharedGroupNames={() => []}
                  i18n={i18n}
                  id={`item-${index}`}
                  interactivity={MessageInteractivity.Normal}
                  isBlocked={false}
                  isGroup={isGroup}
                  isNextItemCallingNotification={false}
                  isSelected={isSelected}
                  isSelectMode={isSelectMode}
                  isSignalConversation={false}
                  isTargeted={isTargeted}
                  item={renderedItem}
                  platform="linux"
                  renderAudioAttachment={() => <div>*AudioAttachment*</div>}
                  renderContact={() => <div>*ContactName*</div>}
                  renderItem={() => <div />}
                  renderReactionPicker={props => (
                    <ReactionPicker
                      i18n={i18n}
                      preferredReactionEmoji={getDefaultPreferredReactionEmojis(
                        Emoji.SkinTone.None
                      )}
                      {...props}
                    />
                  )}
                  renderUniversalTimerNotification={() => (
                    <div>*UniversalTimerNotification*</div>
                  )}
                  shouldCollapseAbove={shouldCollapseAbove}
                  shouldCollapseBelow={shouldCollapseBelow}
                  shouldHideMetadata={
                    isMessage &&
                    shouldCurrentMessageHideMetadata(
                      shouldCollapseBelow,
                      item,
                      next
                    )
                  }
                  shouldRenderDateHeader={
                    previous == null ||
                    (item.timestamp > previous.timestamp &&
                      !isSameDay(previous.timestamp, item.timestamp))
                  }
                  startConversationWithSharedContact={action(
                    'startConversationWithSharedContact'
                  )}
                  targetedMessage={null}
                  theme={theme}
                />
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}

export function Group(): JSX.Element {
  return <IrcTimeline items={groupItems} isGroup />;
}

/** The message flashes like after clicking a quote of it */
export function JumpedToMessage(): JSX.Element {
  return <IrcTimeline items={groupItems} isGroup targetedIndex={2} />;
}

/** Choosing messages to forward or delete, some of them chosen */
export function SelectMode(): JSX.Element {
  return <IrcTimeline items={groupItems} isGroup isSelectMode />;
}

const directItems = groupItems
  .filter(item =>
    item.type === 'message'
      ? item.data.author.id === alice.id || item.data.author.id === me.id
      : item.type !== 'groupNotification'
  )
  .map(item =>
    item.type === 'message'
      ? {
          ...item,
          data: {
            ...item.data,
            conversationType: 'direct' as const,
            // Like getCachedConversationMemberColorsSelector
            contactNameColor: '200' as const,
          },
        }
      : item
  );

export function Direct(): JSX.Element {
  return <IrcTimeline items={directItems} isGroup={false} />;
}
