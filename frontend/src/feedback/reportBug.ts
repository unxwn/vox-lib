/**
 * Where «Повідомити про помилку» leads from the page the person is on, so a bug
 * report can say where it happened. The path only, never the query: a search
 * term is nothing the owner needs and may be personal. On the feedback page
 * itself there is no "from" to report.
 *
 * Shared by the footer and the navigation drawer, which offer the same link.
 */
export function reportBugHref(pathname: string): string {
  // The build prerenders a page at "/books/" and the browser holds it at "/books",
  // and hydration does not repair an attribute that differs, so the two must agree.
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname

  return path === '/feedback'
    ? '/feedback?kind=bug'
    : `/feedback?kind=bug&from=${encodeURIComponent(path)}`
}
