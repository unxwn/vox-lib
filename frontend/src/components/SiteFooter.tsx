import { Link, useLocation } from 'react-router'
import { useSession } from '../account/useSession'
import { SITE_NAME } from '../brand'
import { reportBugHref } from '../feedback/reportBug'
import { CURRENT_VERSION } from '../changelog/releases'
import { Separated } from './Separated'

/**
 * The contentinfo landmark, on every page.
 *
 * It carries the one link nothing else on the site does: the licence the
 * typeface ships under. Fixel is distributed under the SIL Open Font License,
 * the licence file is served at /fonts/OFL.txt, and until now it was reachable
 * from nowhere at all — which is a licence obligation met by accident of the
 * file existing rather than on purpose (FR-003).
 *
 * It is also the site map (011 FR-025). The phone header's «Меню» is a link to
 * `#site-map` until scripts run and the drawer takes over, so without scripts
 * this list has to hold every destination the drawer does: the sections first,
 * then the links it always had. «Моя бібліотека» is there for a signed-in
 * person only. The drawer's account block is here too, «Увійти» and «Створити
 * обліковий запис», for anyone not known to be signed in: a person is not known
 * without scripts, which is also when the list is what they have, so the
 * prerendered page is the signed-out one.
 *
 * Under the sentence stands the site's version, a link to «Що нового». It reads
 * `CURRENT_VERSION` from `changelog/releases.ts`, the same list the page draws (025).
 */
export function SiteFooter() {
  const { pathname } = useLocation()
  const { session } = useSession()
  const reportBug = reportBugHref(pathname)

  return (
    <footer className="site-footer">
      <div className="site-footer__identity">
        {/*
          One sentence, and only what is true. What was here claimed who runs the
          library and what it costs, neither of which is mine to assert. Worded as
          the canvas words it (006 FR-039).
        */}
        <p className="site-footer__about">{SITE_NAME}, бібліотека українських аудіокниг</p>
        <p className="site-footer__version">
          <Link to="/whats-new">
            <Separated pieces={[`Версія ${CURRENT_VERSION}`, 'Що нового']} />
          </Link>
        </p>
      </div>
      <nav id="site-map" className="site-footer__links" aria-label="Додаткові посилання">
        <ul>
          <li>
            <Link to="/books">Каталог</Link>
          </li>
          <li>
            <Link to="/authors">Автори</Link>
          </li>
          {/* Fades in (020 R8). The signed-out pair below is in the prerendered
              document, so it must not: an animation also runs on a first paint. */}
          {session.state === 'signedIn' && (
            <li className="arrives">
              <Link to="/library">Моя бібліотека</Link>
            </li>
          )}
          <li>
            <Link to="/about">Про проєкт</Link>
          </li>
          <li>
            <Link to="/feedback">Написати нам</Link>
          </li>
          <li>
            <Link to={reportBug}>Повідомити про помилку</Link>
          </li>
          {session.state !== 'signedIn' && (
            <>
              <li>
                <Link to="/sign-in">Увійти</Link>
              </li>
              <li>
                <Link to="/register">Створити обліковий запис</Link>
              </li>
            </>
          )}
          <li>
            {/*
              A plain anchor, not a Link: the licence is a static file the build
              copies, not a route, and asking the router to navigate to it would
              land on the not-found page.
            */}
            <a href="/fonts/OFL.txt">Ліцензія шрифту Fixel</a>
          </li>
        </ul>
      </nav>
    </footer>
  )
}
