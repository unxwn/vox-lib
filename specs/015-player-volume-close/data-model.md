# Data Model: Volume on Computers, and Closing the Current Book

Client state only. No table, no endpoint and no wire contract changes; the API is untouched.

## 1. The volume choice (`frontend/src/player/volume.ts`)

Pure, no React, sibling imports with the `.ts` extension, no enums or parameter properties
(CLAUDE.md: `node --test` only strips types).

```ts
export type VolumeChoice = { level: number; muted: boolean }

export const DEFAULT_VOLUME: VolumeChoice = { level: 100, muted: false }
export const VOLUME_STEP = 5
```

| Field   | Rule                                                                                    |
| ------- | --------------------------------------------------------------------------------------- |
| `level` | A multiple of 5 from 5 to 100. Never 0: a slider at 0 is `muted` with the level kept.   |
| `muted` | True after «Вимкнути звук» or the slider at 0; false after «Увімкнути звук» or a move. |

### Transitions

| From                  | Event                        | To                              |
| --------------------- | ---------------------------- | ------------------------------- |
| any                   | slider to `v`, `v > 0`       | `{ level: v, muted: false }`    |
| `{ level, muted }`    | slider to 0                  | `{ level, muted: true }`        |
| `{ level, false }`    | «Вимкнути звук»              | `{ level, muted: true }`        |
| `{ level, true }`     | «Увімкнути звук»             | `{ level, muted: false }`       |

### Pure helpers (unit-tested in `frontend/tests/unit/volume.test.ts`)

| Function                      | Returns                                                                          |
| ----------------------------- | -------------------------------------------------------------------------------- |
| `sliderValue(choice)`         | `muted ? 0 : level`                                                              |
| `fromSlider(choice, value)`   | the transition above; `value` snapped to the nearest multiple of 5 within 0..100 |
| `toggleMute(choice)`          | `{ ...choice, muted: !choice.muted }`                                            |
| `gainOf(choice)`              | `muted ? 0 : level / 100`                                                        |
| `muteActionName(choice)`      | «Увімкнути звук» when `sliderValue` is 0, else «Вимкнути звук»                   |
| `percentInWords(n)`           | «0 відсотків», «1 відсоток», «2 відсотки», «5 відсотків», «100 відсотків» (`formFor` from `timeInWords.ts`) |
| `percentLabel(n)`             | «60%»                                                                            |
| `parseVolume(text)`           | a valid `VolumeChoice` from the stored JSON, or `DEFAULT_VOLUME`                 |
| `readVolume()` / `writeVolume(choice)` | storage, every access in `try`/`catch`                                  |
| `probeVolume(element)`        | true when a write of 0.5 to `element.volume` reads back within 0.01; restores the old value; false on a throw |

### Storage

| Key             | Value                          | Read as                                              | Written when        |
| --------------- | ------------------------------ | ---------------------------------------------------- | ------------------- |
| `voxlib.volume` | `{"level":60,"muted":false}`   | `parseVolume`; anything invalid is `DEFAULT_VOLUME` | every change        |

## 2. The volume in the provider (`frontend/src/player/PlayerProvider.tsx`)

A store like `SleepTimerStore`, so a drag re-renders only the volume controls and not every reader of
the player:

```ts
export type VolumeView = { choice: VolumeChoice; offered: boolean }
export type VolumeSource = {
  read: () => VolumeView
  subscribe: (listener: () => void) => () => void
}
class VolumeStore implements VolumeSource { /* choice, finePointer, honoured; offered = both */ }
```

| Item                        | Where          | Shape / rule                                                          |
| --------------------------- | -------------- | --------------------------------------------------------------------- |
| `volume`                    | context value  | `VolumeSource`; `useVolume()` in `usePlayer.ts` reads it              |
| `setVolume(value)`          | context value  | `(sliderValue: number) => void`; `interrupt()`, `fromSlider`, write, apply |
| `toggleMute()`              | context value  | `() => void`; `interrupt()`, `toggleMute`, write, apply               |
| `chosenGain()`              | provider       | `offered ? gainOf(choice) : 1`                                        |
| `applyVolume()`             | provider       | writes `chosenGain()` to both elements; a bad read-back sets `honoured = false` |
| `finePointer`               | store          | from `useFinePointer()`, pushed by an effect                          |
| `honoured`                  | store          | `probeVolume` once after hydration; false for the visit once a write fails |

`offered` changes call `applyVolume()`, so losing the control puts the volume at 1.

## 3. Closing (`PlayerProvider.tsx`, `Player.tsx`)

| Item                          | Where          | Shape                                                                 |
| ----------------------------- | -------------- | --------------------------------------------------------------------- |
| `close()`                     | context value  | `() => { text: string } \| null`; research R8's steps                 |
| `closedPlace(slug)`           | context value  | `(slug: string) => ListeningPosition \| null`                         |
| `closedPlaces`                | provider ref   | `Map<string, ListeningPosition>`; set on close with an account, deleted in `switchTo` for the book loaded, emptied by `clear()` |
| `unload()`                    | provider       | what `clear()` and `close()` share (R8)                              |
| `ANNOUNCEMENTS.closed`        | provider       | `(chapter: string, time: string) => \`Книжку закрито. Місце збережено: ${chapter}, ${time}.\`` |
| `ANNOUNCEMENTS.closedUnsaved` | provider       | «Книжку закрито.»                                                     |
| `notice`                      | `Player` state | `{ text: string; key: number } \| null`, shown while `book` is null   |
| `focusPage`                   | `Player` ref   | set by `closeBook`, cleared once focus has moved                      |

A closed place is `{ chapterPosition, offsetSeconds, finished, updatedAt, deviceId: null }`, the
shape the API returns, so every reader handles it as a read.

### Player lifecycle, amended

| State                          | Event                     | Next                                                  |
| ------------------------------ | ------------------------- | ----------------------------------------------------- |
| a book loaded, any status      | «Закрити»                 | idle; no player; notice for 6 s; closed place kept    |
| idle after closing             | any start or resume       | loading that book (as today); notice dropped; its closed place deleted |
| idle after closing             | sign-out                  | idle; closed places emptied                           |
| idle after closing             | reload                    | idle, nothing remembered (FR-020)                     |
