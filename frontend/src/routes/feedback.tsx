import { useEffect, useId, useRef, useState } from 'react'
import { Link, useLocation, useNavigationType, useSearchParams } from 'react-router'
import { AccountScreen } from '../account/AccountScreen'
import { FormMessage } from '../account/FormMessage'
import { Outcome } from '../account/Outcome'
import { CheckIcon } from '../components/icons'
import { FormField } from '../components/FormField'
import { StatusRegion } from '../components/StatusRegion'
import { PendingButton, usePendingAction } from '../loading/PendingButton'
import { sendFeedback } from '../api/feedback'
import { useFocusOnChange } from '../account/useFocusOnChange'
import { useSession } from '../account/useSession'
import {
  EMPTY_DRAFT,
  FIELDS_OF,
  KINDS,
  check,
  readPrefill,
  toRequest,
  type Draft,
  type DraftField,
  type Errors,
  type Kind,
} from '../feedback/draft'
import { SITE_NAME } from '../brand'
import '../styles/account.css'
import '../styles/feedback.css'

export function meta() {
  return [
    { title: `Напишіть нам · ${SITE_NAME}` },
    // FR-025. Not prerendered and not in the sitemap, so no document for it is
    // emitted; this covers a crawler that reaches it through the single-page
    // fallback, as for the account screens.
    { name: 'robots', content: 'noindex, nofollow' },
  ]
}

type Phase = 'editing' | 'sent'

/** What the confirmation says about what was sent. */
type Sent = { kind?: Kind; bookTitle?: string; replyEmail?: string }

const SENT_SENTENCE: Record<Kind, (title?: string) => string> = {
  idea: () => 'Ми отримали вашу ідею.',
  book: (title) => `Ми записали ваше побажання: „${title ?? ''}“.`,
  bug: () => 'Ми отримали вашу скаргу й розберемося.',
}

const FAILED =
  'Не вдалося надіслати повідомлення. Перевірте з’єднання та спробуйте ще раз. Ваш текст залишився у формі.'

type Control = HTMLInputElement | HTMLTextAreaElement

export default function FeedbackRoute() {
  const navigationType = useNavigationType()
  const location = useLocation()
  const [parameters] = useSearchParams()
  const { session } = useSession()

  const [draft, setDraft] = useState<Draft>(() => ({ ...EMPTY_DRAFT, ...readPrefill(parameters) }))
  const [errors, setErrors] = useState<Errors>({})
  const [phase, setPhase] = useState<Phase>('editing')
  const [failure, setFailure] = useState<string>()
  const [sent, setSent] = useState<Sent>({})

  // Counters that ask for focus to move once the next render has landed. A
  // counter rather than a flag, so asking twice in a row still fires.
  const [focusFirstError, setFocusFirstError] = useState(0)
  const [focusSend, setFocusSend] = useState(0)
  const [focusHeading, setFocusHeading] = useState(0)

  const heading = useRef<HTMLHeadingElement>(null)
  const sendButton = useRef<HTMLButtonElement>(null)

  // The hidden field is read from the element when sending and not from state,
  // so a script that sets `.value` directly is caught as well as one that types
  // (FR-026).
  const extra = useRef<HTMLInputElement>(null)
  const extraId = useId()
  const kindDescription = useId()
  const controls = useRef<Partial<Record<DraftField, Control | null>>>({})

  // Its guard is set before the request starts, because the button's state only
  // changes once the next render lands, and a second activation can arrive before
  // that (FR-010).
  const action = usePendingAction()

  // Whether the person has typed in or cleared the reply field. Until then the
  // account address may be put there, and never again after, so a field they
  // cleared stays cleared when the session resolves (FR-009).
  const replyTouched = useRef(false)

  // The account address this page put in the field, so that signing out can
  // take it out again, and only while it is still what is there.
  const autofilled = useRef<string>(undefined)

  const confirmation = useFocusOnChange<HTMLHeadingElement>(phase === 'sent')

  // FR-033. Only on PUSH, a link followed inside the application: a reload or
  // a step back has not moved anything, and the footer persists across routes,
  // so without this a person who followed its link would still be focused on it.
  useEffect(() => {
    if (navigationType === 'PUSH') {
      heading.current?.focus()
    }
  }, [navigationType, location.key])

  // A link followed while already on this page (the footer's «Повідомити про
  // помилку») changes the address and not the component, so the draft is not
  // rebuilt: apply what the new address asks for on top of it (FR-032). From
  // the confirmation it opens a fresh form, as «Написати ще одне повідомлення»
  // does, and what was showing for the kind it replaces goes with it.
  const arrivedBy = useRef(location.key)
  useEffect(() => {
    if (arrivedBy.current !== location.key) {
      arrivedBy.current = location.key

      if (phase === 'sent') {
        startAgain(readPrefill(parameters))
        return
      }

      // A new address is an external change, which is what an effect is for.
      // oxlint-disable-next-line react-hooks/set-state-in-effect
      setDraft((current) => ({ ...current, ...readPrefill(parameters) }))
      setErrors({})
      setFailure(undefined)
    }
    // Only on a new arrival: `phase` and the session are read as they stand then.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key, parameters])

  // FR-009. Neither moves focus nor announces: it only fills a field. Signing
  // out takes the address out again if the person never touched the field.
  useEffect(() => {
    if (session.state === 'signedIn' && !replyTouched.current) {
      autofilled.current = session.email
      setDraft((current) => ({ ...current, replyEmail: session.email }))
    } else if (session.state === 'anonymous' && autofilled.current !== undefined) {
      const filled = autofilled.current
      autofilled.current = undefined
      setDraft((current) =>
        current.replyEmail === filled && !replyTouched.current
          ? { ...current, replyEmail: '' }
          : current,
      )
    }
  }, [session])

  useEffect(() => {
    if (focusFirstError === 0) {
      return
    }

    const first = [...FIELDS_OF[draft.kind], 'replyEmail' as const].find(
      (field) => errors[field] !== undefined,
    )

    if (first !== undefined) {
      controls.current[first]?.focus()
    }
    // Only when asked: typing changes `errors` no more than it changes `draft`.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [focusFirstError])

  useEffect(() => {
    if (focusSend > 0) {
      sendButton.current?.focus()
    }
  }, [focusSend])

  useEffect(() => {
    if (focusHeading > 0) {
      heading.current?.focus()
    }
  }, [focusHeading])

  function change(field: DraftField, value: string) {
    if (field === 'replyEmail') {
      replyTouched.current = true
    }

    setDraft((current) => ({ ...current, [field]: value }))
  }

  function chooseKind(kind: Kind) {
    setDraft((current) => ({ ...current, kind }))
    // The errors belong to the fields of the kind that was on screen.
    setErrors({})
    setFailure(undefined)
  }

  function control(field: DraftField) {
    return (element: Control | null) => {
      controls.current[field] = element
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()

    const found = check(draft)

    if (Object.keys(found).length > 0) {
      setErrors(found)
      setFailure(undefined)
      setFocusFirstError((count) => count + 1)
      return
    }

    const result = await action.run(async () => {
      setErrors({})
      setFailure(undefined)

      return sendFeedback(toRequest(draft, extra.current?.value ?? ''))
    })

    // A second press while the first is on its way sends nothing.
    if (result === undefined) {
      return
    }

    if (result.ok) {
      setSent({
        kind: draft.kind,
        bookTitle: draft.kind === 'book' ? draft.bookTitle.trim() : undefined,
        replyEmail: draft.replyEmail.trim() === '' ? undefined : draft.replyEmail.trim(),
      })
      setPhase('sent')
      return
    }

    if (result.reason === 'invalid') {
      // The API's own sentences, for the fields this kind shows. An answer with
      // none of them is what send() returns when the antiforgery check refuses
      // twice, and it must not leave the page silent.
      const server: Errors = {}

      for (const field of FIELDS_OF[draft.kind]) {
        const sentence = result.errors[field]?.[0]

        if (sentence !== undefined) {
          server[field] = sentence
        }
      }

      const reply = result.errors.replyEmail?.[0]

      if (reply !== undefined) {
        server.replyEmail = reply
      }

      if (Object.keys(server).length > 0) {
        setErrors(server)
        setFocusFirstError((count) => count + 1)
        return
      }
    }

    setFailure(result.reason === 'tooManyAttempts' ? result.detail : FAILED)
    setFocusSend((count) => count + 1)
  }

  function startAgain(prefill: Partial<Draft> = {}) {
    replyTouched.current = false
    autofilled.current = session.state === 'signedIn' ? session.email : undefined
    setDraft({ ...EMPTY_DRAFT, replyEmail: autofilled.current ?? '', ...prefill })
    setErrors({})
    setFailure(undefined)
    setSent({})
    setPhase('editing')
    setFocusHeading((count) => count + 1)
  }

  if (phase === 'sent') {
    return (
      <AccountScreen wide>
        <Outcome
          mark="success"
          heading="Дякуємо! Повідомлення надіслано"
          headingRef={confirmation}
          primary={
            <button type="button" className="account-primary" onClick={() => startAgain()}>
              Написати ще одне повідомлення
            </button>
          }
          secondary={
            <Link className="account-secondary" to="/books">
              Повернутися до каталогу
            </Link>
          }
        >
          <StatusRegion tone="status">
            <p>{SENT_SENTENCE[sent.kind ?? 'idea'](sent.bookTitle)}</p>
            <p>
              {sent.replyEmail === undefined
                ? 'Ви не залишили адреси, тож ми не зможемо відповісти, але повідомлення прочитаємо.'
                : `Якщо знадобиться відповідь, ми напишемо на адресу ${sent.replyEmail}.`}
            </p>
          </StatusRegion>
        </Outcome>
      </AccountScreen>
    )
  }

  const described = KINDS.find(({ kind }) => kind === draft.kind)?.description

  return (
    <AccountScreen
      wide
      heading="Напишіть нам"
      headingRef={heading}
      intro="Поділіться ідеєю, попросіть книжку або розкажіть, що не так. Ми читаємо кожне повідомлення."
    >
      <form className="account__form feedback__form" method="post" onSubmit={submit} noValidate>
        <FormMessage>{failure}</FormMessage>

        <fieldset className="feedback__kind" aria-describedby={kindDescription}>
          <legend className="feedback__legend">Про що ви пишете?</legend>

          <div className="feedback__options">
            {KINDS.map(({ kind, label }) => (
              <label className="feedback__option" key={kind}>
                <input
                  className="feedback__radio"
                  type="radio"
                  name="kind"
                  value={kind}
                  checked={draft.kind === kind}
                  onChange={() => chooseKind(kind)}
                />
                <CheckIcon size={16} className="feedback__check" />
                <span>{label}</span>
              </label>
            ))}
          </div>

          <p className="feedback__description" id={kindDescription}>
            {described}
          </p>
        </fieldset>

        {draft.kind === 'idea' && (
          <FormField
            label="Ваша ідея чи пропозиція"
            type="text"
            name="message"
            value={draft.message}
            onChange={(value) => change('message', value)}
            autoComplete="off"
            hint="До 4000 символів."
            error={errors.message}
            multiline
            rows={8}
            inputRef={control('message')}
          />
        )}

        {draft.kind === 'book' && (
          <>
            <FormField
              label="Яку книжку ви хочете почути?"
              type="text"
              name="bookTitle"
              value={draft.bookTitle}
              onChange={(value) => change('bookTitle', value)}
              autoComplete="off"
              error={errors.bookTitle}
              inputRef={control('bookTitle')}
            />
            <FormField
              label="Автор (необов’язково)"
              type="text"
              name="bookAuthor"
              value={draft.bookAuthor}
              onChange={(value) => change('bookAuthor', value)}
              autoComplete="off"
              required={false}
              error={errors.bookAuthor}
              inputRef={control('bookAuthor')}
            />
            <FormField
              label="Коментар (необов’язково)"
              type="text"
              name="message"
              value={draft.message}
              onChange={(value) => change('message', value)}
              autoComplete="off"
              required={false}
              hint="Наприклад, у якому перекладі чи виданні. До 4000 символів."
              error={errors.message}
              multiline
              rows={4}
              inputRef={control('message')}
            />
          </>
        )}

        {draft.kind === 'bug' && (
          <>
            <FormField
              label="Що сталося?"
              type="text"
              name="message"
              value={draft.message}
              onChange={(value) => change('message', value)}
              autoComplete="off"
              hint="Опишіть, що ви робили і що пішло не так. До 4000 символів."
              error={errors.message}
              multiline
              rows={8}
              inputRef={control('message')}
            />
            <FormField
              label="Сторінка, де це сталося (необов’язково)"
              type="text"
              name="page"
              value={draft.page}
              onChange={(value) => change('page', value)}
              autoComplete="off"
              required={false}
              hint="Адреса сторінки або її назва."
              error={errors.page}
              inputRef={control('page')}
            />
          </>
        )}

        <FormField
          label="Адреса для відповіді (необов’язково)"
          type="email"
          name="replyEmail"
          value={draft.replyEmail}
          onChange={(value) => change('replyEmail', value)}
          autoComplete="email"
          required={false}
          hint={
            session.state === 'signedIn' && draft.replyEmail === session.email
              ? 'Це адреса вашого облікового запису. Можете змінити її або стерти, якщо відповідь не потрібна.'
              : 'Залиште адресу, якщо хочете отримати відповідь.'
          }
          error={errors.replyEmail}
          inputRef={control('replyEmail')}
        />

        {/*
          The trap for scripts that fill every field they find (research R5).
          Off screen by position and never by display or visibility, which such
          scripts commonly skip, and out of the accessibility tree and the tab
          order, so nobody using the page ever meets it. Named `extra`, which no
          autofill engine maps to anything.
        */}
        <div className="feedback__extra" aria-hidden="true">
          <label htmlFor={extraId}>Не заповнюйте це поле</label>
          <input
            id={extraId}
            ref={extra}
            type="text"
            name="extra"
            tabIndex={-1}
            autoComplete="off"
          />
        </div>

        <p className="field__hint">
          Ми зберігаємо повідомлення 90 днів, а потім видаляємо. Адресу для відповіді використаємо
          лише для того, щоб відповісти вам.
        </p>

        <div className="account__actions">
          <PendingButton
            type="submit"
            className="account-primary"
            ref={sendButton}
            pending={action.pending}
            shown={action.shown}
            pendingLabel="Надсилаємо повідомлення…"
          >
            Надіслати повідомлення
          </PendingButton>
        </div>
      </form>

      <StatusRegion tone="status">
        {action.shown && <p className="visually-hidden">Надсилаємо повідомлення…</p>}
      </StatusRegion>
    </AccountScreen>
  )
}
