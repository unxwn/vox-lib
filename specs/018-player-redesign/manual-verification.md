# 018 manual verification

Things the browser suite cannot prove. Done by hand on real devices, with the dev server reached
over the local network or a deployed build.

## VoiceOver on macOS with Safari

Sign in, start a book from its page. The full player opens.

1. Focus is on the chapter's title, the heading of the view, which is read first. The bar is not
   reachable: moving through the page finds only the view, the page behind it is inert.
2. Move to «Згорнути програвач», the first control. It is read by that name and folds the view; focus
   returns to the control that opened it, or to the bar's toggle.
3. Open the view again and set the speed to 1,5× and start a timer. Each dock item is followed by its
   badge, read by name: «Скинути швидкість до 1×» and «Вимкнути таймер сну». Press one: «Швидкість:
   1×.» or «Таймер сну вимкнено.» is read once, no sheet opens, and focus is on the item, which reads
   its new name.
4. Open «Таймер» with Return. The first chip is read, with its ring drawn. Close it, and open it
   again with a click of the trackpad: focus is on the title «Таймер сну», with no ring, and one
   press of Tab reaches the first control.
5. In «Свій час» the field reads its legend and its value in words («25 хвилин»), once. Type 0: «Від
   1 хвилини до 8 годин.» is read as its description, and not before.
6. Press «Закрити книжку». «Книжку закрито. Місце збережено: ...» is read once. «Продовжити слухати»
   and «Сховати повідомлення» are reachable by Tab from the page's heading. «Продовжити слухати»
   starts the book from the saved place and focus is on the bar's pause button.

## VoiceOver on iOS and TalkBack on Android

1. Start a book. The view opens and the reader starts at the chapter's title. Swiping forward never
   lands on the bar or on the page behind the view.
2. Swipe to the row of actions. Two rows of three, every word whole. After «Швидкість» and «Таймер»
   the badge reads as a button with its name once the item is not at its default.
3. Double tap «Таймер». The sheet opens and the reader starts at its title, **with no ring drawn on
   a chip or a field**. This is the case the owner reported on iOS Safari: before 018 a touch left a
   chip outlined. A swipe forward reaches the first control.
4. Open «Свій час» and the field: it reads its value in words once. Type 0 and the reason is read.
5. Close the book. The closing toast's sentence is read once (the toast region, not the provider's).
   Swipe from the heading to «Продовжити слухати» and «Сховати повідомлення»; both are buttons and the
   toast stays until dismissed.
   6a. **Swipe down (round 2).** In the open view, drag down from the cover, the title or «Згорнути»: the
   view follows the finger and, let go past a quarter of the screen or flicked down, folds into the bar;
   a short slow drag springs back. A drag that starts in the chapter list scrolls the list, and one on
   the slider moves the slider. With a screen reader on, the buttons are still the way: nothing is
   announced for the gesture. With «Reduce Motion» on (iOS) or «Remove animations» (Android) the view
   does not follow the finger and a long swipe folds it at once.
6. With a hardware keyboard paired, press a key, then tap a dock item, a reset badge and «Розгорнути
   програвач» with a finger. No ring may be drawn on the title, the item or the heading afterwards.
   This confirms Safari's support of `focus({ focusVisible: false })`, which 018 relies on; Chromium
   and Firefox honour it and Safari is not confirmed.

## Contrast settings

1. On macOS turn on Increase contrast, or on Windows use a high contrast theme: the view shows no
   backdrop and every control is drawn in system colours, the badges with a visible border.
2. Turn it off: the cover's colour is behind the view again.

## Screenshots

2026-12-11. Signed in, the viewport only, at 1440 by 900, 1280 by 800, 1024 by 768 and 390 by 844
(touch): the open view with «Розділи», «Нотатки» and «Історія»; 1,5× with a 15 minute timer running
(both badges); the timer sheet opened by Enter and by a click, with «Свій час» at 25 and at 0; the
closing message on the book page. All looked at by eye. Nothing wrong. One thing seen: a script that
presses Enter and then clicks left the title ringed, because the browser still counted the last input
as the keyboard. T047 fixed it: every focus that follows a pointer press (the sheet's title, the
view's heading, the item after a reset badge, the opener after a sheet closed by a pointer) is asked
for with `focus({ focusVisible: false })`, after a blur, and the browser suite checks the Enter then
click path for each sheet, the bar's toggle and the badge. Looked at again after T044 to T050 at
1280 by 800, 1440 by 900 and 1920 by 1080 (no dark strip at the right edge, nothing shifted) and the
closing message at 1440 (one line, with its check mark).

2026-12-11, round 2 (T052 to T063). Signed in, at 1024 by 768, 1440 by 900, 1920 by 1080 and 2560 by
1440 (the cluster, with the cover at the boards' sizes: 150, 220 and 340 wide), 1280 by 800, and 390 by
844 (touch): the open view, the dock with a speed badge, the skip step sheet, the saved-book toasts over
the view and over the page, the closing toast, and the header at 1440, 1024 and 390. Looked at by eye
against the boards.
