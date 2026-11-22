<!-- Copyright 2014 Signal Messenger, LLC -->
<!-- SPDX-License-Identifier: AGPL-3.0-only -->

A personal fork of [Signal-Desktop](https://github.com/signalapp/Signal-Desktop).

UI changes:

- The window title includes the open chat's name.
- Messages are laid out like an IRC client instead of as bubbles: `time sender | text`.
    - Selecting and copying rows gives plain text like `17:42:09 <Ada> see you there`.
    - Delivered/read checkmarks show only on the newest message that has one, or on a focused row.
- No badge next to Note to Self in the chat list.
- Prefers Inter Display, and PragmataPro Mono for monospace, if installed.
- No hover toolbar; right-click a message for actions and emoji reactions.
- Editing a message keeps its link preview, or its lack of one, instead of fetching a new one.
- No call buttons in the chat header (Join still appears for an ongoing call)
- Time format setting: system, 12-hour or 24-hour.
- No keyboard shortcuts that start calls.

Behavioral changes:

- "High" image quality aims for 4096px and 8 MiB, and PNGs stay PNG when possible.
    - Optionally, for reduced size: support for sending screenshots as 256-color via pngquant (installed separately).
- Scrolling loads 120 messages instead of 30, starts fetching early, and keeps up to 10,000 rows loaded.
- Attachments auto-download even above the server's size limit (200 MiB). A sweep at startup and once a day picks up missed ones, and asks your phone to re-upload any the server no longer has.
- No notifications for reactions sent to you.
- No update checks.
- No build expiry.

Bug fixes:

- The uninstaller no longer deletes all profile data.
- Disabled buggy orphaned-attachment cleanup at startup, due to [bug #3917](https://github.com/signalapp/Signal-Desktop/issues/3917).
- The audio thread no longer keeps waking up while nothing is playing or recording.

Scary changes:

- The database key is stored in plaintext in `config.json` rather than encrypted with the OS keystore, so a profile survives a move to another OS install.
