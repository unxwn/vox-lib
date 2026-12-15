import { useEffect } from 'react'
import { Link, useLocation } from 'react-router'
import { SITE_NAME } from '../brand'
import { reportBugHref } from '../feedback/reportBug'
import { focusMainHeading } from './focusMainHeading'
import { StatePanel } from './StatePanel'
import '../styles/catalogue.css'

/**
 * The page's body when something threw while it was drawn (021 FR-039, contracts/ui.md
 * section 14). The shell around it is the root's and is still there, so the person has
 * the banner and the footer and is not left with a blank page. Focus goes to the
 * heading, as a navigation's does, because the page they asked for did not arrive.
 */
export function RouteError({ error }: { error: unknown }) {
  const { pathname } = useLocation()

  useEffect(() => {
    // Kept for whoever opens the console: nothing else records it.
    console.error(error)
    focusMainHeading()
  }, [error])

  return (
    <div className="page-state">
      <title>{`Щось пішло не так · ${SITE_NAME}`}</title>
      <StatePanel
        mark="problem"
        title="Щось пішло не так"
        titleLevel={1}
        actions={
          <>
            <button
              type="button"
              className="account-primary"
              onClick={() => window.location.reload()}
            >
              Оновити сторінку
            </button>
            <Link className="account-secondary" to="/">
              На головну
            </Link>
            <Link className="account-link" to={reportBugHref(pathname)}>
              Повідомити про помилку
            </Link>
          </>
        }
      >
        <p>Сторінка не відкрилася через помилку на нашому боці. Спробуйте оновити її.</p>
      </StatePanel>
    </div>
  )
}
