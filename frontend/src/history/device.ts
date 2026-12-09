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
