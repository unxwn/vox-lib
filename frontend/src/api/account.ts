import type { ApiResult } from './client'

/**
 * The account calls.
 *
 * They do not go through `apiGet` in `client.ts`, because everything here
 * changes state and therefore has to carry two things that a catalogue read
 * does not: the session cookie, which means `credentials: 'same-origin'`, and
 * the antiforgery token, which proves the request came from this site.
 */

export type AccountFailure =
  /** The submission was rejected. `errors` names the fields. */
  | { ok: false; reason: 'invalid'; errors: Record<string, string[]> }
  /** The address and password were not recognised. Says nothing about which. */
  | { ok: false; reason: 'notRecognised'; detail: string }
  /** The password was right but the address is not confirmed yet. */
  | { ok: false; reason: 'notConfirmed'; detail: string }
  /** Too many attempts, or a lockout. The two are deliberately alike. */
  | { ok: false; reason: 'tooManyAttempts'; detail: string }
  /** The link has been used or has expired. */
  | { ok: false; reason: 'linkExpired'; detail: string }
  /** The address names nothing the API has: a book no longer listed, for example. */
  | { ok: false; reason: 'notFound' }
  /** The write collides with a limit the account has reached, such as 500 notes on a book. */
  | { ok: false; reason: 'conflict' }
  /** The API could not be reached or did not answer properly. */
  | { ok: false; reason: 'unavailable' }

export type AccountResult<T> = { ok: true; value: T } | AccountFailure

type ProblemBody = {
  detail?: string
  title?: string
  errors?: Record<string, string[]>
}

const TOKEN_COOKIE = 'XSRF-TOKEN'
const TOKEN_HEADER = 'X-XSRF-TOKEN'

function readTokenCookie(): string | undefined {
  if (typeof document === 'undefined') {
    return undefined
  }

  const match = document.cookie.split('; ').find((entry) => entry.startsWith(`${TOKEN_COOKIE}=`))

  return match === undefined ? undefined : decodeURIComponent(match.slice(TOKEN_COOKIE.length + 1))
}

/**
 * The problem title the API gives when the antiforgery check refuses a request
 * (`AccountProblems.AntiforgeryFailed()`). The title rather than the status,
 * because a 400 is also what a rejected form field produces.
 */
const ANTIFORGERY_FAILED_TITLE = 'Запит відхилено'

/**
 * Asks the API for a token belonging to whoever this browser's session names,
 * and returns it. The token is bound to an identity, so one issued while the
 * visitor was anonymous is refused once they have signed in, and the other way
 * round (research R8). The cookie is replaced by the response, so the page never
 * holds the token in memory.
 */
export async function renewAntiforgeryToken(): Promise<string | undefined> {
  try {
    await fetch('/api/account/antiforgery-token', { credentials: 'same-origin' })
  } catch {
    // Unreachable API: the write that follows fails on its own and says so.
  }

  return readTokenCookie()
}

/**
 * Fetches the token if this browser does not have one yet. Called before every
 * state-changing request rather than once at startup, because the cookie can be
 * absent for reasons the page cannot see: a private window, cleared site data,
 * or simply a first visit that began on a prerendered catalogue page.
 */
async function antiforgeryToken(): Promise<string | undefined> {
  return readTokenCookie() ?? (await renewAntiforgeryToken())
}

async function attempt(
  path: string,
  method: 'POST' | 'PUT' | 'DELETE',
  body: unknown,
  keepalive: boolean,
): Promise<Response | undefined> {
  const token = await antiforgeryToken()

  try {
    return await fetch(path, {
      method,
      keepalive,
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(token === undefined ? {} : { [TOKEN_HEADER]: token }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    return undefined
  }
}

async function isAntiforgeryFailure(response: Response): Promise<boolean> {
  if (response.status !== 400) {
    return false
  }

  try {
    return ((await response.clone().json()) as ProblemBody).title === ANTIFORGERY_FAILED_TITLE
  } catch {
    return false
  }
}

/**
 * One state-changing request, with the antiforgery header. A refusal by the
 * antiforgery check is retried once with a fresh token: a cookie left over from
 * another identity looks valid until the API says otherwise.
 *
 * `keepalive` lets the request outlive the page, for a save made as it closes.
 */
export async function send<T>(
  path: string,
  method: 'POST' | 'PUT' | 'DELETE',
  body?: unknown,
  { keepalive = false }: { keepalive?: boolean } = {},
): Promise<AccountResult<T>> {
  let response = await attempt(path, method, body, keepalive)

  if (response !== undefined && (await isAntiforgeryFailure(response))) {
    await renewAntiforgeryToken()
    response = await attempt(path, method, body, keepalive)
  }

  return response === undefined ? { ok: false, reason: 'unavailable' } : interpret<T>(response)
}

/**
 * Signs in, and replaces the antiforgery token with one for the person now
 * signed in before resolving, so the next write from this page is accepted.
 */
export async function signIn(email: string, password: string): Promise<AccountResult<unknown>> {
  let result = await send('/api/account/session', 'POST', { email, password })

  // The API never signs in over a session this browser already holds, so that
  // a sign-in always starts a session with a new key (session fixation). End
  // that one first, which also renews the token, and try once more.
  if (!result.ok && result.reason === 'conflict') {
    await signOut()
    result = await send('/api/account/session', 'POST', { email, password })
  }

  if (result.ok) {
    await renewAntiforgeryToken()
  }

  return result
}

/** Signs out, and replaces the token with an anonymous one before resolving. */
export async function signOut(): Promise<AccountResult<void>> {
  const result = await send<void>('/api/account/session', 'DELETE')

  if (result.ok) {
    await renewAntiforgeryToken()
  }

  return result
}

async function interpret<T>(response: Response): Promise<AccountResult<T>> {
  if (response.ok) {
    if (response.status === 204) {
      return { ok: true, value: undefined as T }
    }

    try {
      return { ok: true, value: (await response.json()) as T }
    } catch {
      // A 202 carries no body by design, and neither does a 204 that arrived
      // with a content type. Neither is a failure.
      return { ok: true, value: undefined as T }
    }
  }

  let problem: ProblemBody = {}

  try {
    problem = (await response.json()) as ProblemBody
  } catch {
    problem = {}
  }

  const detail = problem.detail ?? problem.title ?? ''

  switch (response.status) {
    case 400:
      return { ok: false, reason: 'invalid', errors: problem.errors ?? {} }
    case 401:
      return { ok: false, reason: 'notRecognised', detail }
    case 403:
      return { ok: false, reason: 'notConfirmed', detail }
    case 404:
      return { ok: false, reason: 'notFound' }
    case 409:
      return { ok: false, reason: 'conflict' }
    case 410:
      return { ok: false, reason: 'linkExpired', detail }
    case 429:
      return { ok: false, reason: 'tooManyAttempts', detail }
    default:
      return { ok: false, reason: 'unavailable' }
  }
}

export type PasswordPolicy = {
  minimumLength: number
  requiresDigit: boolean
  requiresUppercase: boolean
  requiresLowercase: boolean
  requiresNonAlphanumeric: boolean
}

export async function fetchPasswordPolicy(): Promise<ApiResult<PasswordPolicy>> {
  try {
    const response = await fetch('/api/account/password-policy', {
      headers: { Accept: 'application/json' },
    })

    return response.ok
      ? { ok: true, value: (await response.json()) as PasswordPolicy }
      : { ok: false, reason: 'unavailable' }
  } catch {
    return { ok: false, reason: 'unavailable' }
  }
}

export { send as sendAccountRequest }
