// Copyright 2026 Signal Messenger, LLC
// SPDX-License-Identifier: AGPL-3.0-only

import type { JSX, KeyboardEvent, ReactNode } from 'react';
import classNames from 'classnames';

import { ContactName, GroupMemberLabel } from './ContactName.dom.tsx';
import { Time } from '../Time.dom.tsx';
import {
  formatTimestamp,
  getDateTimeFormatter,
} from '../../util/formatTimestamp.dom.ts';
import type { ContactNameColorType } from '../../types/ContactNameColor.std.ts';
import type { MemberLabelType } from '../../types/GroupMemberLabels.std.ts';
import type { AttachmentForUIType } from '../../types/Attachment.std.ts';
import { IMAGE_GIF } from '../../types/MIME.std.ts';
import type { LocalizerType } from '../../types/Util.std.ts';
import {
  isAudio,
  isGIF,
  isImage,
  isVideo,
  isVoiceMessage,
} from '../../util/Attachment.std.ts';

const TIME_OPTIONS: Intl.DateTimeFormatOptions = {
  hour: 'numeric',
  minute: '2-digit',
  second: '2-digit',
};

const FULL_DATE_OPTIONS: Intl.DateTimeFormatOptions = {
  weekday: 'long',
  year: 'numeric',
  month: 'long',
  day: 'numeric',
  ...TIME_OPTIONS,
};

/** The time column at the start of IRC-style timeline rows */
export function IrcTime({
  timestamp,
}: Readonly<{ timestamp: number | undefined }>): JSX.Element {
  const { hourCycle } = getDateTimeFormatter(TIME_OPTIONS).resolvedOptions();
  const is12Hour = hourCycle === 'h11' || hourCycle === 'h12';
  const className = classNames(
    'module-message__irc-time',
    is12Hour && 'module-message__irc-time--12-hour'
  );

  if (timestamp == null) {
    return <span className={className} />;
  }

  // Time bounds an out-of-range timestamp, which formatTimestamp also handles.
  // The column stretches to the row's height, so the tooltip is on the time.
  return (
    <span className={className}>
      <Time
        timestamp={timestamp}
        title={formatTimestamp(timestamp, FULL_DATE_OPTIONS)}
      >
        {formatTimestamp(timestamp, TIME_OPTIONS)}
      </Time>
    </span>
  );
}

function stopActivationKeys(event: KeyboardEvent): void {
  if (event.key === 'Enter' || event.key === ' ') {
    event.stopPropagation();
  }
}

export type PropsType = Readonly<{
  authorTitle: string;
  contactNameColor?: ContactNameColorType;
  isSelectMode: boolean;
  /** Whether this is the first message of a run from its sender */
  isRunStart: boolean;
  /** Only in interactive contexts; elsewhere the name is plain text */
  onAuthorClick: (() => void) | undefined;
  timestamp: number;
}>;

/**
 * The time and sender columns at the start of an IRC-style message row. Like
 * in Discord's compact mode and The Lounge, every message names its sender.
 */
export function IrcMessageGutter({
  authorTitle,
  contactNameColor,
  isRunStart,
  isSelectMode,
  onAuthorClick,
  timestamp,
}: PropsType): JSX.Element {
  const name = (
    <ContactName contactNameColor={contactNameColor} title={authorTitle} />
  );
  return (
    <>
      <IrcTime timestamp={timestamp} />
      <div
        className="module-message__irc-author"
        inert={isSelectMode ? true : undefined}
        // Enter and Space on the name must not also open the message
        onKeyDown={stopActivationKeys}
        role="presentation"
      >
        {onAuthorClick ? (
          <button
            type="button"
            className="module-message__irc-author-button"
            // On the name, as the column stretches to the row's height
            title={authorTitle}
            onClick={event => {
              event.stopPropagation();
              // Not at the end of a drag that selected some of the name
              if (
                event.detail > 0 &&
                window.getSelection()?.isCollapsed === false
              ) {
                return;
              }
              onAuthorClick();
            }}
            // One stop per run for the keyboard, like the bubble layout's
            // avatars, but any of the names opens the contact on a click
            tabIndex={isRunStart ? undefined : -1}
          >
            {name}
          </button>
        ) : (
          <span title={authorTitle}>{name}</span>
        )}
      </div>
    </>
  );
}

/**
 * The sender's group member label, at the start of the content rather than in
 * the sender column, where it would be truncated
 */
export function IrcMemberLabel({
  contactLabel,
  contactNameColor,
  onClick,
}: Readonly<{
  contactLabel: MemberLabelType;
  contactNameColor?: ContactNameColorType;
  /** Opens the sender's contact, like the name */
  onClick: (() => void) | undefined;
}>): JSX.Element {
  const label = (
    <GroupMemberLabel
      contactLabel={contactLabel}
      contactNameColor={contactNameColor}
      context="bubble"
    />
  );
  if (!onClick) {
    return <span className="module-message__irc-label">{label}</span>;
  }
  return (
    <button
      type="button"
      className="module-message__irc-label"
      onClick={event => {
        // Not the message's own click, which opens an attachment
        event.stopPropagation();
        onClick();
      }}
      onKeyDown={stopActivationKeys}
    >
      {label}
    </button>
  );
}

/**
 * An IRC-style row for a notification (group change, timer change, ...) or
 * for something else in the content column, with no time
 */
export function IrcNotificationRow({
  children,
  timestamp,
}: Readonly<{
  children: ReactNode;
  timestamp: number | undefined;
}>): JSX.Element {
  return (
    <div className="module-irc-notification">
      <IrcTime timestamp={timestamp} />
      <div className="module-message__irc-author" />
      <div className="module-irc-notification__contents">{children}</div>
    </div>
  );
}

/**
 * Attachments as text, like `[Photo]`, which only copies of the timeline have,
 * as getIrcTranscript adds them to their message's line
 */
export function IrcAttachmentsText({
  attachments,
  i18n,
  isSticker,
}: Readonly<{
  attachments: ReadonlyArray<AttachmentForUIType> | undefined;
  i18n: LocalizerType;
  isSticker: boolean | undefined;
}>): JSX.Element | null {
  // A sticker can be without its attachment, when its data is missing
  let labels: ReadonlyArray<string>;
  if (isSticker) {
    labels = [i18n('icu:message--getNotificationText--stickers')];
  } else if (attachments != null && attachments.length > 0) {
    labels = attachments.map(attachment =>
      getAttachmentLabel(i18n, attachment)
    );
  } else {
    return null;
  }
  return (
    <span className="module-message__irc-copy-only" aria-hidden>
      {labels.map(label => `[${label}]`).join(' ')}
    </span>
  );
}

// In Signal's words for notifications
function getAttachmentLabel(
  i18n: LocalizerType,
  attachment: AttachmentForUIType
): string {
  if (attachment.contentType === IMAGE_GIF || isGIF(attachment)) {
    return i18n('icu:message--getNotificationText--gif');
  }
  if (isImage([attachment])) {
    return i18n('icu:message--getNotificationText--photo');
  }
  if (isVideo([attachment])) {
    return i18n('icu:message--getNotificationText--video');
  }
  if (isVoiceMessage(attachment)) {
    return i18n('icu:message--getNotificationText--voice-message');
  }
  if (isAudio([attachment])) {
    return i18n('icu:message--getNotificationText--audio-message');
  }
  const file = i18n('icu:message--getNotificationText--file');
  // On one line, as on screen, so a line break can't look like another row
  const fileName = attachment.fileName?.replace(/\s+/g, ' ').trim();
  return fileName ? `${file}: ${fileName}` : file;
}
