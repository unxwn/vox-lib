/**
 * Where a book that is put back belongs in a list the server orders newest first (023 FR-015):
 * «Збережені» by when each was saved, «Продовжити слухати» by when each position was stored.
 * No React and no imports, so Node runs the unit test on it directly.
 *
 * Putting it back by that order, and not at a remembered index, keeps it right however long the
 * message stood, and wherever the person went meanwhile.
 */

/** The list with `item` put in before the first entry that is older than it, last if none is. */
export function insertNewestFirst<T>(
  list: readonly T[],
  item: T,
  timeOf: (entry: T) => string,
): readonly T[] {
  const time = Date.parse(timeOf(item))
  const found = list.findIndex((entry) => Date.parse(timeOf(entry)) < time)
  const at = found < 0 ? list.length : found

  return [...list.slice(0, at), item, ...list.slice(at)]
}
