// Copyright 2021 Signal Messenger, LLC
// SPDX-License-Identifier: AGPL-3.0-only

import type { JSX } from 'react';

import type { Props as MessageBodyPropsType } from './MessageBody.dom.tsx';
import { MessageBody } from './MessageBody.dom.tsx';
import { shouldLinkifyMessage } from '../../types/LinkPreview.std.ts';

export type Props = Pick<
  MessageBodyPropsType,
  | 'bodyRanges'
  | 'direction'
  | 'disableLinks'
  | 'i18n'
  | 'isSpoilerExpanded'
  | 'onExpandSpoiler'
  | 'kickOffBodyDownload'
  | 'renderLocation'
  | 'showConversation'
  | 'text'
  | 'textAttachment'
> & {
  id: string;
  displayLimit?: number;
  messageExpanded: (id: string, displayLimit: number) => unknown;
};

export function MessageBodyReadMore({
  bodyRanges,
  direction,
  disableLinks,
  i18n,
  isSpoilerExpanded,
  kickOffBodyDownload,
  onExpandSpoiler,
  renderLocation,
  showConversation,
  text,
  textAttachment,
}: Props): JSX.Element {
  const shouldDisableLinks = disableLinks || !shouldLinkifyMessage(text);

  const disableJumbomoji = bodyRanges?.length ? true : undefined;

  return (
    <MessageBody
      bodyRanges={bodyRanges}
      direction={direction}
      disableJumbomoji={disableJumbomoji}
      disableLinks={shouldDisableLinks}
      i18n={i18n}
      isSpoilerExpanded={isSpoilerExpanded}
      kickOffBodyDownload={kickOffBodyDownload}
      onExpandSpoiler={onExpandSpoiler}
      renderLocation={renderLocation}
      showConversation={showConversation}
      text={text}
      textAttachment={textAttachment}
      originalText={text}
    />
  );
}
