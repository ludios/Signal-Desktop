// Copyright 2023 Signal Messenger, LLC
// SPDX-License-Identifier: AGPL-3.0-only

import { useRef, type ReactNode, type JSX } from 'react';
import classNames from 'classnames';
import { Popover } from 'radix-ui';
import type { LocalizerType } from '../../types/I18N.std.ts';
import { AxoMenuBuilder } from '@signalapp/axo/AxoMenuBuilder';
import { tw } from '@signalapp/axo/tw';
import { isInternalFeaturesEnabled } from '../../util/isInternalFeaturesEnabled.std.ts';

type MessageContextMenuProps = Readonly<{
  i18n: LocalizerType;
  renderer: AxoMenuBuilder.Renderer;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  disabled?: boolean;
  // Shown above the menu, while it's open
  reactionPicker?: ReactNode;
  // Hides the menu, leaving the reaction picker
  isHidden?: boolean;
  onDebugMessage: (() => void) | null;
  onDownload: (() => void) | null;
  onEdit: (() => void) | null;
  onReplyToMessage: (() => void) | null;
  onReplyPrivately: (() => void) | null;
  onEndPoll: (() => void) | null;
  onRetryMessageSend: (() => void) | null;
  onRetryDeleteForEveryone: (() => void) | null;
  onCopy: (() => void) | null;
  onForward: (() => void) | null;
  onDeleteMessage: (() => void) | null;
  onFavoriteSticker: (() => void) | null;
  onUnfavoriteSticker: (() => void) | null;
  onPinMessage: (() => void) | null;
  onUnpinMessage: (() => void) | null;
  onMoreInfo: (() => void) | null;
  onSelect: (() => void) | null;
  children: ReactNode;
}>;

export function MessageContextMenu({
  i18n,
  renderer,
  open,
  onOpenChange,
  disabled,
  reactionPicker,
  isHidden,
  onDebugMessage,
  onDownload,
  onEdit,
  onFavoriteSticker,
  onUnfavoriteSticker,
  onReplyToMessage,
  onReplyPrivately,
  onEndPoll,
  onMoreInfo,
  onCopy,
  onSelect,
  onRetryMessageSend,
  onRetryDeleteForEveryone,
  onForward,
  onDeleteMessage,
  onPinMessage,
  onUnpinMessage,
  children,
}: MessageContextMenuProps): JSX.Element {
  const shouldReturnFocusToTrigger = useRef(true);

  return (
    <AxoMenuBuilder.Root
      renderer={renderer}
      open={open}
      onOpenChange={onOpenChange}
    >
      <AxoMenuBuilder.Trigger disabled={disabled}>
        {children}
      </AxoMenuBuilder.Trigger>
      <AxoMenuBuilder.Content
        onCloseAutoFocus={e => {
          if (!shouldReturnFocusToTrigger.current) {
            e.preventDefault();
            // Only for the item that took focus elsewhere
            shouldReturnFocusToTrigger.current = true;
          }
        }}
      >
        {isHidden && <span hidden className="MessageContextMenu__hide-menu" />}
        {reactionPicker != null && (
          <Popover.Root
            open
            onOpenChange={nextOpen => {
              // Escape, while the picker is the topmost layer
              if (!nextOpen) {
                onOpenChange?.(false);
              }
            }}
          >
            <Popover.Anchor asChild>
              <span
                aria-hidden
                className={tw('pointer-events-none absolute inset-0')}
              />
            </Popover.Anchor>
            <Popover.Portal>
              <Popover.Content
                aria-label={i18n('icu:reactToMessage')}
                className={classNames(
                  'MessageContextMenu__reactions',
                  tw('legacy-z-index-context-menu')
                )}
                side="top"
                align="start"
                // Centers the first emoji over the menu's icons
                alignOffset={-8}
                sideOffset={6}
                collisionPadding={6}
                // While a modal menu is open, Radix lets only layers mounted
                // after it take pointer events, and this one may have mounted
                // first. It's inside the menu, so clicks on it don't close
                // the menu.
                style={{ pointerEvents: 'auto' }}
                // The menu keeps focus, and closes the picker as it closes
                onOpenAutoFocus={event => event.preventDefault()}
                onCloseAutoFocus={event => event.preventDefault()}
                onInteractOutside={event => event.preventDefault()}
                // As the menu does, so Escape doesn't also act on the page
                onEscapeKeyDown={event => event.stopPropagation()}
              >
                {reactionPicker}
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>
        )}
        {onDownload && (
          <AxoMenuBuilder.Item symbol="download" onSelect={onDownload}>
            {i18n('icu:MessageContextMenu__download')}
          </AxoMenuBuilder.Item>
        )}
        {onReplyToMessage && (
          <AxoMenuBuilder.Item
            symbol="reply"
            onSelect={() => {
              // onReplyToMessage will focus the quill input
              shouldReturnFocusToTrigger.current = false;
              onReplyToMessage();
            }}
          >
            {i18n('icu:MessageContextMenu__reply')}
          </AxoMenuBuilder.Item>
        )}
        {onFavoriteSticker && (
          <AxoMenuBuilder.Item symbol="star" onSelect={onFavoriteSticker}>
            {i18n('icu:messageContextMenu__sticker--addFavorite')}
          </AxoMenuBuilder.Item>
        )}
        {onUnfavoriteSticker && (
          <AxoMenuBuilder.Item
            symbol="star-slash"
            onSelect={onUnfavoriteSticker}
          >
            {i18n('icu:messageContextMenu__sticker--removeFavorite')}
          </AxoMenuBuilder.Item>
        )}
        {onReplyPrivately && (
          <AxoMenuBuilder.Item
            symbol="person-reply"
            onSelect={() => {
              shouldReturnFocusToTrigger.current = false;
              onReplyPrivately();
            }}
          >
            {i18n('icu:MessageContextMenu__reply-directly')}
          </AxoMenuBuilder.Item>
        )}
        {onEndPoll && (
          <AxoMenuBuilder.Item symbol="stop-circle" onSelect={onEndPoll}>
            {i18n('icu:Poll__end-poll')}
          </AxoMenuBuilder.Item>
        )}
        {onForward && (
          <AxoMenuBuilder.Item
            symbol="forward"
            onSelect={() => {
              // forward modal takes focus
              shouldReturnFocusToTrigger.current = false;
              onForward();
            }}
          >
            {i18n('icu:MessageContextMenu__forward')}
          </AxoMenuBuilder.Item>
        )}
        {onEdit && (
          <AxoMenuBuilder.Item
            symbol="pencil"
            onSelect={() => {
              // onEdit will focus the quill input
              shouldReturnFocusToTrigger.current = false;
              onEdit();
            }}
          >
            {i18n('icu:edit')}
          </AxoMenuBuilder.Item>
        )}
        {onSelect && (
          <AxoMenuBuilder.Item symbol="check-circle" onSelect={onSelect}>
            {i18n('icu:MessageContextMenu__select')}
          </AxoMenuBuilder.Item>
        )}
        {onCopy && (
          <AxoMenuBuilder.Item symbol="copy" onSelect={onCopy}>
            {i18n('icu:copy')}
          </AxoMenuBuilder.Item>
        )}
        {onPinMessage && (
          <AxoMenuBuilder.Item symbol="pin" onSelect={onPinMessage}>
            {i18n('icu:MessageContextMenu__PinMessage')}
          </AxoMenuBuilder.Item>
        )}
        {onUnpinMessage && (
          <AxoMenuBuilder.Item symbol="pin-slash" onSelect={onUnpinMessage}>
            {i18n('icu:MessageContextMenu__UnpinMessage')}
          </AxoMenuBuilder.Item>
        )}
        {onMoreInfo && (
          <AxoMenuBuilder.Item symbol="info-circle" onSelect={onMoreInfo}>
            {i18n('icu:MessageContextMenu__info')}
          </AxoMenuBuilder.Item>
        )}
        {onDeleteMessage && (
          <AxoMenuBuilder.Item symbol="trash" onSelect={onDeleteMessage}>
            {i18n('icu:MessageContextMenu__deleteMessage')}
          </AxoMenuBuilder.Item>
        )}
        {onRetryMessageSend && (
          <AxoMenuBuilder.Item symbol="send" onSelect={onRetryMessageSend}>
            {i18n('icu:retrySend')}
          </AxoMenuBuilder.Item>
        )}
        {onRetryDeleteForEveryone && (
          <AxoMenuBuilder.Item
            symbol="trash"
            onSelect={onRetryDeleteForEveryone}
          >
            {i18n('icu:retryDeleteForEveryone')}
          </AxoMenuBuilder.Item>
        )}
        {isInternalFeaturesEnabled() && onDebugMessage && (
          <>
            <AxoMenuBuilder.Separator />
            <AxoMenuBuilder.Group>
              <AxoMenuBuilder.Label>Internal</AxoMenuBuilder.Label>
              <AxoMenuBuilder.Item symbol="copy" onSelect={onDebugMessage}>
                Copy & debug message
              </AxoMenuBuilder.Item>
            </AxoMenuBuilder.Group>
          </>
        )}
      </AxoMenuBuilder.Content>
    </AxoMenuBuilder.Root>
  );
}
