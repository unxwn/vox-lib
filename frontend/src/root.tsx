import { useLayoutEffect, useRef, ViewTransition } from 'react'
import {
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  useLocation,
  useMatches,
} from 'react-router'
import { SessionProvider } from './account/SessionProvider'
import { breadcrumbsFor } from './catalogue/breadcrumbs'
import { Breadcrumbs } from './components/Breadcrumbs'
import { Ground } from './components/Ground'
import { Notifications } from './components/Notifications'
import { SiteFooter } from './components/SiteFooter'
import { SiteHeader } from './components/SiteHeader'
import { SavedBooksProvider } from './library/SavedBooksProvider'
import { HistoryProvider } from './history/HistoryProvider'
import { NotesProvider } from './notes/NotesProvider'
import { Player } from './player/Player'
import { PlayerProvider } from './player/PlayerProvider'

// tokens.css first: base.css reads every value it sets from it. Imported here
// rather than per route so that every page, and every prerendered document,
// receives both.
import './styles/tokens.css'
import './styles/base.css'
import './styles/ground.css'
import './styles/shell.css'
import './styles/player.css'
import './styles/toast.css'

/**
 * The document every page is served inside. The language is declared here, on
 * the html element, so a screen reader picks a Ukrainian voice for the whole
 * interface. A page whose own content is in another language overrides it on
 * the element that carries that content, which is what FR-018 asks for.
 */
export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="uk">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <Links />
      </head>
      <body>
        {/*
          First child of the body, and a sibling of the content rather than an
          ancestor of it. What actually keeps axe computing contrast is the
          opaque region above it, not this placement; the placement is what
          keeps the filter's stacking context off the content subtree and stops
          any content element inheriting a decorative background.
        */}
        <Ground />
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  )
}

/**
 * The shell every page is drawn inside: a banner, the content, a footer.
 *
 * The provider wraps all three so the session is read once per page view rather
 * than once per component that wants it (FR-009). `Ground` stays where
 * 003-visual-identity left it, as the first child of the body and a sibling of
 * everything here.
 *
 * The trail sits inside `main` rather than above it. It is about the page, so
 * it belongs to the page; putting it in the banner would make it part of the
 * furniture a skip link exists to skip.
 */
export default function Root() {
  const { pathname } = useLocation()
  const matches = useMatches()

  // The address the page on screen was drawn for, assigned when a render
  // commits. Read while rendering on purpose: it changes only at a commit, so
  // every render before one computes the same answer, and a render for a new
  // address is exactly the one that must say "this is a different page" (019
  // R12). A search or a hash alone, or a revalidation, is the same page.
  const shownPath = useRef(pathname)
  const pageChanged = shownPath.current !== pathname

  useLayoutEffect(() => {
    shownPath.current = pathname
  }, [pathname])

  /*
    The two addresses whose last step is a record rather than a fixed word — a
    book and an author — supply their own name through a route handle. The trail
    is still derived rather than authored: the route says what it is called, and
    breadcrumbs.ts decides where that name goes. Until the data lands the slug
    stands in, so the trail never renders empty.
  */
  const title = matches.reduce<string | undefined>((found, match) => {
    const handle = match.handle as { crumb?: (data: unknown) => string | undefined } | undefined

    return handle?.crumb?.(match.loaderData) ?? found
  }, undefined)

  /*
    A route that draws across the gutters (the book page's hero) says so through
    its handle, `fullWidth`, a function of its data like `crumb`, because only a
    found book has a hero. The column drops its width limit for it, and the
    trail is left to the route, which draws it inside the band it starts with.
    A route cannot put a class on an element its parent renders, so the handle
    is how the choice reaches here.
  */
  const fullWidth = matches.some((match) => {
    const handle = match.handle as { fullWidth?: (data: unknown) => boolean } | undefined

    return handle?.fullWidth?.(match.loaderData) === true
  })

  return (
    <SessionProvider>
      {/*
        The saved states, above the routes and the player alike, because the
        book page's «Зберегти» and the expanded player's are two toggles for
        one state (008 FR-006). Inside the session, which says whose they are.
      */}
      <SavedBooksProvider>
        <NotesProvider>
          {/*
            Between the notes and the player, so the player reaches the history's
            recorder and delivery through context (012 research R11), and the
            tab and the book page's section read the same store.
          */}
          <HistoryProvider>
            {/*
        Above the routes, so moving between pages never unmounts the one audio
        element and never interrupts what is playing (FR-003).
      */}
            <PlayerProvider>
              <SiteHeader />

              {/*
          tabIndex={-1} is what makes the skip link work rather than merely exist.
          A fragment link moves focus only to a target that can take it; without
          this the browser scrolls to the content and leaves the keyboard back in
          the banner, which looks correct to a sighted visitor and does nothing at
          all for the person the link is for.
        */}
              <main id="main" tabIndex={-1}>
                {/*
            The content column: an opaque region filled with the ground, so the
            decoration shows beside it and between it and the header and footer,
            and never behind a line of text (006 FR-044a, contracts/ui.md
            section 1).
          */}
                {/*
                  The one boundary the pages cross-fade through (019 FR-026, R12),
                  React's own component rather than the router's deprecated
                  `viewTransition` on every link. Only the page column is inside:
                  the banner, the footer and the player are outside on purpose, so
                  they are never captured and never fade. `update` is a class only
                  when the address's path changed; `'none'` keeps a hash, a search
                  or a revalidation from fading anything.
                */}
                <ViewTransition name="page" update={pageChanged ? 'page' : 'none'}>
                  <div className={fullWidth ? 'page-column page-column--full' : 'page-column'}>
                    {!fullWidth && <Breadcrumbs trail={breadcrumbsFor(pathname, title)} />}
                    <Outlet />
                  </div>
                </ViewTransition>
              </main>

              {/*
          After main, so the keyboard reaches the page's content first and the
          skip link keeps working as it did; before the footer, so the footer
          stays last in the landmarks and the tab order, and so the bar sits
          above it when a short viewport puts it in flow (research R13).
        */}
              <Player />

              <SiteFooter />

              {/* Outside the three things the expanded player makes inert. */}
              <Notifications />
            </PlayerProvider>
          </HistoryProvider>
        </NotesProvider>
      </SavedBooksProvider>
    </SessionProvider>
  )
}
