# Data Model: A Quicker Sleep Timer, the Full Player on «Слухати», and a Worn Ground

Client state only. No table, no endpoint and no wire contract changes; the API is untouched.

## 1. Sleep timer state (`frontend/src/player/sleepTimer.ts`)

Extends 009 data-model sections 1 to 5. Only the shapes change; the counting, holding and fading
rules are 009's.

```ts
type SleepTimer =
  | { kind: 'off' }
  | { kind: 'minutes'; minutes: number; remainingMs: number; since: number | null }
  | { kind: 'chapter'; ends: 1 | 2 }

type SleepChoice = 'off' | number | 'chapter'
```

| Field         | Rule                                                                                      |
| ------------- | ----------------------------------------------------------------------------------------- |
| `minutes`     | The length armed, an integer from `MIN_MINUTES` (1) to `MAX_MINUTES` (480). Marks a chip. |
| `remainingMs` | 0 to `MAX_MINUTES × 60 000`. Grows by `extend`, never past the maximum.                   |
| `since`       | `performance.now()` at which counting last resumed, or `null` while held (009).           |
| `ends`        | Chapter ends still to reach before the stop: 1 for «До кінця розділу», 2 after extending. |

Constants: `SLEEP_PRESETS = [10, 15, 20, 30, 45, 60, 'chapter']`, `DEFAULT_CUSTOM_MINUTES = 25`,
`CUSTOM_STEP = 5`, `MIN_MINUTES = 1`, `MAX_MINUTES = 480`, `FADE_MS` and `TICK_MS` unchanged.

### Transitions added

| From                       | Event                       | To                                                      |
| -------------------------- | --------------------------- | ------------------------------------------------------- |
| any                        | a preset or «Запустити» (n) | `arm(n, playing, now)`: minutes n, full length          |
| `minutes`, any `since`     | «+5 хв» / «+15 хв»          | `extend`: remaining + 5 or 15 min, capped; `since` kept |
| `chapter`, `ends: 1`       | «До кінця наступного розділу» | `chapter`, `ends: 2`                                  |
| `chapter`, `ends: 2`       | a chapter ends naturally    | `chapter`, `ends: 1`; the next chapter plays            |
| `chapter`, `ends: 1`       | a chapter ends naturally    | `off`, next chapter held at its start (009 FR-016)      |

Every 009 transition (run, hold, due, cancel during the fade, book finished, sign-out) is unchanged
and applies to any `minutes`.

### Pure helpers (unit-tested in `frontend/tests/unit/sleepTimer.test.ts`)

| Function                        | Returns                                                                         |
| ------------------------------- | ------------------------------------------------------------------------------- |
| `durationLabel(minutes)`        | «10 хв», «1 год», «1 год 35 хв», «8 год»                                        |
| `presetsWith(custom)`           | the duration chips in order of length with `custom` inserted unless it is one   |
| `nextStep(value, direction)`    | the next (+1) or previous (-1) multiple of 5 within 1 and 480 (clarification 2) |
| `parseMinutes(text)`            | `{ ok: true, minutes }` for 1 to 480, `{ ok: false }` for empty or out of range |
| `extend(timer, by, now)`        | R4; the same object for a timer that is not of minutes                          |
| `extendToNextChapter(timer)`    | `ends: 2` from `ends: 1`; the same object otherwise                             |
| `canExtend(timer, by, now)`     | whether `remaining + by` stays at or under the maximum                          |
| `accessibleName(timer, now)`    | 009's names, plus «Таймер сну: до кінця наступного розділу» for `ends: 2`       |

## 2. The last custom time (`frontend/src/player/customSleepMinutes.ts`)

| Key                              | Value               | Read as                                  | Written when                  |
| -------------------------------- | ------------------- | ---------------------------------------- | ----------------------------- |
| `voxlib.sleepTimerCustomMinutes` | decimal string, «25» | an integer 1 to 480, else `null`        | «Запустити» starts a timer    |

Storage that is missing or refuses access reads as `null` and writes nothing, never an error (as
`playbackRate.ts`). Unit-tested in `frontend/tests/unit/customSleepMinutes.test.ts` with a
`localStorage` stand-in, as `playbackRate.test.ts` does.

## 3. The custom row's local state (`SleepTimerControl.tsx`)

| State   | Type     | Initial                                    |
| ------- | -------- | ------------------------------------------ |
| `text`  | `string` | the stored custom minutes, or «25»         |

Derived: `parsed = parseMinutes(text)`; the readout is `durationLabel(parsed.minutes)` when valid
and «Від 1 хвилини до 8 годин.» when not. Lives only while the sheet is open.

## 4. Full player requests (`frontend/src/player/PlayerProvider.tsx`, `Player.tsx`)

| Item                        | Where                | Shape                                                        |
| --------------------------- | -------------------- | ------------------------------------------------------------ |
| `openFullPlayer(opener)`    | context value        | `(opener: HTMLElement \| null) => void`                      |
| `FullPlayerRequests`        | provider, one object | `subscribe(listener: (opener) => void): () => void`, `emit`  |
| `opener`                    | `Player`, a ref      | the element to return focus to, or `null`                    |
| `focusHeading`              | `Player`, a ref      | set by a request, cleared once the heading has focus          |

`expanded` stays local to `Player` with every 005 rule. A request opens it; closing it by any route
returns focus to `opener` when it is connected, then clears `opener` (R6).

## 5. The light (`frontend/src/components/GroundLight.tsx`)

| State     | Where              | Values                                                            |
| --------- | ------------------ | ----------------------------------------------------------------- |
| enabled   | component          | `LIGHT_QUERY` matches and the visit has not dropped it            |
| lit       | DOM, `data-lit`    | present while the pointer is over a gutter and has moved recently |
| position  | DOM, `transform`   | written in the next animation frame after a move                  |
| dropped   | `sessionStorage`   | `voxlib.groundLight` = «off» after a slow start (R10)            |

No React state changes on pointer moves: the component writes `transform` and `data-lit` on the two
elements through refs, so moving the mouse renders nothing.

## 6. Generated assets (`frontend/scripts/generate-ground-texture.mjs`)

| File                               | Size        | Content                                                   |
| ---------------------------------- | ----------- | --------------------------------------------------------- |
| `frontend/src/assets/ground-plate.svg` | 768 × 768 | fine wear: thinned, broken scratches, pits, specks       |
| `frontend/src/assets/ground-wear.png`  | 192 × 192 | grime (cut colour) and rubbed patches (lip colour), alpha |
| `frontend/src/assets/ground-light.png` | 192 × 192 | lip colour, alpha the rub field, for the light           |

Together under 120 KB (011 FR-029; the script fails above it). Deterministic from the seed and the
approved parameters (research R8).
