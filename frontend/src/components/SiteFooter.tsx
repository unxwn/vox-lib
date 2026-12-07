import { Link, useLocation } from 'react-router'
import { SITE_NAME } from '../brand'

/**
 * The contentinfo landmark, on every page.
 *
 * It carries the one link nothing else on the site does: the licence the
 * typeface ships under. Fixel is distributed under the SIL Open Font License,
 * the licence file is served at /fonts/OFL.txt, and until now it was reachable
 * from nowhere at all — which is a licence obligation met by accident of the
 * file existing rather than on purpose (FR-003).
 */
export function SiteFooter() {
  // The page the person is on, so a bug report can say where it happened. Not
  // the query: a search term is nothing the owner needs and may be personal.
  const { pathname } = useLocation()
  const reportBug =
    pathname === '/feedback'
      ? '/feedback?kind=bug'
      : `/feedback?kind=bug&from=${encodeURIComponent(pathname)}`

  return (
    <footer className="site-footer">
      {/*
        One sentence, and only what is true. What was here claimed who runs the
        library and what it costs, neither of which is mine to assert. Worded as
        the canvas words it (006 FR-039).
      */}
      <p className="site-footer__about">{SITE_NAME}, бібліотека українських аудіокниг</p>
      <nav className="site-footer__links" aria-label="Додаткові посилання">
        <ul>
          <li>
            <Link to="/about">Про проєкт</Link>
          </li>
          <li>
            <Link to="/feedback">Написати нам</Link>
          </li>
          <li>
            <Link to={reportBug}>Повідомити про помилку</Link>
          </li>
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
