# 015 manual verification

Things the browser suite cannot prove. Done by hand on real devices, with the dev server reached
over the local network or a deployed build.

## VoiceOver on macOS with Safari

Sign in, start a book from its page, and fold the full player so the bar shows.

1. Move to the bar from 960 pixels wide. The volume is a group read as «Гучність», holding a button
   and a slider. The button reads «Вимкнути звук», and the slider reads «Рівень гучності» with its
   value as words, «100 відсотків».
2. Adjust the slider with the arrow keys. Each step reads as words («95 відсотків», «90 відсотків»),
   never as a bare number, and the percent drawn above the thumb is not read a second time.
3. Press the button. The name changes to «Увімкнути звук» and the slider reads «0 відсотків». Press
   again: «Вимкнути звук», and the level is back.
4. Open the full player. The volume is a row of its own under the transport buttons, still read as
   the group «Гучність», and it is not also read in the bar.
5. Press «Закрити книжку», the last item of the row of actions. «Книжку закрито. Місце збережено:
   ...» is read once, and focus is on the page's main heading, which is read next.

## VoiceOver on iOS and TalkBack on Android

1. Open the full player. There is no volume control anywhere in it: the hardware buttons are the
   volume.
2. Swipe to the row of actions. It is two rows of three, and every word is whole. «Закрити книжку»
   is the last item and reads as a button with no state.
3. Press it. The announcement «Книжку закрито. Місце збережено: ...» is made once, the player is
   gone, and focus is on the page's heading.
4. Open the book's page. The first button reads «Продовжити: ...» with the closed chapter and time.
   Press it: playback resumes from there.
5. With the session ended while the player is open, close it. The announcement is only «Книжку
   закрито.».

## A real iPad with a trackpad

An iPad with a trackpad matches the hover and fine pointer query, and its Safari accepts a volume
write and reads back 1.

1. Start a book. There is no volume control in the bar and none in the full player.
2. Rotate and resize in Split View: still none.

## Screenshots

2026-12-10. Every page of `PAGES_IN_SCOPE` at 1440, 1024 and 390 pixels with the bar on screen,
the bar with the volume slider focused (1440 and 1024), the expanded view with the volume row and
the dock (all three widths), the dock with «Збережено», the closing message, and the page after
closing, all looked at by eye. One thing was wrong and is fixed: at 1024 pixels, where the view is
two columns, the panel is narrower than the six dock items need and «Збережено» was cut to an
ellipsis. The dock is now rows of three from 60em to 70em as well as below 40em, and the layout
spec measures 1024. Nothing else wrong. Not part of 015, and seen in the 1024 screenshots: the
header's avatar wraps to a second line between about 1000 and 1100 pixels.
