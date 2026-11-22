// Copyright 2026 Signal Messenger, LLC
// SPDX-License-Identifier: AGPL-3.0-only

import type { JSX, ReactNode } from 'react';
import classNames from 'classnames';

import { ContactName } from './ContactName.dom.tsx';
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
}: Readonly<{ timestamp: number }>): JSX.Element {
  const { hourCycle } = getDateTimeFormatter(TIME_OPTIONS).resolvedOptions();
  const is12Hour = hourCycle === 'h11' || hourCycle === 'h12';

  return (
    <time
      className={classNames(
        'module-message__irc-time',
        is12Hour && 'module-message__irc-time--12-hour'
      )}
      dateTime={new Date(timestamp).toISOString()}
      title={formatTimestamp(timestamp, FULL_DATE_OPTIONS)}
    >
      {formatTimestamp(timestamp, TIME_OPTIONS)}
    </time>
  );
}

export type PropsType = Readonly<{
  authorTitle: string;
  contactLabel?: MemberLabelType;
  contactNameColor?: ContactNameColorType;
  isSelectMode: boolean;
  onAuthorClick: () => void;
  showAuthor: boolean;
  timestamp: number;
}>;

/**
 * The time and sender columns at the start of an IRC-style message row. The
 * sender is shown only on the first message of a run of messages from them.
 */
export function IrcMessageGutter({
  authorTitle,
  contactLabel,
  contactNameColor,
  isSelectMode,
  onAuthorClick,
  showAuthor,
  timestamp,
}: PropsType): JSX.Element {
  return (
    <>
      <IrcTime timestamp={timestamp} />
      <div
        className="module-message__irc-author"
        title={showAuthor ? authorTitle : undefined}
        inert={isSelectMode ? true : undefined}
      >
        {showAuthor && (
          <ContactName
            contactLabel={contactLabel}
            contactNameColor={contactNameColor}
            onClick={onAuthorClick}
            title={authorTitle}
          />
        )}
      </div>
    </>
  );
}

/** An IRC-style row for a notification (group change, timer change, ...) */
export function IrcNotificationRow({
  children,
  timestamp,
}: Readonly<{ children: ReactNode; timestamp: number }>): JSX.Element {
  return (
    <div className="module-irc-notification">
      <IrcTime timestamp={timestamp} />
      <div className="module-message__irc-author" />
      <div className="module-irc-notification__contents">{children}</div>
    </div>
  );
}
