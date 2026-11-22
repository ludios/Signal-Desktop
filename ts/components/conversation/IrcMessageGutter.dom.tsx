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
