# 019 manual verification

Things the browser suite cannot prove: other engines, real screen readers, and how the motion
feels. Done by hand on real devices, with the dev server reached over the local network or a
deployed build.

## Safari on macOS and iOS, Firefox on desktop

1. Open and collapse the full player: it rises and goes down as in Chromium.
2. Open and close a sheet and the drawer. The entrance runs. The exit is either the same as in
   Chromium or none at all (where the browser cannot keep a closed dialog in the top layer); it is
   never drawn under the page, and the page is usable at once.
3. Follow links: the content cross-fades where the browser supports view transitions, and changes
   at once where it does not. No error in the console either way.

## VoiceOver on iOS and TalkBack on Android

1. Expand the full player: the heading is read at once, before the motion ends.
2. Collapse it by «Згорнути»: focus lands on the bar's control, and nothing from the player's view
   is read by swiping right afterwards, even during its exit.
3. Open and close a sheet by double tap: the sheet's heading is read on open; after closing, the
   next swipe reads the control after the opener, never something inside the closed sheet.
4. Press an entry in the history: the chapter's row is read as soon as the page arrives, while it is
   still gliding.

## Feel

1. With motion on, nothing feels slow: open and close the player and two sheets ten times in a row
   without waiting for any motion to end; every press acts.
2. The skip confirmation can be read at arm's length on a phone.
3. The arrival's light is noticed without being looked for, and has gone by the time the row's
   chapter starts to be read.
