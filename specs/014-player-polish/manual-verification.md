# 014 manual verification

Things the browser suite cannot prove. Done by hand on a real phone, with the dev server reached
over the local network or a deployed build.

## Screen readers: VoiceOver on iOS and TalkBack on Android

Start a book from its page first, so the full player is open.

### Sleep timer sheet

1. Open the timer from the player's toolbar. The sheet is announced as «Таймер сну» and focus
   lands on its first control.
2. Swipe through the presets. Each reads as its length («10 хв», «1 год») and the one in force is
   announced as selected. «До кінця розділу» reads as one choice.
3. Reach «Свій час». The field is announced as an adjustable value. Swipe up and down (VoiceOver)
   or use the volume-style adjust gesture (TalkBack): the value moves by five minutes and the new
   value is read as words («1 година 35 хвилин»), not as a bare number.
4. Type 481. The field is announced as invalid and the note «Від 1 хвилини до 8 годин.» is read
   with it.
5. Start a custom time, reopen the sheet, and press «+5 хв». The change is announced («Зупиниться
   через ...») without moving focus off the button. At the eight-hour limit the buttons stay
   focusable and the note «Не більше 8 годин.» is read with them.
6. With «До кінця розділу» running, press «До кінця наступного розділу». The new wording is
   announced.

### Full player from «Слухати»

1. On a book page, activate «Слухати». The full player opens and focus is on the chapter heading,
   which is read first. The page behind it is not reachable by swiping.
2. Close the player with its toggle. Focus returns to «Слухати» (or «Пауза» if it is playing) and
   it is read by name.
3. Repeat from a chapter row, and with the session signed out: signed out, the sign-in disclosure
   opens and the player does not.
4. Press «Продовжити слухати» on the front page. The bar plays and the full player does not open.
