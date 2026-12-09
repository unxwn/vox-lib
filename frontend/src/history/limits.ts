/**
 * The sizes the history is held to, mirrored from `HistoryLimits` in the model
 * (012 research R15) and the timings of research R5 and R7.
 */

/** Events kept per account and book, here and on the server. */
export const MAX_PER_BOOK = 500

/** Days an event is kept, counted from when it ended. */
export const RETENTION_DAYS = 90

/** Events in one batch: far below the server's 100 and a keepalive body's 64 KB. */
export const BATCH_SIZE = 50

/** Resuming at the same place within this long continues the segment, with no pause (FR-009). */
export const PAUSE_MERGE_MS = 120_000

/** "The same place" for a pause: this many seconds either way. */
export const SAME_PLACE_SECONDS = 5

/** A segment with less playing than this is never sent. */
export const MIN_SEGMENT_MS = 5_000
