<!-- Copyright 2014 Signal Messenger, LLC -->
<!-- SPDX-License-Identifier: AGPL-3.0-only -->

# Signal Desktop

## What this fork changes

A personal fork. Compared to upstream:

- Messages are laid out like an IRC client instead of as bubbles: `time sender | text`, with seconds, and the sender named on every line. Edit history uses it too. The Signal chat and story replies keep bubbles.
- Selecting and copying rows gives plain text like `17:42:09 <Ada> see you there`, with labels like `[Photo]` for attachments.
- No hover toolbar. Right-click a message for its actions, with quick reactions above the menu.
- Reactions are small boxes so they don't pass for messages, and reactions to messages don't notify.
- Delivered/read checkmarks show only on the newest message that has one, or on a focused row.
- Quotes of your own messages show your name, not "You".
- Time format setting: system, 12-hour or 24-hour.
- Scrolling loads 120 messages at a time instead of 30, starts fetching three screens before the top, and keeps up to 10,000 rows loaded instead of a few screens.
- Attachments auto-download even above the server's size limit. A sweep at startup and once a day picks up missed ones, and asks your phone to re-upload any the server no longer has.
- "High" image quality aims for 4096px and 8 MiB. At either quality, resizing is smoother and PNGs stay PNG when they fit. Optionally, PNG screenshots go out as 256-color PNGs through pngquant (installed separately).
- Editing a message keeps its link preview, or its lack of one, instead of fetching a new one.
- No call buttons in the chat header (Join still appears for an ongoing call), and no keyboard shortcuts that start calls.
- The window title includes the open chat's name. No badge next to Note to Self in the chat list.
- Prefers Inter Display, and PragmataPro Mono for monospace, if installed.
- The audio thread no longer keeps waking up while nothing is playing or recording.
- No update checks and no build expiry. The Windows uninstaller keeps your data, and Windows builds are unsigned.
- The database key is stored in plaintext in `config.json` rather than encrypted with the OS keystore, so a profile survives a move to another OS install.
- No orphaned-attachment cleanup at startup; it deleted every attachment on a profile moved from Linux to Windows ([#3917](https://github.com/signalapp/Signal-Desktop/issues/3917)).

## Upstream

Signal Desktop links with Signal on [Android](https://github.com/signalapp/Signal-Android) or [iOS](https://github.com/signalapp/Signal-iOS) and lets you message from your Windows, macOS, and Linux computers.

[Install the production version](https://signal.org/download/) or help us out by [installing the beta version](https://support.signal.org/hc/articles/360007318471-Signal-Beta).

## Got a question?

You can find answers to a number of frequently asked questions on our [support site](https://support.signal.org/).
The [community forum](https://community.signalusers.org/) is another good place for questions.

## Found a Bug?

Please search for any [existing issues](https://github.com/signalapp/Signal-Desktop/issues) that describe your bug in order to avoid duplicate submissions.

## Have a feature request, question, comment?

Please use our community forum: https://community.signalusers.org/

## Contributing to the project

Please see [CONTRIBUTING.md](https://github.com/signalapp/Signal-Desktop/blob/main/CONTRIBUTING.md). There are lots of ways to contribute - many that don't involve code!

## Donate to Signal

You can donate to Signal from inside Signal apps (Desktop, Android, or iOS), or via the web here: [Signal Technology Foundation](https://signal.org/donate). Signal is an independent 501c3 nonprofit.

## Cryptography Notice

This distribution includes cryptographic software. The country in which you currently reside may have restrictions on the import, possession, use, and/or re-export to another country, of encryption software.
BEFORE using any encryption software, please check your country's laws, regulations and policies concerning the import, possession, or use, and re-export of encryption software, to see if this is permitted.
See <http://www.wassenaar.org/> for more information.

The U.S. Government Department of Commerce, Bureau of Industry and Security (BIS), has classified this software as Export Commodity Control Number (ECCN) 5D002.C.1, which includes information security software using or performing cryptographic functions with asymmetric algorithms.
The form and manner of this distribution makes it eligible for export under the License Exception ENC Technology Software Unrestricted (TSU) exception (see the BIS Export Administration Regulations, Section 740.13) for both object code and source code.

## License

Copyright 2013-2024 Signal Messenger, LLC

Licensed under the GNU AGPLv3: https://www.gnu.org/licenses/agpl-3.0.html
