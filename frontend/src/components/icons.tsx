/**
 * Every icon the site and the player draw, one component each, with the path
 * data copied verbatim from specs/006-site-redesign/contracts/icons.md. That
 * file is the canvas for this purpose (FR-020): an icon is checked against it
 * and nothing else, so a path here is never redrawn by eye.
 *
 * All of them are inline SVG, `aria-hidden` and unfocusable, because the
 * control holding an icon carries the name; an icon that also had one would be
 * read twice. All of them draw in `currentColor`, so forced colours repaint
 * them with the control's text instead of leaving an author colour that may
 * have vanished.
 *
 * `size` sets the drawn size in CSS pixels. A stylesheet rule on the class
 * still wins over it, which is how the player sizes its icons per view; the
 * path data never changes with the size.
 */

type IconProps = {
  size?: number
  className?: string
}

type StrokeIconProps = IconProps & {
  strokeWidth?: number
}

function FilledIcon({ size = 24, className, children }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      fill="currentColor"
    >
      {children}
    </svg>
  )
}

function StrokeIcon({
  size = 24,
  strokeWidth = 2,
  className,
  children,
}: StrokeIconProps & { children: React.ReactNode }) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  )
}

// --- Player ----------------------------------------------------------------

export function PlayIcon(props: IconProps) {
  return (
    <FilledIcon {...props}>
      <path d="M7 4.5v15l12.5-7.5z" />
    </FilledIcon>
  )
}

export function PauseIcon(props: IconProps) {
  return (
    <FilledIcon {...props}>
      <rect x="6" y="5" width="4" height="14" rx="1" />
      <rect x="14" y="5" width="4" height="14" rx="1" />
    </FilledIcon>
  )
}

export function PreviousChapterIcon(props: IconProps) {
  return (
    <FilledIcon {...props}>
      <path d="M6 5h2v14H6zM20 5v14L9 12z" />
    </FilledIcon>
  )
}

export function NextChapterIcon(props: IconProps) {
  return (
    <FilledIcon {...props}>
      <path d="M16 5h2v14h-2zM4 5v14l11-7z" />
    </FilledIcon>
  )
}

type SkipIconProps = StrokeIconProps & {
  direction: 'back' | 'forward'
  /** The interval the button jumps by, drawn inside the arrow: 5, 10, 15 or 30. */
  seconds: number
}

/**
 * The skip arrows, style A. The number is real `<text>` rather than outlines,
 * so it is set in the page's own Fixel face; that only works because the SVG is
 * inline, as an SVG referenced as an image cannot reach the page's webfonts
 * (CLAUDE.md). `.skip-icon__number` in base.css sets the face and weight.
 */
export function SkipIcon({ direction, seconds, className, ...props }: SkipIconProps) {
  return (
    <StrokeIcon className={className ? `skip-icon ${className}` : 'skip-icon'} {...props}>
      {direction === 'back' ? (
        <>
          <path d="M3 12a9 9 0 1 0 3-6.7" />
          <path d="M3 4v5h5" />
        </>
      ) : (
        <>
          <path d="M21 12a9 9 0 1 1-3-6.7" />
          <path d="M21 4v5h-5" />
        </>
      )}
      <text
        x="12"
        y="15.5"
        textAnchor="middle"
        fontSize="7"
        fill="currentColor"
        stroke="none"
        className="skip-icon__number"
      >
        {seconds}
      </text>
    </StrokeIcon>
  )
}

export function ExpandIcon(props: StrokeIconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M6 15l6-6 6 6" />
    </StrokeIcon>
  )
}

export function CollapseIcon(props: StrokeIconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M6 9l6 6 6-6" />
    </StrokeIcon>
  )
}

/** Beside the speed control, which stays a native select (FR-024). */
export function SpeedIcon(props: StrokeIconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M4 17a8 8 0 1 1 16 0" />
      <path d="M12 17l4-5" />
    </StrokeIcon>
  )
}

/** Lucide "settings", as the canvas draws it. */
export function SettingsIcon(props: StrokeIconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
      <circle cx="12" cy="12" r="3" />
    </StrokeIcon>
  )
}

export function CloseIcon(props: StrokeIconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </StrokeIcon>
  )
}

/** The canvas's own moon, for the sleep timer (009 contracts/ui.md section 5). */
export function MoonIcon(props: StrokeIconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />
    </StrokeIcon>
  )
}

/** Lucide "check", the family the settings icon comes from: marks the chosen menu item. */
export function CheckIcon(props: StrokeIconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M20 6 9 17l-5-5" />
    </StrokeIcon>
  )
}

export function ChapterListIcon(props: StrokeIconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M9 6h11M9 12h11M9 18h11" />
      <circle cx="4.5" cy="6" r="1" fill="currentColor" />
      <circle cx="4.5" cy="12" r="1" fill="currentColor" />
      <circle cx="4.5" cy="18" r="1" fill="currentColor" />
    </StrokeIcon>
  )
}

// --- Site ------------------------------------------------------------------

export function SearchIcon(props: StrokeIconProps) {
  return (
    <StrokeIcon {...props}>
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.5-3.5" />
    </StrokeIcon>
  )
}

export function PaginationPreviousIcon(props: StrokeIconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M15 6l-6 6 6 6" />
    </StrokeIcon>
  )
}

export function PaginationNextIcon(props: StrokeIconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M9 6l6 6-6 6" />
    </StrokeIcon>
  )
}

/** In the «Можна слухати» mark on a book card. */
export function PlaySmallIcon(props: IconProps) {
  return (
    <FilledIcon {...props}>
      <path d="M8 5v14l11-7z" />
    </FilledIcon>
  )
}

/**
 * On a chapter row's button and the hero's listen button. The canvas draws it
 * with the same path as the player's Play, so it is that component under the
 * name the contract gives it, rather than a second copy that could drift.
 */
export const ChapterPlayIcon = PlayIcon

/**
 * The «Зберегти» toggle's bookmark (008 ui section 1). Outline when the book is
 * not saved, filled when it is: the state is drawn by shape, with `currentColor`
 * on the path, so it survives forced colours where a colour alone would not.
 */
export function BookmarkIcon({ filled = false, ...props }: StrokeIconProps & { filled?: boolean }) {
  return (
    <StrokeIcon {...props}>
      <path d="M6 4h12v17l-6-4-6 4z" fill={filled ? 'currentColor' : undefined} />
    </StrokeIcon>
  )
}
