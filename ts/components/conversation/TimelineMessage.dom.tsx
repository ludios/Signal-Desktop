// Copyright 2019 Signal Messenger, LLC
// SPDX-License-Identifier: AGPL-3.0-only

import {
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {
  ReactNode,
  ComponentProps,
  JSX,
  MouseEvent,
  RefObject,
} from 'react';
import { Popover } from 'radix-ui';
import { tinykeys } from 'tinykeys';
import { isDownloaded } from '../../util/Attachment.std.ts';
import { Message, MessageInteractivity } from './Message.dom.tsx';
import type { SmartReactionPicker } from '../../state/smart/ReactionPicker.dom.tsx';
import type {
  PropsActions as MessagePropsActions,
  PropsData as MessagePropsData,
  PropsHousekeeping,
} from './Message.dom.tsx';
import type { PushPanelForConversationActionType } from '../../state/ducks/conversations.preload.ts';
import { useHasAnyOverlay } from '../../hooks/useKeyboardShortcuts.dom.tsx';
import { PanelType } from '../../types/Panels.std.ts';
import type {
  DeleteMessagesPropsType,
  ForwardMessagesPayload,
} from '../../state/ducks/globalModals.preload.ts';
import { useScrollerLock } from '../../hooks/useScrollLock.dom.tsx';
import { MessageContextMenu } from './MessageContextMenu.dom.tsx';
import { ForwardMessagesModalType } from '../ForwardMessagesModal.dom.tsx';
import { useGroupedAndOrderedReactions } from '../../util/groupAndOrderReactions.std.ts';
import { isNotNil } from '../../util/isNotNil.std.ts';
import type { AxoMenuBuilder } from '@signalapp/axo/AxoMenuBuilder';
import { AxoContextMenu } from '@signalapp/axo/AxoContextMenu';
import type { Emoji } from '@signalapp/emoji';
import type { StickerReferenceType } from '../../types/Stickers.preload.ts';

const { useAxoContextMenuOutsideKeyboardTrigger } = AxoContextMenu;

export type PropsData = {
  canDownload: boolean;
  canCopy: boolean;
  canEditMessage: boolean;
  canEndPoll: boolean;
  canForward: boolean;
  canRetry: boolean;
  canRetryDeleteForEveryone: boolean;
  canReact: boolean;
  canReply: boolean;
  canReplyPrivately: boolean;
  canPinMessage: boolean;
  selectedReaction?: Emoji.Variant;
  stickerRef: StickerReferenceType | undefined;
  isFavoriteSticker: boolean;
  isTargeted: boolean;
  isSignalConversation: boolean;
} & Omit<
  MessagePropsData,
  'renderingContext' | 'menu' | 'isPopupOpen' | 'contentRef'
>;

export type PropsActions = {
  onPinnedMessageRemove: (messageId: string) => void;
  pushPanelForConversation: PushPanelForConversationActionType;
  toggleDeleteMessagesModal: (props: DeleteMessagesPropsType) => void;
  toggleForwardMessagesModal: (payload: ForwardMessagesPayload) => void;
  endPoll: (id: string) => void;
  reactToMessage: (
    id: string,
    { emoji, remove }: { emoji: Emoji.Variant; remove: boolean }
  ) => void;
  retryMessageSend: (id: string) => void;
  sendPollVote: (params: {
    messageId: string;
    optionIndexes: ReadonlyArray<number>;
  }) => void;
  copyMessageText: (id: string) => void;
  retryDeleteForEveryone: (id: string) => void;
  setMessageToEdit: (conversationId: string, messageId: string) => unknown;
  setQuoteByMessageId: (conversationId: string, messageId: string) => void;
  replyPrivately: (messageId: string) => void;
  toggleSelectMessage: (
    conversationId: string,
    messageId: string,
    shift: boolean,
    selected: boolean
  ) => void;
  showPinMessageDialog: (
    messageId: string,
    isPinningDisappearingMessage: boolean
  ) => void;
  handleClickCtaButton: (callToActionId: string) => void;
  handleDebugMessage: () => void;
  markStickerAsFavorite: (
    stickerRef: StickerReferenceType,
    markAsFavorite: boolean
  ) => void;
} & Omit<MessagePropsActions, 'onToggleSelect' | 'onReplyToMessage'>;

export type Props = PropsData &
  PropsActions &
  Omit<PropsHousekeeping, 'isAttachmentPending'> & {
    renderReactionPicker: (
      props: ComponentProps<typeof SmartReactionPicker>
    ) => JSX.Element;
  };

/**
 * Message with menu/context-menu (as necessary for rendering in the timeline)
 */
export function TimelineMessage(props: Props): JSX.Element {
  const {
    attachments,
    canDownload,
    canCopy,
    canEditMessage,
    canEndPoll,
    canForward,
    canReact,
    canReply,
    canReplyPrivately,
    canRetry,
    canRetryDeleteForEveryone,
    canPinMessage,
    containerElementRef,
    conversationId,
    i18n,
    id,
    interactivity,
    isFavoriteSticker,
    isPinned,
    isSignalConversation,
    isTargeted,
    kickOffAttachmentDownload,
    copyMessageText,
    endPoll,
    expirationLength,
    handleDebugMessage,
    markStickerAsFavorite,
    onPinnedMessageRemove,
    pushPanelForConversation,
    reactToMessage,
    renderReactionPicker,
    replyPrivately,
    retryDeleteForEveryone,
    retryMessageSend,
    saveAttachment,
    saveAttachments,
    showAttachmentDownloadStillInProgressToast,
    showPinMessageDialog,
    selectedReaction,
    setQuoteByMessageId,
    setMessageToEdit,
    stickerRef,
    timestamp,
    toggleDeleteMessagesModal,
    toggleForwardMessagesModal,
    toggleSelectMessage,
  } = props;

  const [reactionPickerOpen, setReactionPickerOpen] = useState(false);
  const [contextMenuOpen, setContextMenuOpen] = useState(false);
  // Opened from the reactions above the context menu
  const [contextMenuEmojiPickerOpen, setContextMenuEmojiPickerOpen] =
    useState(false);

  // The reaction picker opens above the message's content
  const contentRef = useRef<HTMLDivElement>(null);

  const reactionPickerCollisionBoundary = containerElementRef.current;

  const toggleReactionPicker = useCallback((onlyRemove = false): void => {
    setReactionPickerOpen(open => (onlyRemove ? false : !open));
  }, []);

  const closeReactionPicker = useCallback(() => {
    setReactionPickerOpen(false);
  }, []);

  useScrollerLock({
    reason: 'TimelineMessage reactionPicker',
    lockScrollWhen: reactionPickerOpen,
    onUserInterrupt() {
      toggleReactionPicker(true);
    },
  });

  const openGenericAttachment = useCallback(
    (event?: MouseEvent): void => {
      if (event) {
        event.preventDefault();
        event.stopPropagation();
      }

      if (!attachments || attachments.length === 0) {
        return;
      }

      let attachmentsInProgress = 0;
      // check if any attachment needs to be downloaded from servers
      for (const attachment of attachments) {
        if (!isDownloaded(attachment)) {
          kickOffAttachmentDownload({ messageId: id });

          attachmentsInProgress += 1;
        }
      }

      if (attachmentsInProgress !== 0) {
        showAttachmentDownloadStillInProgressToast(attachmentsInProgress);
      }

      if (attachments.length !== 1) {
        saveAttachments(attachments, timestamp);
      } else {
        // oxlint-disable-next-line typescript/no-non-null-assertion
        saveAttachment(attachments[0]!, timestamp);
      }
    },
    [
      kickOffAttachmentDownload,
      saveAttachments,
      saveAttachment,
      showAttachmentDownloadStillInProgressToast,
      attachments,
      id,
      timestamp,
    ]
  );

  const canSelect = interactivity === MessageInteractivity.Normal;

  const handleDownload = canDownload ? openGenericAttachment : null;

  const handleFavoriteSticker = useCallback(() => {
    if (!stickerRef) {
      return;
    }

    markStickerAsFavorite(stickerRef, !isFavoriteSticker);
  }, [isFavoriteSticker, stickerRef, markStickerAsFavorite]);

  const handleReplyToMessage = useCallback(() => {
    if (!canReply) {
      return;
    }
    setQuoteByMessageId(conversationId, id);
  }, [canReply, conversationId, id, setQuoteByMessageId]);

  const handleReact = useCallback(() => {
    if (canReact) {
      toggleReactionPicker();
    }
  }, [canReact, toggleReactionPicker]);

  const isDisappearingMessage = expirationLength != null;

  const handleOpenPinMessageDialog = useCallback(() => {
    showPinMessageDialog(id, isDisappearingMessage);
  }, [showPinMessageDialog, id, isDisappearingMessage]);

  const handleUnpinMessage = useCallback(() => {
    onPinnedMessageRemove(id);
  }, [onPinnedMessageRemove, id]);

  const hasOverlay = useHasAnyOverlay();

  const onReactShortcut = useEffectEvent((event: KeyboardEvent) => {
    if (hasOverlay) {
      return;
    }
    if (!isTargeted) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    handleReact();
  });

  useEffect(() => {
    return tinykeys(window, {
      '$mod+Shift+E': onReactShortcut,
    });
  }, []);

  const groupedReactions = useGroupedAndOrderedReactions(
    props.reactions,
    'variant'
  );

  const messageEmojis = useMemo(() => {
    return groupedReactions
      .map(groupedReaction => {
        return groupedReaction?.[0]?.variant;
      })
      .filter(isNotNil);
  }, [groupedReactions]);

  const pickReaction = useCallback(
    (emoji: Emoji.Variant) => {
      reactToMessage(id, {
        emoji,
        remove: emoji === selectedReaction,
      });
    },
    [reactToMessage, id, selectedReaction]
  );

  const handleMessageContextMenuOpenChange = useCallback(
    (open: boolean) => {
      setContextMenuOpen(open);
      if (open) {
        setContextMenuEmojiPickerOpen(false);
        closeReactionPicker();
      }
    },
    [closeReactionPicker]
  );

  const closeContextMenu = useCallback(() => {
    setContextMenuOpen(false);
  }, []);

  // The menu gives way to the full emoji picker, and closes with it
  const handleContextMenuEmojiPickerOpenChange = useCallback(
    (open: boolean) => {
      if (open) {
        setContextMenuEmojiPickerOpen(true);
      } else {
        closeContextMenu();
      }
    },
    [closeContextMenu]
  );

  const renderMessageContextMenu = useCallback(
    (renderer: AxoMenuBuilder.Renderer, children: ReactNode): JSX.Element => {
      return (
        <MessageContextMenu
          i18n={i18n}
          renderer={renderer}
          open={contextMenuOpen}
          onOpenChange={handleMessageContextMenuOpenChange}
          reactionPicker={
            canReact && contextMenuOpen
              ? renderReactionPicker({
                  autoFocus: false,
                  selected: selectedReaction,
                  onClose: closeContextMenu,
                  onEmojiPickerOpenChange:
                    handleContextMenuEmojiPickerOpenChange,
                  onPick: emoji => {
                    closeContextMenu();
                    pickReaction(emoji);
                  },
                  messageEmojis,
                })
              : null
          }
          isHidden={contextMenuEmojiPickerOpen}
          onDownload={handleDownload}
          onEdit={
            canEditMessage ? () => setMessageToEdit(conversationId, id) : null
          }
          onReplyToMessage={canReply ? handleReplyToMessage : null}
          onReplyPrivately={canReplyPrivately ? () => replyPrivately(id) : null}
          onEndPoll={canEndPoll ? () => endPoll(id) : null}
          onRetryMessageSend={canRetry ? () => retryMessageSend(id) : null}
          onRetryDeleteForEveryone={
            canRetryDeleteForEveryone ? () => retryDeleteForEveryone(id) : null
          }
          onCopy={canCopy ? () => copyMessageText(id) : null}
          onSelect={
            canSelect
              ? () => toggleSelectMessage(conversationId, id, false, true)
              : null
          }
          onForward={
            canForward
              ? () =>
                  toggleForwardMessagesModal({
                    type: ForwardMessagesModalType.Forward,
                    messageIds: [id],
                  })
              : null
          }
          onDeleteMessage={() => {
            toggleDeleteMessagesModal({
              conversationId,
              messageIds: [id],
            });
          }}
          onFavoriteSticker={
            stickerRef && !isFavoriteSticker ? handleFavoriteSticker : null
          }
          onUnfavoriteSticker={
            stickerRef && isFavoriteSticker ? handleFavoriteSticker : null
          }
          onPinMessage={
            canPinMessage && !isPinned ? handleOpenPinMessageDialog : null
          }
          onUnpinMessage={canPinMessage && isPinned ? handleUnpinMessage : null}
          onMoreInfo={() =>
            pushPanelForConversation({
              type: PanelType.MessageDetails,
              args: { messageId: id },
            })
          }
          onDebugMessage={handleDebugMessage}
        >
          {children}
        </MessageContextMenu>
      );
    },
    [
      canCopy,
      canEditMessage,
      canForward,
      canPinMessage,
      canReact,
      canReply,
      canReplyPrivately,
      canRetry,
      canSelect,
      canEndPoll,
      canRetryDeleteForEveryone,
      closeContextMenu,
      contextMenuEmojiPickerOpen,
      contextMenuOpen,
      conversationId,
      copyMessageText,
      handleDebugMessage,
      handleDownload,
      handleFavoriteSticker,
      handleContextMenuEmojiPickerOpenChange,
      handleMessageContextMenuOpenChange,
      handleOpenPinMessageDialog,
      handleUnpinMessage,
      endPoll,
      handleReplyToMessage,
      i18n,
      id,
      isFavoriteSticker,
      isPinned,
      messageEmojis,
      pickReaction,
      pushPanelForConversation,
      renderReactionPicker,
      replyPrivately,
      retryDeleteForEveryone,
      retryMessageSend,
      selectedReaction,
      setMessageToEdit,
      stickerRef,
      toggleDeleteMessagesModal,
      toggleForwardMessagesModal,
      toggleSelectMessage,
    ]
  );

  const renderMenu = useCallback(() => {
    return (
      <Popover.Root
        open={reactionPickerOpen}
        onOpenChange={setReactionPickerOpen}
        modal={false}
      >
        <Popover.Anchor
          // Radix reads the ref after mounting, so it's set by then
          virtualRef={contentRef as RefObject<HTMLDivElement>}
        />
        <Popover.Portal>
          <Popover.Content
            aria-label={i18n('icu:reactToMessage')}
            side="top"
            align="start"
            sideOffset={4}
            collisionBoundary={reactionPickerCollisionBoundary}
            collisionPadding={{ top: 16, bottom: 16, left: 8, right: 8 }}
            // ReactionPicker manages its own focus
            onOpenAutoFocus={event => event.preventDefault()}
            onCloseAutoFocus={event => event.preventDefault()}
            onFocusOutside={event => event.preventDefault()}
          >
            {renderReactionPicker({
              selected: selectedReaction,
              onClose: closeReactionPicker,
              onPick: emoji => {
                toggleReactionPicker(true);
                pickReaction(emoji);
              },
              messageEmojis,
            })}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    );
  }, [
    i18n,
    reactionPickerOpen,
    reactionPickerCollisionBoundary,
    closeReactionPicker,
    renderReactionPicker,
    selectedReaction,
    pickReaction,
    toggleReactionPicker,
    messageEmojis,
  ]);

  const handleWrapperKeyDown = useAxoContextMenuOutsideKeyboardTrigger();

  return (
    <Message
      {...props}
      renderingContext="conversation/TimelineItem"
      renderMenu={isSignalConversation ? undefined : renderMenu}
      isPopupOpen={contextMenuOpen || reactionPickerOpen}
      contentRef={contentRef}
      renderMessageContextMenu={renderMessageContextMenu}
      onToggleSelect={(selected, shift) => {
        toggleSelectMessage(conversationId, id, shift, selected);
      }}
      onReplyToMessage={handleReplyToMessage}
      onWrapperKeyDown={handleWrapperKeyDown}
    />
  );
}
