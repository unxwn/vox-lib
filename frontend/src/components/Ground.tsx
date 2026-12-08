import { SITE_NAME } from '../brand'

/**
 * The decorated ground: a scratched-iron plate and the site name stamped into
 * it, repeated, behind everything, reaching nothing.
 *
 * Three decisions here are load-bearing, and two of them fail silently.
 *
 * **The watermark is inline SVG, and must stay inline SVG.** An SVG referenced
 * as an image, whether through `background-image`, an `<img>` or `content`,
 * renders in an isolated document that cannot reach the page's webfonts. The
 * wordmark would fall back to a generic family, FR-025 would be broken, and
 * nothing on screen would look wrong enough to notice. This is the single most
 * breakable line in the feature.
 *
 * **The container is `aria-hidden` and holds nothing focusable.** The wordmark
 * repeats dozens of times per page. Reachable at all, it would be the loudest
 * thing on the site to a screen reader, and it says nothing.
 *
 * **It is a sibling of the content, never an ancestor.** What actually keeps
 * axe computing contrast is the opaque region above, not this; but as a sibling
 * the filter's stacking context stays off the content subtree, and no content
 * element inherits a `background-image` for any tool less careful than axe.
 */
export function Ground() {
  return (
    <div className="ground" aria-hidden="true">
      <div className="ground__plate" />

      {/*
        focusable="false" as well as aria-hidden: an <svg> could take focus in
        older engines, and a tab stop on a decoration is a tab stop that lands
        somewhere with nothing to say.
      */}
      <svg className="ground__mark" aria-hidden="true" focusable="false">
        <defs>
          <pattern
            id="ground-wordmark"
            patternUnits="userSpaceOnUse"
            width="460"
            height="220"
            patternTransform="rotate(-24)"
          >
            <Stamped x={0} y={60} />
            {/*
              Offset on the second row so the mark reads as a scattered texture
              rather than as a grid of columns, and drawn a second time one whole
              tile to the left.

              A pattern tile clips at its own edge; it does not spill into the
              next repeat. The wordmark is SITE_NAME, so its width changes with
              the brand. "ZALIZNA biblioteka" renders 292 units wide at weight 700
              (the stamp's weight), so this row starts at 230 and wants to run to
              522, and everything past 460 is simply cut: every second line would
              come out as "ZALIZNA bibli", an "o" sliced down the middle, and
              nothing after it. The copy at -230 covers the same string shifted
              one tile back, so the part this tile loses off its right edge is
              the part the next tile draws at its left, and the two halves meet
              exactly on the boundary. The interim "AUDIO library" is 205 wide
              and fits without it; the twin stays so the longer name needs no
              change here.

              The first row needs no such twin: it starts at 0 and ends inside
              the tile as long as the name is under 460 units. Any change to the
              brand, the tile, or the stagger has to keep both of those true.
            */}
            <Stamped x={230} y={160} />
            <Stamped x={-230} y={160} />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#ground-wordmark)" />
      </svg>
    </div>
  )
}

/**
 * The name stamped into the plate (011 research R2): the cut, a dark edge a
 * pixel above and to the left; the lip, a lit edge a pixel below and to the
 * right; and the face between them, at the place itself. Drawn in that order,
 * so the face covers what the other two would otherwise show through it.
 */
function Stamped({ x, y }: { x: number; y: number }) {
  return (
    <>
      <text className="ground__wordmark ground__wordmark--cut" x={x - 1} y={y - 1}>
        {SITE_NAME}
      </text>
      <text className="ground__wordmark ground__wordmark--lip" x={x + 1} y={y + 1.2}>
        {SITE_NAME}
      </text>
      <text className="ground__wordmark ground__wordmark--face" x={x} y={y}>
        {SITE_NAME}
      </text>
    </>
  )
}
