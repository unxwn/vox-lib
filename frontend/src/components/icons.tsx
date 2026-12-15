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

/**
 * The way back's glyph: the skip icons' curved arrow, without the number, with
 * the head pointing back. `direction="forward"` mirrors it for the way forward
 * (012 contracts/ui.md section 1).
 */
export function WayBackIcon({
  direction = 'back',
  className,
  ...props
}: StrokeIconProps & { direction?: 'back' | 'forward' }) {
  return (
    <StrokeIcon className={className} {...props}>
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

/** The gauge of the dock's speed item (011 contracts/ui.md). */
export function SpeedIcon(props: StrokeIconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M4 17a8 8 0 1 1 16 0" />
      <path d="M12 17l4-5" />
    </StrokeIcon>
  )
}

/** The dock's skip-step item: two sliders, one per direction (011 canvas). */
export function SkipStepIcon(props: StrokeIconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="8" cy="17" r="2" />
    </StrokeIcon>
  )
}

/** A sheet of paper with lines: the dock's «Нотатка» item and the notes tab's empty state. */
export function NoteIcon(props: StrokeIconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M5 4h10l4 4v12H5z" />
      <path d="M9 12h6M9 16h4" />
      <path d="M14 4v5h5" />
    </StrokeIcon>
  )
}

/** A clock face with its hand turned back: the history tab's empty state. */
export function HistoryIcon(props: StrokeIconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M4 12a8 8 0 1 0 2.4-5.7" />
      <path d="M4 4v4h4" />
      <path d="M12 8v4l3 2" />
    </StrokeIcon>
  )
}

/** A pencil, from the canvas's note cards: «Змінити нотатку». */
export function EditIcon(props: StrokeIconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M4 20h4L19 9l-4-4L4 16z" />
    </StrokeIcon>
  )
}

/** A bin, from the canvas's note cards: «Видалити нотатку». */
export function TrashIcon(props: StrokeIconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />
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

/** A horizontal stroke: «Менше» in the sleep timer's custom row. */
export function MinusIcon(props: StrokeIconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M5 12h14" />
    </StrokeIcon>
  )
}

/** A horizontal and a vertical stroke: «Більше» in the sleep timer's custom row. */
export function PlusIcon(props: StrokeIconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M5 12h14" />
      <path d="M12 5v14" />
    </StrokeIcon>
  )
}

/** Lucide "volume-2", the speaker and two waves, as 015 contracts/ui.md section 4 gives it. */
export function VolumeIcon(props: StrokeIconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M11 5 6 9H2v6h4l5 4z" />
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
      <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
    </StrokeIcon>
  )
}

/** Lucide "volume-x", the speaker and a cross, as 015 contracts/ui.md section 4 gives it. */
export function VolumeMutedIcon(props: StrokeIconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M11 5 6 9H2v6h4l5 4z" />
      <path d="m22 9-6 6" />
      <path d="m16 9 6 6" />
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

/** Lucide "info": marks a line of text as a tip rather than as content. */
export function InfoIcon(props: StrokeIconProps) {
  return (
    <StrokeIcon {...props}>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 16v-4" />
      <path d="M12 8h.01" />
    </StrokeIcon>
  )
}

/** Lucide "triangle-alert": marks a message that something did not go through, beside its words. */
export function WarningIcon(props: StrokeIconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" />
      <path d="M12 9v4" />
      <path d="M12 17h.01" />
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

/** The phone header's «Меню» button. */
export function MenuIcon(props: StrokeIconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M4 7h16M4 12h16M4 17h16" />
    </StrokeIcon>
  )
}

/** The navigation drawer's «Каталог»: four tiles. */
export function CatalogueIcon(props: StrokeIconProps) {
  return (
    <StrokeIcon {...props}>
      <rect x="4" y="4" width="7" height="7" rx="1.5" />
      <rect x="13" y="4" width="7" height="7" rx="1.5" />
      <rect x="4" y="13" width="7" height="7" rx="1.5" />
      <rect x="13" y="13" width="7" height="7" rx="1.5" />
    </StrokeIcon>
  )
}

/** The drawer's «Автори». */
export function AuthorsIcon(props: StrokeIconProps) {
  return (
    <StrokeIcon {...props}>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </StrokeIcon>
  )
}

/** The drawer's «Моя бібліотека»: three books on a shelf. */
export function LibraryIcon(props: StrokeIconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M5 4v16M10 4v16M15 5l4 15" />
    </StrokeIcon>
  )
}

/** The drawer's «Про проєкт». */
export function AboutIcon(props: StrokeIconProps) {
  return (
    <StrokeIcon {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v6M12 7.5v.5" />
    </StrokeIcon>
  )
}

/** The catalogue card's «Аудіо незабаром»: a clock, for audio that has not arrived. */
export function ClockIcon(props: StrokeIconProps) {
  return (
    <StrokeIcon {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </StrokeIcon>
  )
}

/** The drawer's «Написати нам». */
export function MailIcon(props: StrokeIconProps) {
  return (
    <StrokeIcon {...props}>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3 7l9 6 9-6" />
    </StrokeIcon>
  )
}

/** The drawer's «Повідомити про помилку». */
export function BugIcon(props: StrokeIconProps) {
  return (
    <StrokeIcon {...props}>
      <rect x="7" y="8" width="10" height="12" rx="5" />
      <path d="M12 8v12M4 13h3M17 13h3M5 7l3 2M19 7l-3 2M9 5l1 2M15 5l-1 2" />
    </StrokeIcon>
  )
}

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

/** 021: the password field's «Показати пароль», an eye. */
export function EyeIcon(props: StrokeIconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </StrokeIcon>
  )
}

/** 021: the same eye crossed out, for a password that is shown. */
export function EyeOffIcon(props: StrokeIconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M10.6 5.1A10.6 10.6 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.3 6.4A16.7 16.7 0 0 0 2 12s3.6 7 10 7a9.8 9.8 0 0 0 4.4-1" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2M3 3l18 18" />
    </StrokeIcon>
  )
}

/** 021: «Вийти», a door with an arrow leaving it. */
export function SignOutIcon(props: StrokeIconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5" />
      <path d="M16 8l4 4-4 4M20 12H9" />
    </StrokeIcon>
  )
}

/** 021: the mark of a letter that was sent, an open envelope. */
export function EnvelopeOpenIcon(props: StrokeIconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M3 10l9-6 9 6v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" />
      <path d="M3 10l9 6 9-6" />
    </StrokeIcon>
  )
}

/** 021: the mark of an empty list, an open book. */
export function BookOpenIcon(props: StrokeIconProps) {
  return (
    <StrokeIcon {...props}>
      <path d="M12 6c-2-1.5-4.5-2-8-2v14c3.5 0 6 .5 8 2 2-1.5 4.5-2 8-2V4c-3.5 0-6 .5-8 2z" />
      <path d="M12 6v14" />
    </StrokeIcon>
  )
}

/** 021: the mark of a place for a signed-in person, a head and shoulders. */
export function PersonIcon(props: StrokeIconProps) {
  return (
    <StrokeIcon {...props}>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 20c0-4 3.6-6 8-6s8 2 8 6" />
    </StrokeIcon>
  )
}
