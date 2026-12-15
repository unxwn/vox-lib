import '../styles/account.css'
import type { ReactNode } from 'react'
import { Mark, type MarkKind } from '../account/Outcome'

type StatePanelProps = {
  mark: Extract<MarkKind, 'empty' | 'problem' | 'account' | 'search' | 'history' | 'note'>
  title: string
  /** `h2` inside a page that has its own `h1`; `h3` under a section's own `h2`; `h1` when the panel is the page. */
  titleLevel?: 1 | 2 | 3
  children?: ReactNode
  /** The ways onward: links and buttons, in a wrapping row. */
  actions?: ReactNode
  /** Passed to the sentence's wrapper, so `ErrorState`'s `alert` survives. */
  role?: 'alert' | 'status'
}

/**
 * An empty, failed or signed-out region (021 R1, contracts/ui.md §14): the mark, a
 * title, the sentences and the way onward, in one card of one shape, so the next
 * state cannot drift from the rest.
 */
export function StatePanel({
  mark,
  title,
  titleLevel = 2,
  children,
  actions,
  role,
}: StatePanelProps) {
  const Title = titleLevel === 1 ? 'h1' : titleLevel === 3 ? 'h3' : 'h2'

  return (
    <div className={`state state--${mark === 'problem' ? 'error' : 'empty'}`}>
      <Mark kind={mark} />
      <div className="state__body" role={role}>
        <Title className="state__title" tabIndex={titleLevel === 1 ? -1 : undefined}>
          {title}
        </Title>
        {children}
      </div>
      {actions !== undefined && <div className="state__actions">{actions}</div>}
    </div>
  )
}
