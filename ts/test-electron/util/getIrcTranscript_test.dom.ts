// Copyright 2026 Signal Messenger, LLC
// SPDX-License-Identifier: AGPL-3.0-only

import { assert } from 'chai';

import { getIrcTranscript } from '../../util/getIrcTranscript.dom.ts';

// What getIrcTranscript relies on from the app's styles: rows and day headers
// are selectable, the sender's name for screen readers, quotes and buttons in
// events aren't, and text keeps its line breaks
const STYLES = `
  .test-timeline { user-select: none; }
  [data-irc-day] { user-select: text; }
  .module-message--irc, .module-irc-notification {
    display: flex;
    user-select: text;
  }
  .module-message__text { white-space: pre-wrap; }
  .module-message__author,
  .test-quote,
  .module-irc-notification button:not(.module-contact-name) {
    user-select: none;
  }
`;

function element(
  tagName: string,
  className: string,
  ...children: Array<Node | string>
): HTMLElement {
  const result = document.createElement(tagName);
  result.className = className;
  result.append(...children);
  return result;
}

function message(
  time: string,
  author: string,
  ...content: Array<Node | string>
): HTMLElement {
  return element(
    'div',
    'module-message module-message--irc',
    element('span', 'module-message__irc-time', element('time', '', time)),
    element(
      'div',
      'module-message__irc-author',
      element('button', '', element('span', '', author))
    ),
    element(
      'div',
      'module-message__container-outer',
      element(
        'div',
        'module-message__container',
        element('div', 'module-message__author', author),
        element('div', '', ...content)
      )
    )
  );
}

function text(value: string): HTMLElement {
  return element('div', 'module-message__text', value);
}

function day(date: string, shown: string): HTMLElement {
  const result = element('div', '', element('div', '', shown));
  result.dataset.ircDay = date;
  return result;
}

function event(time: string, ...content: Array<Node | string>): HTMLElement {
  return element(
    'div',
    'module-irc-notification',
    element('span', 'module-message__irc-time', element('time', '', time)),
    element('div', 'module-message__irc-author'),
    element('div', 'module-irc-notification__contents', ...content)
  );
}

describe('getIrcTranscript', () => {
  let style: HTMLStyleElement;
  let timeline: HTMLElement;

  beforeEach(() => {
    style = element('style', '', STYLES) as HTMLStyleElement;
    timeline = element(
      'div',
      'test-timeline',
      day('Friday, November 20, 2026', 'Today'),
      element('div', 'test-unread', '3 unread messages'),
      // Names have isolates around them, which tests otherwise turn off
      message(
        '19:48:12',
        '\u2068Alice\u2069',
        text('Anyone up for the gym tomorrow?')
      ),
      message(
        '19:48:52',
        'Sam',
        element('div', 'test-quote', 'Alice: Anyone up for the gym tomorrow?'),
        text('Yes, after work')
      ),
      event(
        '19:49:00',
        // Names that open the contact are buttons
        element(
          'div',
          'test-event-text',
          element('button', 'module-contact-name', 'Alice'),
          ' updated the group.'
        ),
        element('div', '', "Group name is now 'Climbing'."),
        element('button', '', 'Undo')
      ),
      // Like the button of collapsed events
      event('', element('button', '', '3 events')),
      message('19:49:15', 'Chen', text('Me too\nbut later'))
    );
    document.head.append(style);
    document.body.append(timeline);
  });

  afterEach(() => {
    window.getSelection()?.removeAllRanges();
    timeline.remove();
    style.remove();
  });

  function select(
    anchorNode: Node,
    anchorOffset: number,
    focusNode: Node,
    focusOffset: number
  ): Selection {
    const selection = window.getSelection();
    if (selection == null) {
      throw new Error('No selection');
    }
    selection.setBaseAndExtent(
      anchorNode,
      anchorOffset,
      focusNode,
      focusOffset
    );
    return selection;
  }

  function textNode(index: number): Text {
    const node = timeline.querySelectorAll('.module-message__text')[index]
      ?.firstChild;
    if (!(node instanceof Text)) {
      throw new Error(`No text ${index}`);
    }
    return node;
  }

  it('copies rows as lines like an IRC client', () => {
    const selection = select(timeline, 0, timeline, timeline.childNodes.length);

    assert.strictEqual(
      getIrcTranscript(selection),
      [
        '--- Friday, November 20, 2026',
        '19:48:12 <Alice> Anyone up for the gym tomorrow?',
        '19:48:52 <Sam> Yes, after work',
        '19:49:00 *** Alice updated the group.',
        "Group name is now 'Climbing'.",
        '19:49:15 <Chen> Me too',
        'but later',
      ].join('\n')
    );
  });

  it('starts and ends where the selection does', () => {
    const selection = select(textNode(0), 7, textNode(2), 2);

    assert.strictEqual(
      getIrcTranscript(selection),
      [
        'up for the gym tomorrow?',
        '19:48:52 <Sam> Yes, after work',
        '19:49:00 *** Alice updated the group.',
        "Group name is now 'Climbing'.",
        '19:49:15 <Chen> Me',
      ].join('\n')
    );
  });

  it('puts stars before an event only with its sender column', () => {
    const eventText = timeline.querySelector('.test-event-text')?.lastChild;
    assert.instanceOf(eventText, Text);
    const selection = select(eventText, 1, textNode(2), 2);

    assert.strictEqual(
      getIrcTranscript(selection),
      [
        'updated the group.',
        "Group name is now 'Climbing'.",
        '19:49:15 <Chen> Me',
      ].join('\n')
    );
  });

  it('leaves the selection as it was, backward too', () => {
    const selection = select(textNode(2), 2, textNode(0), 7);

    getIrcTranscript(selection);

    assert.strictEqual(selection.anchorNode, textNode(2));
    assert.strictEqual(selection.anchorOffset, 2);
    assert.strictEqual(selection.focusNode, textNode(0));
    assert.strictEqual(selection.focusOffset, 7);
  });

  it("copies a selection within a message's text as usual", () => {
    assert.isUndefined(
      getIrcTranscript(select(textNode(1), 0, textNode(1), 3))
    );
  });

  it('copies a name alone without brackets', () => {
    const name = timeline.querySelector('.module-message__irc-author span');
    assert.isNotNull(name);
    assert.strictEqual(getIrcTranscript(select(name, 0, name, 1)), 'Alice');
  });

  it("copies only the text of a triple-click's selection", () => {
    // It ends at the start of the next row
    const nextTime = timeline.querySelectorAll('.module-message__irc-time')[1];
    assert.isDefined(nextTime);
    const selection = select(textNode(0), 0, nextTime, 0);

    assert.strictEqual(
      getIrcTranscript(selection),
      'Anyone up for the gym tomorrow?'
    );
  });

  it("leaves out a day's header when none of its date is selected", () => {
    // After its date, as for a drag that overshoots into it
    const header = timeline.querySelector('[data-irc-day]');
    assert.isNotNull(header);
    const selection = select(header, header.childNodes.length, textNode(0), 6);

    assert.strictEqual(getIrcTranscript(selection), '19:48:12 <Alice> Anyone');
  });

  it('copies a selection outside the rows as usual', () => {
    const unread = timeline.querySelector('.test-unread');
    assert.isNotNull(unread);
    assert.isUndefined(getIrcTranscript(select(unread, 0, unread, 1)));
  });
});
