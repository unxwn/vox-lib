import { useEffect, type ReactNode, type RefObject } from 'react'
import { useLocation, useNavigationType } from 'react-router'
import { LibraryNav } from './LibraryNav'

/**
 * What the three views of the library share (021 R10): the page's `h1`, which takes
 * focus only on PUSH as the catalogue and the book page do, and the bar of views
 * under it. A first load, back and forward have not moved anything, and a list
 * arriving later never moves focus.
 */
export function LibraryFrame({
  headingRef,
  children,
}: {
  headingRef: RefObject<HTMLHeadingElement | null>
  children: ReactNode
}) {
  const navigationType = useNavigationType()
  const location = useLocation()

  useEffect(() => {
    if (navigationType === 'PUSH') {
      headingRef.current?.focus()
    }
  }, [navigationType, location.key, headingRef])

  return (
    <div className="catalogue catalogue--cards library">
      <h1 ref={headingRef} tabIndex={-1} className="catalogue__heading">
        Моя бібліотека
      </h1>

      <LibraryNav />

      {children}
    </div>
  )
}
