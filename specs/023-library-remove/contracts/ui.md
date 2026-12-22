# UI contract: Removing a book from the library page

## 1. The control

On every card of «Збережені» and «Продовжити слухати» on `/library`, never on the home page.

| | «Збережені» | «Продовжити слухати» |
| - | ----------- | -------------------- |
| Visible | icon + «Прибрати» | icon + «Прибрати» |
| Name | «Прибрати «<title>» зі збережених» | «Прибрати «<title>» з „Продовжити слухати“» |
| Pending words | «Прибираємо…» | «Прибираємо…» |
| Where | last in the card, after the meta line and the badge | in `.continue`, after «Продовжити», same row where it fits |

- A `PendingButton` (`aria-disabled` while pending, never `disabled`), `type="button"`.
- Above the title link's stretched `::after` (`position: relative; z-index: 1`).
- Quiet secondary style (outline, the card's text colour), never the accent: «Продовжити» stays the
  card's main action. At least `--target-min` (44px) tall. Visible at every width, without hover.
- Forced colours: `ButtonText` border and text, `Highlight` focus ring. High contrast: border at the
  control contrast of 3:1.
- The card is not ringed when «Прибрати» has focus: the `:has(.book-card__title a:focus-visible)`
  rule applies to any card with a control of its own.
- Reading order inside a card: title, authors, meta, (progress, stopped at,) «Продовжити», «Прибрати».

## 2. After a press

| Outcome | Card | Focus | Message |
| ------- | ---- | ----- | ------- |
| Stored | goes | §3 rule | undo offer (§4) |
| No connection / server error | stays | stays on «Прибрати» | «Не вдалося прибрати книжку. Перевірте з’єднання та спробуйте ще раз.», error toast, no timer, × |
| Session ended | stays | stays | none of ours; `SiteMessage` says the session ended |
| Book no longer listed (404) | goes | §3 rule | undo offer, whose «Повернути» then fails (§4) |

A failed removal is not a removal: an undo offer already showing for another book stays, with its
timer, and the error toast stands beside it.

## 3. Focus after a card goes

1. The «Прибрати» of the card now at the same index.
2. Else (it was last) the «Прибрати» of the card before it.
3. Else (section empty) the section's `h2`, made focusable with `tabIndex={-1}`, and the section shows
   its usual empty state (`Nothing` in `routes/library.tsx`).

Set in a layout effect after the list renders; never waits for any animation.

## 4. The undo offer

One toast at a time, id `library-removal-<n>`, through the site's `Toaster` (`Notifications.tsx`),
as `toast.custom`, `duration: Infinity`, classes `toast toast--undo`.

```text
┌──────────────────────────────────────────────────────────────┐
│ ✓  «Кобзар» прибрано зі збережених.      [ Повернути ]  (✕)  │
└──────────────────────────────────────────────────────────────┘
                                                          ring ─┘ fills over 8 s
```

| Part | Content |
| ---- | ------- |
| Text, saved | «<title>» прибрано зі збережених. |
| Text, started | «<title>» прибрано з „Продовжити слухати“. |
| Action | «Повернути», `toast__button` |
| Close | name «Сховати повідомлення», the × icon inside an SVG ring (`aria-hidden`) |

- Timer 8 s (`--duration-undo`); pauses while a pointer is over the message, focus is inside it, or
  the tab is hidden; resumes from where it stopped.
- Goes on: timer end, ×, Escape inside it, a new removal (replaced), sign-out or another account.
  Not on navigation.
- Announced once by the toast region (polite). Nothing announces the time.
- Every path out that focuses something calls `leaveToast()` first.

### «Повернути»

| Outcome | What happens |
| ------- | ------------ |
| Restored, on `/library` | card back at its index, focus on its «Прибрати», toast replaced by «<title> повернуто.» (ordinary 4 s toast, no action) |
| Restored, elsewhere | toast replaced by «<title> повернуто.», focus stays where it was before the toast (Sonner's own return) |
| Failed | error toast «Не вдалося повернути книжку. Збережіть її знову на сторінці книжки.» (saved) or «... Увімкніть її знову на сторінці книжки.» (started), no timer, × |
| Session ended | toast goes; `SiteMessage` speaks |

While restoring, «Повернути» is a `PendingButton` («Повертаємо…») and the timer is paused.

## 5. Motion

- The message enters and leaves with the existing toast motion.
- The ring animates `stroke-dashoffset` linearly over `--duration-undo`, paused by
  `[data-paused='true']`.
- Under `(prefers-reduced-motion: reduce), (forced-colors: active), (prefers-contrast: more)` (the
  existing block in `toast.css`): `animation: none`, ring drawn full and static. The timer still runs.
- Cards: no animation; the grid closes the gap at once.

## 6. Widths

- 1440 and 1024: «Прибрати» shares the row with «Продовжити» on a continue card; on a saved card it is
  its own row at the card's foot, left-aligned.
- 390: both cards stack the buttons full width if the row does not fit (wrap, not overflow). The toast
  uses the existing `mobileOffset`; the text wraps, the buttons stay on one row.
- The page never scrolls sideways; the toast never covers the player's bar (existing `toast.css`
  lift).
