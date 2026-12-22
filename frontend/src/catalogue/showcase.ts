import { fetchShowcase, type Showcase } from '../api/catalogue'

/**
 * What the home page's shelves amount to. Unlike the catalogue's states there
 * is no failure to show: the shelves are an addition to the page, so an
 * unavailable read draws nothing (024 FR-019).
 */
export type ShowcaseState = { status: 'ok'; showcase: Showcase } | { status: 'unavailable' }

/**
 * Reads the two shelves. The landing route exports this as `loader`, never
 * `clientLoader`, so the shelves are in the prerendered document and in the
 * `.data` file for every visitor, scripts or not (024 FR-012, R6).
 *
 * A failure is forgiven only in development. In a production build it throws,
 * so the prerender of `/` fails and the site is never released without its
 * shelves (024 FR-019).
 */
export async function loadShowcase(): Promise<ShowcaseState> {
  const result = await fetchShowcase()

  if (result.ok) {
    return { status: 'ok', showcase: result.value }
  }

  if (import.meta.env.DEV) {
    return { status: 'unavailable' }
  }

  throw new Error(
    'GET /api/showcase could not be read. The build needs the home page showcase, ' +
      'so the API has to be running and answering for it to prerender "/".',
  )
}
