import type { ReactNode, Ref } from 'react'
import {
  BookOpenIcon,
  CheckIcon,
  EnvelopeOpenIcon,
  HistoryIcon,
  InfoIcon,
  NoteIcon,
  PersonIcon,
  SearchIcon,
  WarningIcon,
} from '../components/icons'

export type MarkKind =
  | 'success'
  | 'mail'
  | 'info'
  | 'problem'
  | 'working'
  | 'empty'
  | 'account'
  | 'search'
  | 'history'
  | 'note'

/**
 * The round mark of an outcome or a state (021 R2): decoration, drawn as inline SVG,
 * `aria-hidden` and holding no text node, so axe has nothing to measure in it. The
 * shape of the icon says the kind and the heading says it in words. `working` is a
 * still arc of a ring: 021 adds no motion.
 */
export function Mark({ kind }: { kind: MarkKind }) {
  return (
    <span className={`mark mark--${kind}`} aria-hidden="true">
      {kind === 'success' && <CheckIcon size={28} />}
      {kind === 'mail' && <EnvelopeOpenIcon size={28} />}
      {kind === 'info' && <InfoIcon size={28} />}
      {kind === 'problem' && <WarningIcon size={28} />}
      {kind === 'empty' && <BookOpenIcon size={28} />}
      {kind === 'account' && <PersonIcon size={28} />}
      {kind === 'search' && <SearchIcon size={28} />}
      {kind === 'history' && <HistoryIcon size={28} />}
      {kind === 'note' && <NoteIcon size={28} />}
      {kind === 'working' && (
        <svg width="28" height="28" viewBox="0 0 24 24" focusable="false">
          <path
            d="M12 3a9 9 0 1 1-9 9"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </svg>
      )}
    </span>
  )
}

type OutcomeProps = {
  mark: 'success' | 'mail' | 'info' | 'problem' | 'working'
  heading: string
  headingRef?: Ref<HTMLHeadingElement>
  /** `h1` unless the outcome sits in a page that has its own. */
  headingLevel?: 1 | 2
  children?: ReactNode
  /** The one thing to do next: a link or a button, full width. */
  primary?: ReactNode
  /** The other ways onward, each its own line. */
  secondary?: ReactNode
}

/**
 * A screen's result (021 R1, contracts/ui.md §8): the mark, the heading, up to two
 * short paragraphs, one primary action and the secondary links.
 */
export function Outcome({
  mark,
  heading,
  headingRef,
  headingLevel = 1,
  children,
  primary,
  secondary,
}: OutcomeProps) {
  const Heading = headingLevel === 1 ? 'h1' : 'h2'

  return (
    <div className="outcome">
      <Mark kind={mark} />
      <Heading className="outcome__heading" tabIndex={-1} ref={headingRef}>
        {heading}
      </Heading>
      {children !== undefined && <div className="outcome__text">{children}</div>}
      {primary !== undefined && <div className="outcome__primary">{primary}</div>}
      {secondary !== undefined && <div className="outcome__secondary">{secondary}</div>}
    </div>
  )
}
