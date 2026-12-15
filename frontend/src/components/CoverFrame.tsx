import type { Cover } from '../api/catalogue'
import { useFillReveal } from '../loading/useReveal'
import { CoverArt } from './CoverArt'

type CoverFrameProps = {
  cover: Cover | null | undefined
  /** How wide the frame is laid out, in CSS pixels, for the sharp image's `sizes`. */
  width: number
}

/**
 * A book's cover in a fixed 2:3 frame (006 research R5, contracts/ui.md
 * section 4), for the cards and the book hero.
 *
 * Two images, and only one of them is the cover. The sharp one is `CoverArt`,
 * contained so nothing is cropped, with its `srcset`, its placeholder for a
 * book with no cover and its fallback to that placeholder when the image
 * fails, so all three behave exactly as they do everywhere else. The other is
 * the same cover blurred behind it, filling whatever band `contain` leaves.
 *
 * The blurred copy takes the smallest prepared source: blurred past
 * recognition, a larger one would cost bytes and show nothing more. It is the
 * frame's own background image, drawn only by the frame's ::before (see
 * .cover-frame in catalogue.css), and not an <img>. The blur has to be scaled
 * past the frame's edges or it fades to a rim there, and a scaled element's box
 * reaches past the frame even though nothing outside it is painted. axe tests
 * which elements sit under a line of text against those unclipped boxes, so an
 * <img> there made the title under every card "overlapped" and its contrast
 * unchecked. A pseudo-element is not in that test. It is decoration with nothing
 * to announce, and if it fails to load the frame's own fill shows instead.
 */
export function CoverFrame({ cover, width }: CoverFrameProps) {
  const sources = cover?.sources ?? []
  const smallest =
    sources.length > 0 ? sources.reduce((a, b) => (a.width <= b.width ? a : b)) : undefined

  const fill = useFillReveal(smallest?.url)

  return (
    <div
      className="cover-frame"
      data-fill={fill}
      style={
        smallest === undefined
          ? undefined
          : { backgroundImage: `url(${JSON.stringify(smallest.url)})` }
      }
    >
      <CoverArt cover={cover} width={width} className="cover-frame__image" />
    </div>
  )
}
