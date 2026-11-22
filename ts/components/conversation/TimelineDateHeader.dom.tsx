// Copyright 2022 Signal Messenger, LLC
// SPDX-License-Identifier: AGPL-3.0-only

import type { JSX, ReactElement } from 'react';
import { useEffect, useState } from 'react';
import * as durations from '../../util/durations/index.std.ts';
import type { LocalizerType } from '../../types/Util.std.ts';
import { formatDate, formatTimestamp } from '../../util/formatTimestamp.dom.ts';
import { Time } from '../Time.dom.tsx';
import { tw } from '@signalapp/axo/tw';

const FULL_DATE_OPTIONS: Intl.DateTimeFormatOptions = {
  weekday: 'long',
  year: 'numeric',
  month: 'long',
  day: 'numeric',
};

export function TimelineDateHeader({
  i18n,
  timestamp,
  isSignalConversation,
  noPaddingTop,
}: Readonly<{
  i18n: LocalizerType;
  timestamp: number;
  isSignalConversation?: boolean;
  noPaddingTop?: boolean;
}>): ReactElement {
  if (!isSignalConversation) {
    // A centered date between two rules, like in Discord, with the same
    // space above as below. Like the rows, it's selectable, and a copy that
    // takes in some of the date has the full date, even for "Today".
    return (
      <div
        className={tw(
          'flex items-center gap-3 px-4 select-text',
          noPaddingTop ? 'pb-1' : 'py-1'
        )}
        data-irc-day={formatTimestamp(timestamp, FULL_DATE_OPTIONS)}
      >
        <div className={tw('grow border-t border-secondary')} />
        <div className={tw('type-body-small font-medium text-secondary')}>
          <TimelineDate i18n={i18n} timestamp={timestamp} />
        </div>
        <div className={tw('grow border-t border-secondary')} />
      </div>
    );
  }

  return (
    <div className={tw('flex justify-center p-5', noPaddingTop && 'pt-0')}>
      <div
        className={tw(
          'type-body-medium text-secondary',
          isSignalConversation
            ? tw(
                'rounded-3xl border border-secondary bg-(--axo-color-legacy-signal-conversation-bg) px-2.5 py-1',
                'type-body-small font-medium dark:text-secondary-oncolor'
              )
            : null
        )}
      >
        <TimelineDate i18n={i18n} timestamp={timestamp} />
      </div>
    </div>
  );
}

export function TimelineDate({
  i18n,
  timestamp,
}: Readonly<{
  i18n: LocalizerType;
  timestamp: number;
}>): JSX.Element {
  const [text, setText] = useState(formatDate(i18n, timestamp));
  useEffect(() => {
    const update = () => setText(formatDate(i18n, timestamp));
    update();
    const interval = setInterval(update, durations.MINUTE);
    return () => {
      clearInterval(interval);
    };
  }, [i18n, timestamp]);

  return (
    <Time dateOnly timestamp={timestamp}>
      {text}
    </Time>
  );
}
