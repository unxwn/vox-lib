# 016 manual verification

Things the browser suite cannot prove. Done by hand on real devices, with the dev server reached
over the local network or a deployed build. The book is «Стратегія і тактика лідерства».

## VoiceOver on macOS with Safari

Sign in, start «Частина 1, розділ 2» from the book page, listen for ten seconds, pause, and open
the history tab of the full player.

1. The newest entry reads as a link: «Слухали: Частина 1, розділ 2, 0:00 до 0:10». The centred dot
   between the title and the time is not read, and the arrow is read as «до».
2. «Слухати звідси» follows it, as a button named «Слухати звідси: Частина 1, розділ 2, 0:10».
3. Open the rotor's links list. The entries are listed by their sentences, each different.
4. Press the entry's link. The player folds, the book page opens, and the row «Частина 1, розділ 2»
   is read whole, as a list item, with «Зараз грає». The next swipe or Tab reaches «Слухати розділ
   Частина 1, розділ 2».
5. Open the full player. The counter under the slider («3 з 8») is not read: the slider's value
   text is.
6. From «Розділи» press «Вступ». The way back in the bar is read as «Повернутися до 0:10, Частина 1,
   розділ 2», and the polite announcement is «Розділ: Вступ. Можна повернутися до 0:10, Частина 1,
   розділ 2.», read once.

## VoiceOver on iOS and TalkBack on Android

1. Swipe through the history tab. Each entry is one link and one button, and the link reads its
   whole sentence, with a pause where the comma is and without the dot.
2. Double tap a link: the full player folds and the page is at the chapter's row, which is read
   next.
3. The chapter lists, in the book page and in the player, read each title once with no number in
   front of it. The list still says how many items it has.
4. A book with one chapter, if one is at hand: its history reads «Слухали: 0:00 до 0:10», with no
   chapter, and its continue button reads «Продовжити: ...» with the time only.

## Screenshots

2026-12-10. The book page (the stopped row, the playing row, and arrived at `#chapter-3` with the
row idle and with it playing), the full player with «Розділи», with the way back offered, and with
«Історія» (plain, hovered, keyboard focused), and the same for a one-chapter book (no counter, no
chapter in its history), at 1440, 1024 and 390 pixels, all looked at by eye. Two things were
wrong and are fixed: the hidden comma between a title and a time took 1ch back from the visible
spacing, which left «Вступ ·0:07» with no space after the dot (now 0.52em, the comma and space's
own width), and a line could start with the dot («· 0:00»), so the dot now holds to the piece
before it. Nothing else wrong. Not part of 016: the header's avatar wraps to a second line at 1024
pixels, as 015 noted.
