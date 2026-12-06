import type { Cover } from '../api/catalogue'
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
 * recognition, a larger one would cost bytes and show nothing more. It is
 * `aria-hidden` with an empty `alt`, as is the cover itself, because the card or
 * the page around the frame already names the book. If it fails it draws
 * nothing, and the frame's own fill shows instead.
 */
export function CoverFrame({ cover, width }: CoverFrameProps) {
  const sources = cover?.sources ?? []
  const smallest =
    sources.length > 0 ? sources.reduce((a, b) => (a.width <= b.width ? a : b)) : undefined

  return (
    <div className="cover-frame">
      {smallest !== undefined && (
        <img
          className="cover-frame__fill"
          src={smallest.url}
          alt=""
          aria-hidden="true"
          loading="lazy"
        />
      )}
      <CoverArt cover={cover} width={width} className="cover-frame__image" />
    </div>
  )
}
