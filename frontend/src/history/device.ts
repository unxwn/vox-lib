/**
 * This browser's id for one account (012 research R9): random, made the first
 * time the account needs one, kept in `localStorage`. It names no device and
 * fingerprints nothing; it only lets the client say "this entry is from another
 * one". One per account per browser, so two accounts on one browser are not
 * linkable through it. Clearing site data makes a new device.
 *
 * Storage can be missing or refuse access: then each page load has a fresh id,
 * never an error.
 */

const KEY = 'voxlib.devices'

type Devices = { version: 1; byAccount: Record<string, string> }

export type DeviceStorage = Pick<Storage, 'getItem' | 'setItem'>

function read(storage: DeviceStorage): Devices {
  try {
    const stored = JSON.parse(storage.getItem(KEY) ?? 'null') as Devices | null

    return stored?.version === 1 &&
      typeof stored.byAccount === 'object' &&
      stored.byAccount !== null
      ? stored
      : { version: 1, byAccount: {} }
  } catch {
    return { version: 1, byAccount: {} }
  }
}

/** Ids this page has made while storage refused to keep them, so one page load has one device. */
const unkept = new Map<string, string>()

export function deviceIdFor(
  account: string,
  storage: DeviceStorage | null = typeof localStorage === 'undefined' ? null : localStorage,
): string {
  const known = storage === null ? undefined : read(storage).byAccount[account]

  if (known !== undefined) {
    return known
  }

  const earlier = unkept.get(account)

  if (earlier !== undefined) {
    return earlier
  }

  const made = crypto.randomUUID()

  try {
    if (storage === null) {
      throw new Error('No storage.')
    }

    const devices = read(storage)

    devices.byAccount[account] = made
    storage.setItem(KEY, JSON.stringify(devices))
  } catch {
    unkept.set(account, made)
  }

  return made
}

/**
 * The last place this device itself saved in each book (012 research R10),
 * kept so that continuing from another device can offer the way back to it. It
 * is a different thing from the position the server holds, which the other
 * device may have overwritten. At most `MAX_BOOKS` books per account, the
 * longest unsaved dropped first; every access is caught, as for the id.
 */

const PLACES_KEY = 'voxlib.devicePlaces'

const MAX_BOOKS = 50

type OwnPlace = { chapterPosition: number; offsetSeconds: number }

type Places = {
  version: 1
  byAccount: Record<string, Record<string, OwnPlace & { savedAt: number }>>
}

function readPlaces(storage: DeviceStorage): Places {
  try {
    const stored = JSON.parse(storage.getItem(PLACES_KEY) ?? 'null') as Places | null

    return stored?.version === 1 &&
      typeof stored.byAccount === 'object' &&
      stored.byAccount !== null
      ? stored
      : { version: 1, byAccount: {} }
  } catch {
    return { version: 1, byAccount: {} }
  }
}

const defaultStorage = (): DeviceStorage | null =>
  typeof localStorage === 'undefined' ? null : localStorage

/** Where this device last saved `slug` for `account`, or null when it never has. */
export function readOwnPlace(
  account: string,
  slug: string,
  storage: DeviceStorage | null = defaultStorage(),
): OwnPlace | null {
  if (storage === null) {
    return null
  }

  const saved = readPlaces(storage).byAccount[account]?.[slug]

  return saved === undefined
    ? null
    : { chapterPosition: saved.chapterPosition, offsetSeconds: saved.offsetSeconds }
}

export function writeOwnPlace(
  account: string,
  slug: string,
  place: OwnPlace,
  storage: DeviceStorage | null = defaultStorage(),
  now: () => number = () => Date.now(),
): void {
  if (storage === null) {
    return
  }

  try {
    const places = readPlaces(storage)
    const books = { ...places.byAccount[account] }

    books[slug] = {
      chapterPosition: place.chapterPosition,
      offsetSeconds: place.offsetSeconds,
      savedAt: now(),
    }

    const kept = Object.entries(books)
      .sort(([, a], [, b]) => b.savedAt - a.savedAt)
      .slice(0, MAX_BOOKS)

    places.byAccount[account] = Object.fromEntries(kept)
    storage.setItem(PLACES_KEY, JSON.stringify(places))
  } catch {
    // Not kept on this device: the next continuation offers no way back.
  }
}
