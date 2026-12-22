import {
  type LinksFunction,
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
import { SiteMessage } from './components/SiteMessage'
import { SiteFooter } from './components/SiteFooter'
import { SiteHeader } from './components/SiteHeader'
import { SavedBooksProvider } from './library/SavedBooksProvider'
import { LibraryRemovalsProvider } from './library/LibraryRemovals'
import { HistoryProvider } from './history/HistoryProvider'
import { NotesProvider } from './notes/NotesProvider'
import { Player } from './player/Player'
import { PlayerProvider } from './player/PlayerProvider'
import { PendingPage } from './loading/frames'
import { NavigationProgress } from './loading/NavigationProgress'
import { WaitingProvider } from './loading/WaitingProvider'
import { useHydrated } from './useHydrated'

// tokens.css first: base.css reads every value it sets from it. Imported here
// rather than per route so that every page, and every prerendered document,
// receives both.
import './styles/tokens.css'
import './styles/base.css'
import './styles/ground.css'
import './styles/shell.css'
import './styles/player.css'
import './styles/toast.css'
import './styles/loading.css'

/**
 * The two typefaces, requested with the document and not when the stylesheet has
 * been parsed (020 R11): both are used on the first screen of every page, and the
 * later their request starts the later the text swaps from the fallback face, which
 * can rewrap a line. A preload with `crossOrigin` because fonts are always fetched
 * in CORS mode, and without it the preloaded copy is not the one the page uses.
 */
export const links: LinksFunction = () => [
  {
    rel: 'preload',
    href: '/fonts/fixel-text.woff2',
    as: 'font',
    type: 'font/woff2',
    crossOrigin: 'anonymous',
  },
  {
    rel: 'preload',
    href: '/fonts/fixel-display.woff2',
    as: 'font',
    type: 'font/woff2',
    crossOrigin: 'anonymous',
  },
]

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
        {/*
          Here and not in `Shell`: React Router renders `<Layout><HydrateFallback /></Layout>` and
          then `<Layout><Root /></Layout>`, so `Layout` persists across that swap and everything
          below it is a new tree. The waiting region stands here so it is one node for the whole
          wait and a reader is not told the same words twice (020 R2). Its region is the last
          child before the scroll restoration, outside the banner, `main`, the player, the footer
          and the toasts, so the expanded player never makes it inert.
        */}
        <WaitingProvider>{children}</WaitingProvider>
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
function Shell({
  children,
  fullWidth: forced,
}: {
  children: React.ReactNode
  fullWidth?: boolean
}) {
  const { pathname } = useLocation()
  const matches = useMatches()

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
  const fullWidth =
    forced ??
    matches.some((match) => {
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
        {/* Owns the undo offer of a removal from the library page, so it outlives the page (023). */}
        <LibraryRemovalsProvider>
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
                {/* Before the banner: a fixed bar, so only its place in the order matters. */}
                <NavigationProgress />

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
                  <div className={fullWidth ? 'page-column page-column--full' : 'page-column'}>
                    {!fullWidth && <Breadcrumbs trail={breadcrumbsFor(pathname, title)} />}
                    {children}
                  </div>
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
                <SiteMessage />
              </PlayerProvider>
            </HistoryProvider>
          </NotesProvider>
        </LibraryRemovalsProvider>
      </SavedBooksProvider>
    </SessionProvider>
  )
}

export default function Root() {
  return (
    <Shell>
      <Outlet />
    </Shell>
  )
}

/**
 * A failure in the shell itself, which no route's boundary can catch (021 R13). Plain
 * HTML with the same words as `RouteError`: nothing here may depend on a provider, a
 * stylesheet's component or a router link, because any of them may be what broke.
 */
export function ErrorBoundary() {
  return (
    <div className="state state--error">
      <h1 className="state__title">Щось пішло не так</h1>
      <p>Сторінка не відкрилася через помилку на нашому боці. Спробуйте оновити її.</p>
      <p>
        <a href="/">На головну</a>
      </p>
    </div>
  )
}

/**
 * Drawn while a route's `clientLoader` runs on a first load: the same shell, and in
 * the page's place the frame of the page that is coming (020 R5). It is the root's
 * and not the route's because the single page document, which serves every address
 * the build did not prerender, hydrates in SPA mode, where a route's own fallback is
 * ignored and the root's is used. The shell is drawn twice, here and then by `Root`
 * once the read answers, so nothing in it may depend on state that must survive the
 * swap, apart from what lives above `Shell` (the waiting region, in `Layout`) or at
 * module level (the session's settled answer, which `SessionProvider` starts from, so
 * the banner does not blank for a frame).
 */
export function HydrateFallback() {
  const hydrated = useHydrated()
  const matches = useMatches()

  // Nothing while the document is being hydrated: the single page document is one file
  // for every address, drawn for none of them in particular, so what it holds must stay
  // what it is today and the frame follows the first client render (020 R15.1).
  if (!hydrated) {
    return null
  }

  // The route's module, and so its `handle`, is not loaded yet, so the band of a book
  // is asked for by name: its trail is the band's, and the column is the full width.
  return (
    <Shell fullWidth={matches.at(-1)?.id === 'routes/book'}>
      <PendingPage />
    </Shell>
  )
}
