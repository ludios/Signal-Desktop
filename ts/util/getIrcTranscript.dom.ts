// Copyright 2026 Signal Messenger, LLC
// SPDX-License-Identifier: AGPL-3.0-only

const MESSAGE = '.module-message--irc';
const EVENT = '.module-irc-notification';
const DAY = '[data-irc-day]';
const ROW = `${MESSAGE}, ${EVENT}, ${DAY}`;
const TIME = ':scope > .module-message__irc-time';
const AUTHOR = ':scope > .module-message__irc-author';
const CONTENT =
  ':scope > :is(.module-message__container-outer, .module-irc-notification__contents)';

/**
 * What a copy of rows of the IRC-style timeline puts on the clipboard: a line
 * per row, like TheLounge's
 *
 *     --- Friday, November 20, 2026
 *     19:48:12 <Alice> Anyone up for the gym tomorrow?
 *     19:53:12 *** Alice set the disappearing message time to 8 hours.
 *
 * Of each column, it has the text that the selection shows. Undefined when
 * that text is all in one column, which copies as usual, so that a message's
 * text keeps its formatting and a name doesn't get brackets.
 */
export function getIrcTranscript(selection: Selection): string | undefined {
  if (selection.rangeCount !== 1 || selection.isCollapsed) {
    return undefined;
  }
  const range = selection.getRangeAt(0);
  const rows = getRowsInRange(range);
  if (rows.length === 0) {
    return undefined;
  }

  const { anchorNode, anchorOffset, focusNode, focusOffset } = selection;
  try {
    const lines = rows.map(row => getLine(selection, range, row));
    if (lines.flat().length <= 1) {
      return undefined;
    }
    return lines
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

function getRowsInRange(range: Range): Array<Element> {
  const { commonAncestorContainer } = range;
  const ancestor =
    commonAncestorContainer instanceof Element
      ? commonAncestorContainer
      : commonAncestorContainer.parentElement;
  if (ancestor == null) {
    return [];
  }

  const row = ancestor.closest(ROW);
  if (row != null) {
    return [row];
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
  // A day's header has the full date, for which it shows "Today" and so on
  const day = row.getAttribute('data-irc-day');
  if (day != null) {
    return [`--- ${day}`];
  }

  const getText = (column: string) =>
    getSelectedText(selection, range, row.querySelector(column));
  const time = getText(TIME);
  const author = getText(AUTHOR);
  const content = getText(CONTENT);
  if (row.matches(MESSAGE)) {
    return [time, author && `<${author}>`, content].filter(Boolean);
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
