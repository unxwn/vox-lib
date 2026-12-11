import { Link } from 'react-router'
import { toast } from 'sonner'
import { CheckIcon, WarningIcon } from '../components/icons'

/** The sentences of ui section 3, by name; shown as toasts (018 round 2, T059). */
export const SAVED_MESSAGES = {
  added: 'Додано до бібліотеки',
  removed: 'Прибрано з бібліотеки',
  saveFailed: 'Не вдалося зберегти книжку. Перевірте з’єднання та спробуйте ще раз.',
  removeFailed: 'Не вдалося прибрати книжку. Перевірте з’єднання та спробуйте ще раз.',
  saveGone: 'Цієї книжки більше немає в каталозі, тож її не вдалося зберегти.',
  signedOut: 'Сеанс завершився. Увійдіть, щоб зберігати книжки.',
} as const

/** One toast for every saved-book message, so a repeated press replaces it and never stacks. */
const SAVED_TOAST = 'saved-book'

/** How long «Додано» and «Прибрано» stay, in milliseconds (018 round 2, T059). */
const STAYS = 4000

/**
 * What a press of «Зберегти» says, as a toast. The two plain sentences go by on
 * their own; «Додано» offers the library page as a link, in the site's own
 * navigation. A failure stays until it is dismissed, because it is the one thing
 * the person has to act on.
 */
export function showSavedMessage(message: keyof typeof SAVED_MESSAGES) {
  const text = SAVED_MESSAGES[message]

  if (message === 'added') {
    toast(text, {
      id: SAVED_TOAST,
      duration: STAYS,
      closeButton: false,
      icon: <CheckIcon size={20} className="player__icon" />,
      action: (
        <Link to="/library" className="toast__link">
          Відкрити
        </Link>
      ),
    })
  } else if (message === 'removed') {
    // Every field named, because a toast with an id that is shown again keeps what the
    // earlier one had: the link, or the close button of a failure.
    toast(text, {
      id: SAVED_TOAST,
      duration: STAYS,
      closeButton: false,
      action: undefined,
      icon: <CheckIcon size={20} className="player__icon" />,
    })
  } else {
    toast.error(text, {
      id: SAVED_TOAST,
      duration: Infinity,
      closeButton: true,
      icon: <WarningIcon size={20} className="player__icon" />,
    })
  }
}
