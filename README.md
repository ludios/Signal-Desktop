<!-- Copyright 2014 Signal Messenger, LLC -->
<!-- SPDX-License-Identifier: AGPL-3.0-only -->

A personal fork of [Signal-Desktop](https://github.com/signalapp/Signal-Desktop).

UI changes:

- Message bubbles are replaced with IRC-like rendering: `HH:MM:SS  sender | message`.
    - Selecting and copying rows gives plain text like `17:42:09 <Ada> see you there`.
    - Delivered/read checkmarks show only on the newest message that has one, or on a focused row.

![IRC-like message layout](README.messages.png)

- The window title includes the open chat's name.

![window title showing "Signal - Ivan"](README.title.png)

- Removed badge on Note to Self. 

![no annoying badge](README.no-badge.png)

- Prefers Inter Display, and PragmataPro Mono for monospace, if installed.
- No hover toolbar; right-click a message for actions and emoji reactions.
- Removed URL-refetching jank when editing a message; it keeps the existing preview or no-preview.
- Chat header
    - No call buttons (Join still appears for an ongoing call)
    - Moved 'search' and '...' close to the name.

![Buttons near name](README.buttons-near-name.png)

- Time format setting: system, 12-hour, or 24-hour.

![Setting for time format](README.time-format.png)

- No keyboard shortcuts that start calls.

![New settings for sendind images](README.256color.png)

Behavioral changes:

- "High" image quality aims for 4096px and 8 MiB, and PNGs stay PNG when possible.
    - Optionally, for reduced size: support for sending screenshots as 256-color via pngquant (installed separately).
- Scrolling loads 120 messages at a time, starts fetching early, and keeps up to 10,000 loaded.
- More aggressive attachment auto-download:
    - Download attachments even above the server's size limit (200 MiB).
    - Added a sweep at startup and once a day to pick up missed ones.
    - Asks your phone to re-upload any the server no longer has.
- No notifications for reactions sent to you.
- No update checks.
- No build expiry.
- The uninstaller doesn't [wipe your profile data](https://github.com/signalapp/Signal-Desktop/issues/6923).
- Disabled buggy orphaned-attachment cleanup at startup, due to [bug #3917](https://github.com/signalapp/Signal-Desktop/issues/3917).
- The database key is stored in plaintext in `config.json` rather than encrypted with the OS keystore, so a profile survives a move to another OS install.

Other bug fixes:

- The audio thread no longer keeps waking up while nothing is playing or recording.
