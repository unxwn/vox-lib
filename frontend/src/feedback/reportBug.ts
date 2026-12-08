/**
 * Where «Повідомити про помилку» leads from the page the person is on, so a bug
 * report can say where it happened. The path only, never the query: a search
 * term is nothing the owner needs and may be personal. On the feedback page
 * itself there is no "from" to report.
 *
 * Shared by the footer and the navigation drawer, which offer the same link.
 */
export function reportBugHref(pathname: string): string {
  return pathname === '/feedback'
    ? '/feedback?kind=bug'
    : `/feedback?kind=bug&from=${encodeURIComponent(pathname)}`
}
