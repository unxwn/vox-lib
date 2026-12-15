import { isRouteErrorResponse, Outlet, useRouteError } from 'react-router'
import { RouteError } from '../components/RouteError'
import { NotFound } from './not-found'

/**
 * The layout every route sits in (021 R13). It draws nothing of its own and changes no
 * address: its job is the `ErrorBoundary` below. React Router 8 replaces the root
 * component, which is the shell, with the root's own boundary, so a boundary that
 * should keep the banner and the footer has to sit below the shell, here.
 */
export default function Page() {
  return <Outlet />
}

export function ErrorBoundary() {
  const error = useRouteError()

  // A page that answered 404 is a page that is not there, not one that broke.
  if (isRouteErrorResponse(error) && error.status === 404) {
    return <NotFound />
  }

  return <RouteError error={error} />
}
