import type { PasswordPolicy } from '../api/account'
import { CheckIcon } from '../components/icons'
import { passwordShortBy, symbolsWord } from './fieldChecks'

type PasswordRuleProps = {
  policy: PasswordPolicy
  value: string
}

type Requirement = { key: string; text: string; met: boolean; shortBy?: number }

/** What the API's policy asks of a password, one line each, with whether `value` already meets it. */
function requirements(policy: PasswordPolicy, value: string): Requirement[] {
  const short = passwordShortBy(value, policy.minimumLength)
  const list: Requirement[] = [
    {
      key: 'length',
      text: `Щонайменше ${symbolsWord(policy.minimumLength)}`,
      met: short === 0,
      shortBy: short,
    },
  ]

  if (policy.requiresDigit) {
    list.push({ key: 'digit', text: 'Хоча б одна цифра', met: /\p{Nd}/u.test(value) })
  }

  if (policy.requiresUppercase) {
    list.push({ key: 'upper', text: 'Хоча б одна велика літера', met: /\p{Lu}/u.test(value) })
  }

  if (policy.requiresLowercase) {
    list.push({ key: 'lower', text: 'Хоча б одна мала літера', met: /\p{Ll}/u.test(value) })
  }

  if (policy.requiresNonAlphanumeric) {
    list.push({
      key: 'symbol',
      text: 'Хоча б один спеціальний символ',
      met: /[^\p{L}\p{N}]/u.test(value),
    })
  }

  return list
}

/**
 * The password's requirements as a checklist (021 R3, contracts/ui.md §2), built
 * from the policy the API states. Not a live region (FR-006): it is read when the
 * field is focused, through the field's `aria-describedby`, and not on every
 * keystroke. The state is a shape (a filled circle with a check) and a hidden
 * word, never colour alone.
 */
export function PasswordRule({ policy, value }: PasswordRuleProps) {
  return (
    <ul className="password-rule">
      {requirements(policy, value).map((item) => (
        <li key={item.key} className="password-rule__item" data-met={item.met}>
          <span className="password-rule__mark" aria-hidden="true">
            {item.met && <CheckIcon size={12} strokeWidth={3} />}
          </span>
          <span>
            {item.text}
            {item.shortBy !== undefined && item.shortBy > 0 && (
              <>
                {' '}
                <span aria-hidden="true">·</span> ще {symbolsWord(item.shortBy)}
              </>
            )}
            <span className="visually-hidden-inline">
              {item.met ? ', виконано' : ', ще не виконано'}
            </span>
          </span>
        </li>
      ))}
      <li className="password-rule__note">Підійде будь-яка мова, зокрема українська.</li>
    </ul>
  )
}
