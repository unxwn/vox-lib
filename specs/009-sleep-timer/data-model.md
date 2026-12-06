# Data Model: Sleep Timer

Nothing is stored: not on the server, not in `localStorage`, not on the account. There is no wire
contract change and no migration. This file describes the one piece of client state the feature
adds, its transitions, and the pure rules that derive what the control shows. All of it lives in
`frontend/src/player/sleepTimer.ts` (pure) and `PlayerProvider` (wiring).

## 1. Constants

| Name            | Value                                                                             | Source      |
| --------------- | --------------------------------------------------------------------------------- | ----------- |
| `SLEEP_CHOICES` | `'off'`, `15`, `30`, `45`, `60`, `'chapter'`, in that order                       | FR-005      |
| `FADE_MS`       | `10_000`                                                                          | FR-019      |
| `TICK_MS`       | `250`                                                                             | research R2 |
| Menu labels     | «Вимкнено», «15 хвилин», «30 хвилин», «45 хвилин», «1 година», «До кінця розділу» | FR-005      |

## 2. Sleep timer state

```text
SleepTimer =
  | { kind: 'off' }
  | { kind: 'minutes'; minutes: 15 | 30 | 45 | 60;
      remainingMs: number;          time left when last held, or when armed
      since: number | null }        performance.now() when it last started running;
                                    null while held
  | { kind: 'chapter' }
```

One per `PlayerProvider`, so one per tab. Initial value `{ kind: 'off' }` on every mount (FR-014).

Derived, never stored:

| Derived              | Rule                                                                                                                      |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `remaining(now)`     | `minutes`: `since === null ? remainingMs : max(0, remainingMs - (now - since))`. Other kinds: not defined                 |
| `running`            | `minutes` and `since !== null`                                                                                            |
| `due(now)`           | `minutes` and `remaining(now) === 0`                                                                                      |
| `fading`             | `minutes`: `running` and `remaining(now) < FADE_MS`. `chapter`: the element is playing and `chapterRemainingMs < FADE_MS` |
| `chapterRemainingMs` | `(duration - currentTime) / playbackRate * 1000`, from the element, for the chapter choice only                           |

### Transitions

| From                   | Event                                                   | To                                                                          | Side effects                                                                                               |
| ---------------------- | ------------------------------------------------------- | --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| any                    | choose a time in the menu                               | `minutes`, `remainingMs = minutes × 60 000`, `since = playing ? now : null` | volume restored if a fade was on; no announcement                                                          |
| any                    | choose «До кінця розділу»                               | `chapter`                                                                   | volume restored if a fade was on; no announcement                                                          |
| any                    | choose «Вимкнено»                                       | `off`                                                                       | volume restored if a fade was on; no announcement                                                          |
| `minutes`, held        | element `playing`                                       | `since = now`                                                               | tick interval starts                                                                                       |
| `minutes`, running     | element `pause`, `waiting`, `ended`, `emptied`          | `remainingMs = remaining(now)`, `since = null`                              | tick interval stops; volume restored if a fade was on (the stop is not the person's, so no announcement)   |
| `chapter`, fading      | element `pause`, `waiting`, `emptied`                   | unchanged                                                                   | volume restored, no announcement; the fade resumes from the curve if playback resumes within the last 10 s |
| `minutes`, running     | check (tick or `timeupdate`) with `remaining < FADE_MS` | unchanged                                                                   | first time: remember the volume; set `volume = fadeGain(remaining)`; skip if it did not take               |
| `minutes`, running     | check with `due`                                        | `off`                                                                       | internal `pause()` (saves, research R4); volume restored; announce «Таймер сну зупинив відтворення.»       |
| `chapter`              | check while playing with `chapterRemainingMs < FADE_MS` | unchanged                                                                   | as the fade row above, with `chapterRemainingMs`                                                           |
| `chapter`              | element `ended`, a further chapter exists               | `off`                                                                       | `switchTo(next, true, { play: false, announce: false })`; volume restored; announce the timer stop         |
| `chapter` or `minutes` | element `ended` on the last chapter                     | `off`                                                                       | 005's finish, «Книжку завершено.» only; volume restored                                                    |
| `fading` (either kind) | a wrapped person action (research R6)                   | `off`                                                                       | volume restored; announce «Таймер сну вимкнено.»; then the action                                          |
| any                    | `clear()` (sign-out)                                    | `off`                                                                       | tick interval stops; volume restored                                                                       |
| any                    | reload, new tab, tab closed                             | gone                                                                        | none: nothing was stored                                                                                   |

Not transitions (FR-013): a pause, a seek, a skip, a chapter change or a new book outside the
fade leaves the kind and the remaining time as they are; for `minutes`, the element events above
hold and run it.

## 3. What the control shows

Pure functions of the state and `now`, unit-tested in `frontend/tests/unit/sleepTimer.test.ts`.

| State                         | Visible face (FR-002)                                                          | Accessible name (FR-003)                            |
| ----------------------------- | ------------------------------------------------------------------------------ | --------------------------------------------------- |
| `off`                         | «Таймер»                                                                       | «Таймер сну: вимкнено»                              |
| `minutes`, `remaining ≥ 60 s` | «Таймер {clockTime(⌈remaining / 1 s⌉)}», e.g. «Таймер 23:41», «Таймер 1:00:00» | «Таймер сну: ще {N} {form}», N = ⌈remaining / 60 s⌉ |
| `minutes`, `remaining < 60 s` | «Таймер 0:59» … «Таймер 0:01»                                                  | «Таймер сну: менше хвилини»                         |
| `chapter`                     | «Таймер: до кінця розділу»                                                     | «Таймер сну: до кінця розділу»                      |

`form` is `formFor(N, ['хвилина', 'хвилини', 'хвилин'])` from `timeInWords.ts`: «ще 1 хвилина»,
«ще 2 хвилини», «ще 5 хвилин», «ще 11 хвилин», «ще 21 хвилина», «ще 24 хвилини», «ще 60 хвилин».

Examples at the boundaries: 30:00 exactly reads «Таймер 30:00» and «ще 30 хвилин»; 29:59.4 reads
«Таймер 30:00» and «ще 30 хвилин»; 1:00.0 reads «Таймер 1:00» and «ще 1 хвилина»; 0:59.9 reads
«Таймер 1:00» and «менше хвилини» (the face rounds seconds up, the name switches below a minute);
0:00.2 reads «Таймер 0:01».

The menu's checked item: `off` → «Вимкнено», `minutes` → its time, `chapter` → «До кінця розділу».

## 4. The fade curve

```text
fadeGain(remainingMs) = remainingMs >= FADE_MS ? 1 : (max(0, remainingMs) / FADE_MS) ** 2
```

| Remaining | 10 s | 7.5 s | 5 s  | 2.5 s | 0 s |
| --------- | ---- | ----- | ---- | ----- | --- |
| Gain      | 1    | 0.56  | 0.25 | 0.06  | 0   |

Applied as `volume = before × fadeGain(remaining)`, where `before` is the element's volume when the
fade began; restored to `before` on every way out of a fade.

## 5. Store exposed to the interface

```text
SleepTimerView = {
  choice: 'off' | 15 | 30 | 45 | 60 | 'chapter'   the menu's checked item
  face: string                                    the visible text
  name: string                                    the accessible name
  fading: boolean
}
```

`read()` returns the same object until one of its fields changes, so `useSyncExternalStore` renders
the control at most once a second while counting, and not at all while held (research R10). The
context gains `sleepTimer: { read, subscribe }` and `setSleepTimer(choice)`. `PlayerState` is
unchanged.

## 6. Announcements added

To `ANNOUNCEMENTS` in `PlayerProvider`, the contract's list of everything the player says:

| Key                 | Text                              |
| ------------------- | --------------------------------- |
| `sleepTimerStopped` | «Таймер сну зупинив відтворення.» |
| `sleepTimerOff`     | «Таймер сну вимкнено.»            |
