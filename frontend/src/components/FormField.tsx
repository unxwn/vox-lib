import { useId, useState, type FocusEvent, type ReactNode, type Ref } from 'react'
import { EyeIcon, EyeOffIcon, WarningIcon } from './icons'

type FormFieldProps = {
  label: string
  type: 'email' | 'password' | 'text'
  name: string
  value: string
  onChange: (value: string) => void
  /** Leaving the field, for the checks an account form makes then (021 R3). */
  onBlur?: (event: FocusEvent) => void
  /**
   * The conventional token for this field, so a password manager fills it and
   * offers to save the result. FR-032.
   */
  autoComplete: string
  /** Why this field was rejected, in Ukrainian. Absent means it was not. */
  error?: string
  /** Read before the field is filled in, such as the password requirements. */
  hint?: ReactNode
  required?: boolean
  maxLength?: number
  autoFocus?: boolean
  /** A `<textarea>` of this many rows in place of the single-line input. */
  multiline?: boolean
  rows?: number
  /**
   * 021 R3: a password field offers «Показати пароль» inside its end. The route
   * owns `revealed` when it has to hide the password again at a submit; without
   * `revealed` and `onReveal` the field holds the state itself.
   */
  reveal?: boolean
  revealed?: boolean
  onReveal?: (revealed: boolean) => void
  /** 021 R3: the password rule, drawn between the hint and the control and described after both. */
  rule?: ReactNode
  /** For a page that has to move focus to this control, as to the first rejected one. */
  inputRef?: Ref<HTMLInputElement | HTMLTextAreaElement>
}

/**
 * One labelled control, wired so that a screen reader user learns which field to
 * correct without hunting.
 *
 * The three attributes that do that work are `aria-invalid` on the rejected
 * control, `aria-describedby` pointing at the message and the hint, and the
 * message living next to the field rather than in a summary somewhere else.
 * FR-031 is a property of this file, so every screen gets it by using this
 * rather than by remembering to.
 */
export function FormField({
  label,
  type,
  name,
  value,
  onChange,
  onBlur,
  autoComplete,
  error,
  hint,
  required = true,
  maxLength,
  autoFocus = false,
  multiline = false,
  rows,
  inputRef,
  reveal = false,
  revealed,
  onReveal,
  rule,
}: FormFieldProps) {
  const id = useId()
  const errorId = `${id}-error`
  const hintId = `${id}-hint`
  const ruleId = `${id}-rule`
  const [shown, setShown] = useState(false)
  const isShown = revealed ?? shown
  const inputType = reveal && isShown ? 'text' : type

  // Order matters to a screen reader: it reads the description in the order
  // given, and the reason a field was rejected is the more urgent of the two.
  const describedBy =
    [
      error !== undefined ? errorId : null,
      hint !== undefined ? hintId : null,
      rule !== undefined ? ruleId : null,
    ]
      .filter((value) => value !== null)
      .join(' ') || undefined

  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>
        {label}
      </label>

      {hint !== undefined && (
        <div className="field__hint" id={hintId}>
          {hint}
        </div>
      )}

      {rule !== undefined && (
        <div className="field__rule" id={ruleId}>
          {rule}
        </div>
      )}

      {multiline ? (
        <textarea
          className="field__input"
          id={id}
          name={name}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
          autoComplete={autoComplete}
          aria-invalid={error !== undefined}
          aria-describedby={describedBy}
          required={required}
          maxLength={maxLength}
          autoFocus={autoFocus}
          rows={rows}
          ref={inputRef as Ref<HTMLTextAreaElement>}
        />
      ) : (
        <div className={reveal ? 'field__control' : undefined} data-reveal={reveal || undefined}>
          <input
            className="field__input"
            id={id}
            name={name}
            type={inputType}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            onBlur={onBlur}
            autoComplete={autoComplete}
            aria-invalid={error !== undefined}
            aria-describedby={describedBy}
            required={required}
            maxLength={maxLength}
            autoFocus={autoFocus}
            ref={inputRef as Ref<HTMLInputElement>}
          />
          {reveal && (
            <button
              type="button"
              className="field__reveal"
              aria-label="Показати пароль"
              aria-pressed={isShown}
              onClick={() => {
                setShown(!isShown)
                onReveal?.(!isShown)
              }}
            >
              {isShown ? <EyeOffIcon size={20} /> : <EyeIcon size={20} />}
            </button>
          )}
        </div>
      )}

      {error !== undefined && (
        <p className="field__error" id={errorId}>
          <WarningIcon size={16} />
          <span>{error}</span>
        </p>
      )}
    </div>
  )
}
