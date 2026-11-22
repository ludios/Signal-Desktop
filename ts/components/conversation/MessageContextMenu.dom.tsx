// Copyright 2023 Signal Messenger, LLC
// SPDX-License-Identifier: AGPL-3.0-only

import {
  useMemo,
  useRef,
  type ReactNode,
  type JSX,
  type RefObject,
} from 'react';
import classNames from 'classnames';
import { Popover } from 'radix-ui';
import type { LocalizerType } from '../../types/I18N.std.ts';
import { AxoMenuBuilder } from '@signalapp/axo/AxoMenuBuilder';
import { tw } from '@signalapp/axo/tw';
import { isInternalFeaturesEnabled } from '../../util/isInternalFeaturesEnabled.std.ts';

// How far the reaction picker overhangs the menu's side, so that its first
// emoji is centered over the menu's icons: the picker's 1px border, 7px
// padding and half its 40px buttons, less the menu's 6px padding, its items'
// 6px padding and half their 16px icons
const REACTION_PICKER_OVERHANG = 8;
// Radix's collision padding, from the window's edges
const COLLISION_PADDING = 6;

// Where the reaction picker starts, above the menu: overhanging the menu's
// start, or if the picker doesn't fit that way, so that it overhangs its end
function createReactionPickerAnchor(
  menuBoxRef: RefObject<HTMLElement | null>,
  reactionPickerRef: RefObject<HTMLElement | null>
) {
  return {
    // Lets Radix follow the menu as it moves
    get contextElement() {
      return menuBoxRef.current ?? undefined;
    },
    getBoundingClientRect() {
      const menu = menuBoxRef.current?.getBoundingClientRect() ?? new DOMRect();
      const width = reactionPickerRef.current?.offsetWidth ?? 0;
      const startAligned = menu.left - REACTION_PICKER_OVERHANG;
      const left =
        startAligned + width <=
        document.documentElement.clientWidth - COLLISION_PADDING
          ? startAligned
          : menu.right + REACTION_PICKER_OVERHANG - width;
      return new DOMRect(left, menu.top, width, menu.height);
    },
  };
}

type MessageContextMenuProps = Readonly<{
  i18n: LocalizerType;
  renderer: AxoMenuBuilder.Renderer;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  disabled?: boolean;
  // Shown above the menu, while it's open
  reactionPicker?: ReactNode;
  // While the reaction picker is shown, hides the menu, leaving the picker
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
  const menuBoxRef = useRef<HTMLSpanElement>(null);
  const reactionPickerRef = useRef<HTMLDivElement>(null);

  const reactionPickerAnchor = useMemo(
    () => ({
      // It reads the refs only when Radix measures it, after rendering
      // oxlint-disable-next-line react/refs
      current: createReactionPickerAnchor(menuBoxRef, reactionPickerRef),
    }),
    []
  );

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
            {/* Goes with the strip. If Axo menus faded out on closing (they
                don't), it would have to stay through the fade. */}
            {isHidden && (
              <span hidden className="MessageContextMenu__hide-menu" />
            )}
            {/* The menu's box */}
            <span
              ref={menuBoxRef}
              aria-hidden
              className={tw('pointer-events-none absolute inset-0')}
            />
            <Popover.Anchor virtualRef={reactionPickerAnchor} />
            <Popover.Portal>
              <Popover.Content
                ref={reactionPickerRef}
                aria-label={i18n('icu:reactToMessage')}
                className={classNames(
                  'MessageContextMenu__reactions',
                  tw('legacy-z-index-context-menu')
                )}
                side="top"
                align="start"
                sideOffset={6}
                collisionPadding={COLLISION_PADDING}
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
