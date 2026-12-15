import type { ReactNode, Ref } from 'react'

type AccountScreenProps = {
  /** The page's `h1`. Absent when `children` is an `Outcome`, which carries its own. */
  heading?: string
  headingRef?: Ref<HTMLHeadingElement>
  intro?: ReactNode
  /** The form, or the outcome. */
  children: ReactNode
  /** The ways onward, under a rule: a line of text and its link or button. */
  after?: ReactNode
  /** Beside the card from 64em, after it below. Its own `aria-labelledby` is its content's. */
  aside?: ReactNode
  /** A wider card, for the feedback form. */
  wide?: boolean
}

/**
 * The card of every account screen (021 R1, contracts/ui.md §1): one width, one
 * fill, one place for the heading, the intro, the form and the ways onward. The
 * route keeps its own state machine and hands its words to this.
 */
export function AccountScreen({
  heading,
  headingRef,
  intro,
  children,
  after,
  aside,
  wide = false,
}: AccountScreenProps) {
  return (
    <div className={`account-screen${wide ? ' account-screen--wide' : ''}`}>
      <div className="account-screen__card">
        {heading !== undefined && (
          <h1 className="account-screen__heading" tabIndex={-1} ref={headingRef}>
            {heading}
          </h1>
        )}

        {intro !== undefined && <p className="account-screen__intro">{intro}</p>}

        {children}

        {after !== undefined && <div className="account-screen__after">{after}</div>}
      </div>

      {aside}
    </div>
  )
}
