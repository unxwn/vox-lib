import type { ReactNode } from 'react'
import { WarningIcon } from '../components/icons'

type FormMessageProps = {
  /** The sentence; absent means there is nothing to say and nothing is drawn. */
  children?: ReactNode
  /** What the person can do about it, as secondary pills under the sentence. */
  actions?: ReactNode
}

/**
 * The one place a form says that the whole of it failed (021 R4, contracts/ui.md §3).
 * Always in the document and always `role="alert"`, so the region exists before
 * it has anything to say, as StatusRegion's rule asks; with nothing in it `:empty`
 * draws nothing and takes no space.
 */
export function FormMessage({ children, actions }: FormMessageProps) {
  const filled = children !== undefined && children !== null && children !== false

  return (
    <div className="form-message" role="alert">
      {filled && (
        <>
          <WarningIcon size={20} className="form-message__icon" />
          <p className="form-message__text">{children}</p>
          {actions !== undefined && <div className="form-message__actions">{actions}</div>}
        </>
      )}
    </div>
  )
}
