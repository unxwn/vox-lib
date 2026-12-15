import { useRef } from 'react'
import { SITE_NAME } from '../brand'
import { LibraryFrame } from '../library/LibraryFrame'
import { AllNotes } from '../notes/AllNotes'
import '../styles/catalogue.css'

export function meta() {
  return [
    { title: `Мої нотатки · Моя бібліотека · ${SITE_NAME}` },
    { name: 'robots', content: 'noindex, nofollow' },
  ]
}

/** The person's notes, grouped by book, the book changed last first (021 FR-027). */
export default function LibraryNotesRoute() {
  const headingRef = useRef<HTMLHeadingElement>(null)

  return (
    <LibraryFrame headingRef={headingRef}>
      <AllNotes onRetried={() => headingRef.current?.focus()} />
    </LibraryFrame>
  )
}
