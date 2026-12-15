import type { CSSProperties, ReactNode } from 'react'

/**
 * The shapes a place that waits draws instead of its content (020 R4). Each is
 * built from the content's own grid, gaps and box sizes, so the step from the
 * skeleton to the content changes what is drawn inside each box and not where
 * the boxes are.
 *
 * Every root is `aria-hidden` and none holds text or a control: what a reader
 * hears is the announcer's sentence (`useWaiting`), never a shape. The blocks are
 * plain spans and the shimmer is a pseudo-element of each (loading.css), because
 * axe stops at the first `background-image` it meets and would call whatever lay
 * under it unchecked.
 */

function Block({
  shape,
  width,
  raised = false,
}: {
  shape: 'cover' | 'line' | 'small' | 'heading' | 'title' | 'pill' | 'chip'
  width?: string
  raised?: boolean
}) {
  const style: CSSProperties | undefined = width === undefined ? undefined : { inlineSize: width }

  return (
    <span
      className={`skeleton skeleton--${shape}${raised ? ' skeleton--raised' : ''}`}
      style={style}
    />
  )
}

/** One text-height bar: the search's and an author's count line. */
export function LineSkeleton({ width = '14rem' }: { width?: string }) {
  return (
    <p className="skeleton-line" aria-hidden="true">
      <Block shape="line" width={width} />
    </p>
  )
}

/** `count` book cards in the card grid's own columns and gaps. */
export function CardGridSkeleton({ count }: { count: number }) {
  return (
    <ul className="book-grid" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <li key={index} className="book-card book-card--waiting">
          <Block shape="cover" />
          <div className="skeleton-card__lines">
            <Block shape="line" width="80%" />
            <Block shape="small" width="55%" />
            <Block shape="small" width="30%" />
          </div>
        </li>
      ))}
    </ul>
  )
}

/** A heading bar above a card grid: one of the library's two lists. */
export function SectionSkeleton({ count }: { count: number }) {
  return (
    <section className="library__section" aria-hidden="true">
      <span className="skeleton skeleton--section-heading" />
      <CardGridSkeleton count={count} />
    </section>
  )
}

/** Entries of the player's «Історія» or «Нотатки», on the panel. */
export function ListRowsSkeleton({
  variant,
  count,
}: {
  variant: 'history' | 'note'
  count: number
}) {
  return (
    <div className="skeleton-rows" aria-hidden="true">
      {Array.from({ length: count }, (_, index) =>
        variant === 'history' ? (
          <div key={index} className="skeleton-row skeleton-row--history">
            <Block shape="line" width="70%" raised />
            <span className="skeleton skeleton--chip skeleton-row__side skeleton--raised" />
            <Block shape="small" width="45%" raised />
          </div>
        ) : (
          <div key={index} className="skeleton-row skeleton-row--note">
            <div className="skeleton-row__head">
              <span className="skeleton skeleton--chip skeleton--raised" />
              <Block shape="small" width="40%" raised />
            </div>
            <Block shape="line" width="92%" raised />
            <Block shape="line" width="64%" raised />
          </div>
        ),
      )}
    </div>
  )
}

/**
 * The book page's band, in the hero's own classes so its padding, columns and
 * cover size are the hero's. The trail is real and is given by the page, because
 * it is the one part of the band that does not wait; only the body is a shape, and it
 * is drawn once `shapes` says the threshold has passed.
 */
export function BookHeroSkeleton({ trail, shapes }: { trail: ReactNode; shapes: boolean }) {
  return (
    <section className="book-hero">
      <div className="book-hero__inner">
        {trail}
        {shapes && (
          <div className="book-hero__body" aria-hidden="true">
            <div className="book-hero__cover">
              <Block shape="cover" />
            </div>
            <div className="book-hero__text">
              <Block shape="title" width="78%" />
              <Block shape="title" width="46%" />
              <Block shape="line" width="10rem" />
              <Block shape="small" width="16rem" />
              <Block shape="pill" width="12.5rem" />
              <Block shape="pill" width="10rem" />
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
