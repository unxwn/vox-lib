import type { JumpCause, Place } from './places.ts'

/**
 * What the history holds, in the shape of the wire (contracts/listening-history.md).
 * Pure types, so the modules around them run under Node's type stripping.
 */
export type EventKind = 'segment' | 'pause' | 'jump' | 'chapterAdvanced' | 'timerStop' | 'continued'

/** An event as the client delivers it: the device is named once, by the batch. */
export type WireEvent = {
  id: string
  kind: EventKind
  cause: JumpCause | null
  from: Place | null
  to: Place
  occurredAt: string
  endedAt: string
  durationSeconds: number | null
  revision: number
}

/** An event as the server lists it: the same, with the device that made it. */
export type HistoryEvent = WireEvent & { deviceId: string }

/** Newest first by when each ended, then by id: the order the server lists in. */
export function newestFirst<T extends WireEvent>(events: readonly T[]): T[] {
  return [...events].sort(
    (a, b) =>
      Date.parse(b.endedAt) - Date.parse(a.endedAt) || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0),
  )
}

/**
 * Several lists of the same events as one: by id, the higher revision winning
 * (a segment grows in place), newest first. A later list wins a tie.
 */
export function mergeById<T extends WireEvent>(...lists: readonly (readonly T[])[]): T[] {
  const byId = new Map<string, T>()

  for (const list of lists) {
    for (const event of list) {
      const held = byId.get(event.id)

      if (held === undefined || held.revision <= event.revision) {
        byId.set(event.id, event)
      }
    }
  }

  return newestFirst([...byId.values()])
}
