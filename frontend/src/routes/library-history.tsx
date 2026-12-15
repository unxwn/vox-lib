import { useRef } from 'react'
import { SITE_NAME } from '../brand'
import { AllHistory } from '../history/AllHistory'
import { LibraryFrame } from '../library/LibraryFrame'
import '../styles/catalogue.css'

export function meta() {
  // Personal, like the library itself: never indexed (021 contracts/ui.md §11).
  return [
    { title: `Історія прослуховування · Моя бібліотека · ${SITE_NAME}` },
    { name: 'robots', content: 'noindex, nofollow' },
  ]
}

/** What the person heard, across every book, newest first (021 FR-026). */
export default function LibraryHistoryRoute() {
  const headingRef = useRef<HTMLHeadingElement>(null)

  return (
    <LibraryFrame headingRef={headingRef}>
      <AllHistory onRetried={() => headingRef.current?.focus()} />
    </LibraryFrame>
  )
}
