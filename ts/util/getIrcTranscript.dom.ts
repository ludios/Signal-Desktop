// Copyright 2026 Signal Messenger, LLC
// SPDX-License-Identifier: AGPL-3.0-only

const MESSAGE = '.module-message--irc';
const TIME = ':scope > .module-message__irc-time';
const AUTHOR = ':scope > .module-message__irc-author';
const CONTENT = ':scope > .module-message__container-outer';

/**
 * What a copy of rows of the IRC-style timeline puts on the clipboard: a line
 * per row, like TheLounge's
 *
 *     19:48:12 <Alice> Anyone up for the gym tomorrow?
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
    const lines = rows.map(row => {
      const [time, author, content] = [TIME, AUTHOR, CONTENT].map(column =>
        getSelectedText(selection, range, row.querySelector(column))
      );
      return [time, author && `<${author}>`, content].filter(Boolean);
    });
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

  const row = ancestor.closest(MESSAGE);
  if (row != null) {
    return [row];
  }
  return Array.from(ancestor.querySelectorAll(MESSAGE)).filter(element =>
    range.intersectsNode(element)
  );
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
