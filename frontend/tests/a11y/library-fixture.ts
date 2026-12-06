import { expect, type BrowserContext } from '@playwright/test'

/**
 * What the library specs arrange through the API rather than through the
 * screens: a saved book, and a position in a book. Both are personal to the
 * account the context is signed in as, so a spec that needs a clean slate gets
 * its own account instead of clearing anything (a position cannot be removed).
 */

async function antiforgery(context: BrowserContext): Promise<Record<string, string>> {
  await context.request.get('/api/account/antiforgery-token')
  const cookie = (await context.cookies()).find((entry) => entry.name === 'XSRF-TOKEN')

  return { 'X-XSRF-TOKEN': decodeURIComponent(cookie?.value ?? '') }
}

/** Puts a book in or out of the signed-in account's library. */
export async function setSaved(context: BrowserContext, slug: string, saved: boolean) {
  const address = `/api/account/saved-books/${slug}`
  const headers = await antiforgery(context)
  const response = saved
    ? await context.request.put(address, { headers })
    : await context.request.delete(address, { headers })

  expect(response.status(), `the API accepts saving ${slug} as ${saved}`).toBe(204)
}

/** Writes a position as of now, so it wins over anything written before it. */
export async function setPosition(
  context: BrowserContext,
  slug: string,
  position: { chapterPosition: number; offsetSeconds: number; finished: boolean },
) {
  const response = await context.request.put(`/api/account/listening-positions/${slug}`, {
    headers: await antiforgery(context),
    data: { ...position, updatedAt: new Date().toISOString() },
  })

  expect(response.status(), `the API accepts a position in ${slug}`).toBe(204)
}

/** The book in the real catalogue whose chapter 2 is `LONG_CHAPTER`. */
export const TITLE = 'Стратегія і тактика лідерства'

/** Chapter 2 of that book, where the specs say the person stopped. */
export const LONG_CHAPTER = { position: 2, title: 'Частина 1, розділ 1' }
