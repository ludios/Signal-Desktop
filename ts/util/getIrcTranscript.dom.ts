// Copyright 2026 Signal Messenger, LLC
// SPDX-License-Identifier: AGPL-3.0-only

import { bidiStrip } from './unicodeBidi.std.ts';

const MESSAGE = '.module-message--irc';
const EVENT = '.module-irc-notification';
const DAY = '[data-irc-day]';
const ROW = `${MESSAGE}, ${EVENT}, ${DAY}`;
const TIME = ':scope > .module-message__irc-time';
const AUTHOR = ':scope > .module-message__irc-author';
const CONTENT =
  ':scope > :is(.module-message__container-outer, .module-irc-notification__contents)';
const TEXT = '.module-message__text';
const ATTACHMENTS = '.module-message__irc-copy-only';

/**
 * What a copy of rows of the IRC-style timeline puts on the clipboard: a line
 * per row, like TheLounge's, with a message's own line breaks kept
 *
 *     --- Friday, November 20, 2026
 *     19:48:12 <Alice> Anyone up for the gym tomorrow?
 *     19:53:12 *** Alice set the disappearing message time to 8 hours.
 *
 * Of each column, it has the text that the selection shows, so a name selected
 * alone has no brackets. Undefined outside the rows, and within a message's
 * text, which copies as usual to keep its formatting for the composer.
 */
export function getIrcTranscript(selection: Selection): string | undefined {
  if (selection.rangeCount !== 1 || selection.isCollapsed) {
    return undefined;
  }
  const range = selection.getRangeAt(0);
  const text = closest(range.startContainer, TEXT);
  if (text != null && text === closest(range.endContainer, TEXT)) {
    return undefined;
  }
  const rows = getRowsInRange(range);
  if (rows.length === 0) {
    return undefined;
  }

  const { anchorNode, anchorOffset, focusNode, focusOffset } = selection;
  try {
    return rows
      .map(row => getLine(selection, range, row))
      .filter(parts => parts.length > 0)
      .map(parts => parts.join(' '))
      .join('\n');
  } finally {
    if (anchorNode != null && focusNode != null) {
      selection.setBaseAndExtent(
        anchorNode,
        anchorOffset,
        focusNode,
        focusOffset
      );
    }
  }
}

function closest(node: Node, selector: string): Element | null {
  const element = node instanceof Element ? node : node.parentElement;
  return element?.closest(selector) ?? null;
}

function getRowsInRange(range: Range): Array<Element> {
  const { commonAncestorContainer: ancestor } = range;
  const row = closest(ancestor, ROW);
  if (row != null) {
    return [row];
  }
  if (!(ancestor instanceof Element || ancestor instanceof Document)) {
    return [];
  }
  return Array.from(ancestor.querySelectorAll(ROW)).filter(element =>
    range.intersectsNode(element)
  );
}

function getLine(
  selection: Selection,
  range: Range,
  row: Element
): Array<string> {
  // A day's header has the full date, for which it shows "Today" and so on,
  // when what it shows is selected: not for a drag that overshoots into it
  const day = row.getAttribute('data-irc-day');
  if (day != null) {
    return day && getSelectedText(selection, range, row) ? [`--- ${day}`] : [];
  }

  const getText = (column: string) =>
    getSelectedText(selection, range, row.querySelector(column));
  const time = getText(TIME);
  const content = getText(CONTENT);
  if (row.matches(MESSAGE)) {
    // Without the invisible isolates around it, as in `<\u2068Alice\u2069>`
    const author = bidiStrip(getText(AUTHOR));
    // Attachments, which aren't text, are whole labels like `[Photo]` with
    // the message's sender or content: a drag that ends on an image ends at
    // the end of the sender, the nearest text before it
    const attachments = [AUTHOR, CONTENT].some(column => {
      const element = row.querySelector(column);
      return element != null && range.intersectsNode(element);
    })
      ? Array.from(
          row.querySelectorAll(ATTACHMENTS),
          label => label.textContent
        )
      : [];
    const rest = [content, ...attachments].filter(Boolean);
    // A name alone is copied as it is rather than as a sender
    const sender = author && (time || rest.length > 0) ? `<${author}>` : author;
    return [time, sender, ...rest].filter(Boolean);
  }

  // Events have stars in the sender column, like TheLounge's status lines.
  // Without text (the button of collapsed events), there's no line.
  const authorColumn = row.querySelector(AUTHOR);
  const stars =
    authorColumn != null && range.intersectsNode(authorColumn) ? '***' : '';
  return content ? [time, stars, content].filter(Boolean) : [];
}

// The selection's text, without what can't be selected and with breaks
// between lines, comes from the browser, so it selects one column at a time
function getSelectedText(
  selection: Selection,
  range: Range,
  column: Element | null
): string {
  if (column == null || !range.intersectsNode(column)) {
    return '';
  }

  const part = document.createRange();
  part.selectNodeContents(column);
  if (range.compareBoundaryPoints(Range.START_TO_START, part) > 0) {
    part.setStart(range.startContainer, range.startOffset);
  }
  if (range.compareBoundaryPoints(Range.END_TO_END, part) < 0) {
    part.setEnd(range.endContainer, range.endOffset);
  }
  selection.removeAllRanges();
  selection.addRange(part);
  return selection.toString().trim();
}
