import type { Ref } from 'react'
import { useLocation } from 'react-router'
import type { BookDetail } from '../api/catalogue'
import { breadcrumbsFor } from '../catalogue/breadcrumbs'
import { chaptersInWords, shownLanguage } from '../catalogue/facts'
import type { BookProgress as Progress } from '../catalogue/progress'
import { formatRunningTime } from '../catalogue/runningTime'
import type { SavedPosition } from '../catalogue/useSavedPosition'
import { useFillReveal } from '../loading/useReveal'
import { AuthorLinks } from './AuthorLink'
import { BookProgress } from './BookProgress'
import { Breadcrumbs } from './Breadcrumbs'
import { CoverFrame } from './CoverFrame'
import { SaveToggle } from '../library/SaveToggle'
import { ListenControl } from './ListenControl'

type BookHeroProps = {
  book: BookDetail
  saved: SavedPosition
  progress: Progress
  /** The title, for the page to focus on arriving at the book. */
  headingRef: Ref<HTMLHeadingElement>
  /** The listen area's first button, for the page to focus on arriving from sign-in. */
  listenRef: Ref<HTMLButtonElement>
}

/**
 * The top of a book's page, across the whole width (006 ui section 6, FR-010
 * to FR-013, FR-019): the cover over a blurred and darkened enlargement of
 * itself, with the title, the credits, one line of facts, the listen control
 * and the progress beside it.
 *
 * **The backdrop is drawn by pseudo-elements, never by an element that could
 * overlap anything.** `.book-hero__backdrop` is exactly the hero's own box. It
 * carries the smallest cover source as its background image, at zero size, and
 * its ::before draws that image blurred, darkened and scaled, its ::after the
 * solid scrim over it, all clipped by the hero (catalogue.css). An enlarged
 * <img> was the first plan (research R4), but its unclipped box would reach the
 * description and the chapters below, and axe, which tests overlaps against
 * unclipped boxes, would then report every line there as unchecked.
 *
 * axe still cannot see through the backdrop, so text inside the hero is the one
 * place its contrast results are incomplete by design. contrast.spec.ts excuses
 * exactly `.book-hero` and nothing else, and hero-contrast.spec.ts proves the
 * same text by sampling the rendered pixels over a white and a saturated cover.
 *
 * The trail is drawn here rather than by the page frame, because the hero's
 * band starts at the header: the frame leaves it out on this route (root.tsx).
 *
 * The title and the credited names carry the book's language, so a screen
 * reader reads them in that voice while the furniture around them, the
 * compiler's role label included, stays Ukrainian (FR-018 of 004).
 */
export function BookHero({ book, saved, progress, headingRef, listenRef }: BookHeroProps) {
  const { pathname } = useLocation()
  const language = shownLanguage(book.language)
  const sources = book.cover?.sources ?? []
  const smallest =
    sources.length > 0 ? sources.reduce((a, b) => (a.width <= b.width ? a : b)) : undefined
  const fill = useFillReveal(smallest?.url)

  return (
    <section className="book-hero">
      {/* No cover, no backdrop: the plain ground shows instead (spec edge case). */}
      {smallest !== undefined && (
        <div
          className="book-hero__backdrop"
          aria-hidden="true"
          data-fill={fill}
          style={{ backgroundImage: `url(${JSON.stringify(smallest.url)})` }}
        />
      )}

      <div className="book-hero__inner">
        <Breadcrumbs trail={breadcrumbsFor(pathname, book.title)} />

        <div className="book-hero__body">
          <div className="book-hero__cover">
            <CoverFrame cover={book.cover} width={280} />
          </div>

          <div className="book-hero__text">
            <h1 ref={headingRef} tabIndex={-1} className="book-hero__title" lang={book.language}>
              {book.title}
            </h1>

            <p className="book__authors book-hero__authors">
              <AuthorLinks authors={book.authors} lang={book.language} />
            </p>

            {/* One sentence-like line, read as written: «12 год 18 хв, 8 розділів»,
                with «, англійська» after it for a book not in Ukrainian (017).
                The language is lowercased because it is mid-line here, where
                the details panel's value stands alone (011 FR-028). */}
            <p className="book-hero__facts">
              {formatRunningTime(book.totalRunningTimeSeconds)},{' '}
              {chaptersInWords(book.chapterCount)}
              {language !== null && `, ${language.toLocaleLowerCase('uk')}`}
            </p>

            {/*
              Beside the cover, directly after the facts, so the one thing a
              person came to do is where they are looking (005 contracts/player.md
              section 1). Whatever does not depend on who is looking is
              prerendered: the sentence for a book with no recording, and the
              «Слухати» disclosure, which is what an unknown session shows.
            */}
            <div className="book-hero__actions">
              {/* «Зберегти» is on every book, with a recording or not: a book whose
                  audio is coming can be kept and found when it arrives (008 FR-001).
                  It is passed in so it stands on the second line, between the first
                  button and «Слухати з початку» (020 clarification 7). */}
              <ListenControl
                book={book}
                saved={saved}
                buttonRef={listenRef}
                beside={<SaveToggle slug={book.slug} variant="hero" />}
              />
            </div>

            {book.hasRecording && <BookProgress progress={progress} />}
          </div>
        </div>
      </div>
    </section>
  )
}
