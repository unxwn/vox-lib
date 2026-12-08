import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Form, useLocation, useSearchParams } from 'react-router'
import { SearchIcon } from './icons'
import { useSuggestions } from '../search/useSuggestions'
import { useHydrated } from '../useHydrated'

/** How long one example stays before the next replaces it. */
const ROTATION_MS = 6000

/** What the field says when the catalogue offers nothing to quote. */
const NEUTRAL_PLACEHOLDER = "назва книжки або ім'я автора"

const FORM_ID = 'site-search'

/**
 * The site's one search field, in the banner on every page.
 *
 * A form submitting by GET, so pressing Enter runs the search with no pointing
 * device involved and the result gets an address that can be shared, bookmarked
 * and returned to with the back button (FR-014, FR-015). There is exactly one of
 * these per page (FR-011).
 *
 * **There is no submit button (006 FR-033), and that reverses 004 FR-014 on
 * purpose.** Enter in the field was always the way a search ran; the button was
 * a second way for anyone who expected one. The magnifier inside the field now
 * says what the field is for, and it is drawn, not a control: it is
 * `aria-hidden`, so a screen reader hears the label and "search field" and
 * nothing about an icon (FR-034). A form with a single text field submits on
 * Enter without a button, which is the HTML rule this leans on.
 *
 * **On phones the field folds away behind «Пошук» (006 FR-041, research R12).**
 * That control is a link to /search, never a button only scripts can open: with
 * no scripts it goes to the search page, the same place the field's own GET
 * submission goes, and on that page the field is shown from the first render.
 * With scripts the click is taken over and the field is shown in place with
 * focus in it; Escape folds it again and gives focus back to «Пошук». The
 * folding is CSS below 40em only, so a wide screen never sees the link, and the
 * prerendered document is the same at every width.
 *
 * The router's `Form` rather than a bare `<form>`, and the difference matters
 * for one reason: a bare form reloads the whole document on every search, which
 * throws away the visitor's place in it — including the keyboard, which lands
 * back at the top rather than staying in the field they just typed in. It still
 * renders `<form method="get" action="/search">`, so with no JavaScript at all
 * it submits exactly as a plain form does.
 *
 * **The placeholder rotates, and four rules make that safe rather than hostile.**
 * A placeholder that changes under a reader is ordinarily a defect, so each of
 * these is a requirement rather than a refinement:
 *
 * - it is supplementary in every state, because a real visible `<label>` says
 *   what the field is for and never changes (FR-019). The accessible name comes
 *   from the label, so it is identical whatever the example currently reads;
 * - it freezes the moment the field takes focus, and stays frozen for the rest
 *   of the visit — nothing moves while somebody is typing or reading it;
 * - it never starts at all under `prefers-reduced-motion: reduce`;
 * - it falls back to a fixed neutral phrase when the catalogue offers nothing,
 *   so the field is never bare.
 *
 * `beside` is what stands next to «Пошук» on a phone: the header's «Меню»
 * (011 FR-022). It is rendered between «Пошук» and the field, so that on a
 * phone the two controls of the first line come before the field, which opens
 * on a line of its own below them: what a keyboard walks is then what the eye
 * reads, top to bottom, with no `order` to part the two. On a wide screen
 * it draws nothing, and the tab ring is what it was.
 */
export function HeaderSearch({ beside }: { beside?: ReactNode }) {
  const [parameters] = useSearchParams()
  const suggestions = useSuggestions()
  const [index, setIndex] = useState(0)
  const frozen = useRef(false)

  /*
    The example as it read at the moment the field took focus, kept verbatim.

    Freezing the interval is not enough on its own: the suggestions arrive after
    the page does, so a visitor who reaches the field before they land would see
    the neutral placeholder swap for an example underneath them — a change after
    focus, which is the one thing the freeze exists to prevent. Holding the
    string rather than the timer is what makes "does not change again for the
    rest of the visit" true rather than nearly true.
  */
  const [frozenExample, setFrozenExample] = useState<string | null>(null)
  const isFrozen = frozenExample !== null
  const field = useRef<HTMLInputElement>(null)
  const toggle = useRef<HTMLAnchorElement>(null)
  const submitted = useRef(false)
  const hydrated = useHydrated()

  /*
    Shown from the first render on the search page, where the field carries the
    term the page is about; elsewhere only once «Пошук» asks for it. On a wide
    screen this changes nothing, because the stylesheet folds the field only
    below 40em.
  */
  const { pathname } = useLocation()
  const onSearchPage = pathname === '/search'
  const [opened, setOpened] = useState(false)

  // The header outlives every navigation, so the field opened on one page would
  // otherwise stay open on every page after it. It folds when the page changes;
  // the search page keeps it shown through `onSearchPage` instead.
  const [openedOn, setOpenedOn] = useState(pathname)

  if (openedOn !== pathname) {
    setOpenedOn(pathname)
    setOpened(false)
  }
  const revealed = onSearchPage || opened
  const focusOnReveal = useRef(false)

  useEffect(() => {
    if (revealed && focusOnReveal.current) {
      focusOnReveal.current = false
      field.current?.focus()
    }
  }, [revealed])

  /** Whether «Пошук» is on screen, which is the phone layout and nothing else. */
  const folding = () => toggle.current !== null && toggle.current.offsetParent !== null

  function fold({ returnFocus }: { returnFocus: boolean }) {
    if (onSearchPage || !opened || !folding()) {
      return
    }

    setOpened(false)

    // Without scrolling: «Пошук» is in the banner, and the click that took
    // focus away may have been far down the page.
    if (returnFocus) {
      toggle.current?.focus({ preventScroll: true })
    }
  }

  /*
    Put the visitor back in the field they just typed in.

    Submitting the form blurs it, so focus lands on the document body, and the
    next Tab then starts at the top of the banner — past the skip link, the
    wordmark and three navigation links — to get back to where they already
    were. FR-014 asks that the result count be announced without focus being
    dragged to the results, and this is the other half of that: it should not be
    dropped on the floor either.

    Only after a submission from this field. Arriving at a result address from a
    link or a bookmark takes no focus at all, which is right: nothing has moved.
  */
  const term = parameters.get('q') ?? ''

  useEffect(() => {
    if (!submitted.current) {
      return
    }

    submitted.current = false

    // Now and again on the next frame. The router settles the navigation around
    // this effect, and which side of that the focus lands on varies with how
    // busy the machine is; doing it twice costs nothing and stops the behaviour
    // depending on load.
    field.current?.focus()

    const frame = requestAnimationFrame(() => field.current?.focus())

    return () => cancelAnimationFrame(frame)
  }, [term])

  useEffect(() => {
    if (isFrozen || suggestions.length === 0) {
      return
    }

    // Asked here rather than once at module load, because a visitor can change
    // the setting without reloading and the next interval must respect it.
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return
    }

    const timer = window.setInterval(() => {
      setIndex((current) => (current + 1) % suggestions.length)
    }, ROTATION_MS)

    return () => window.clearInterval(timer)
  }, [isFrozen, suggestions.length])

  const example = suggestions[index]
  const placeholder =
    frozenExample ?? (example === undefined ? NEUTRAL_PLACEHOLDER : `напр. ${example.term}`)

  return (
    <>
      {/*
        A link, so it works with no scripts at all (FR-041). Named by
        aria-label because the magnifier is all it shows. aria-expanded and
        aria-controls only once scripts run: before that it is a plain link to
        another page, and saying it expands something would be untrue.
      */}
      <a
        ref={toggle}
        className="site-search-toggle"
        href="/search"
        aria-label="Пошук"
        aria-expanded={hydrated ? revealed : undefined}
        aria-controls={hydrated ? FORM_ID : undefined}
        onClick={(event) => {
          // A modified or non-primary click opens /search wherever the person
          // asked for it, which is the browser's job, not this control's.
          if (
            event.button !== 0 ||
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey
          ) {
            return
          }

          event.preventDefault()

          if (revealed && !onSearchPage) {
            setOpened(false)
            return
          }

          if (revealed) {
            field.current?.focus()
            return
          }

          focusOnReveal.current = true
          setOpened(true)
        }}
      >
        <SearchIcon size={22} />
      </a>
      {beside}
      <Form
        id={FORM_ID}
        className="site-search"
        data-revealed={revealed ? '' : undefined}
        role="search"
        aria-label="Пошук по каталогу"
        method="get"
        action="/search"
        onSubmit={() => {
          submitted.current = true
        }}
      >
        {/*
          A real <label>, and the field's accessible name comes from it rather
          than from the placeholder, which is the substance of FR-019 and the
          reason the example inside the field is allowed to rotate at all. It
          is visually hidden: the magnifier inside the field says what the field
          is for to a sighted visitor, and a second visible word would take the
          field's room.
        */}
        <label className="visually-hidden" htmlFor="site-search-term">
          Пошук у каталозі
        </label>
        <div className="site-search__field">
          <SearchIcon size={18} className="site-search__icon" />
          <input
            ref={field}
            id="site-search-term"
            className="site-search__input"
            type="search"
            name="q"
            // The field carries the current term, so arriving at a result page
            // from its own address shows what was searched for rather than an
            // empty box (FR-016).
            defaultValue={parameters.get('q') ?? ''}
            placeholder={placeholder}
            // Bounded on the server too; saying so here means a visitor is
            // stopped at the field rather than by an error page.
            maxLength={100}
            autoComplete="off"
            onFocus={() => {
              // Permanently, and via a ref as well as state so that a second
              // focus cannot restart it through a stale closure.
              if (!frozen.current) {
                frozen.current = true
                setFrozenExample(placeholder)
              }
            }}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                fold({ returnFocus: true })
              }
            }}
            onBlur={(event) => {
              // Leaving an empty field folds it. Focus goes back to «Пошук» only
              // when it would otherwise land nowhere; a visitor who tabbed on to
              // the next control stays there. Switching away from the window is
              // not leaving the field, and neither is pressing «Пошук» itself,
              // whose own click folds it.
              if (
                event.currentTarget.value === '' &&
                document.hasFocus() &&
                event.relatedTarget !== toggle.current
              ) {
                fold({ returnFocus: event.relatedTarget === null })
              }
            }}
          />
        </div>
      </Form>
    </>
  )
}
