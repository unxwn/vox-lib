import { TrashIcon } from '../components/icons'
import { PendingButton, usePendingAction } from '../loading/PendingButton'

type RemoveButtonProps = {
  /** The book's title, which names the button among the others on the page. */
  title: string
  /** The list the card is in: what the button takes the book off. */
  list: 'saved' | 'started'
  /**
   * Does the removal and resolves when the server has answered. The button stays busy until then
   * and refuses a second press (FR-025); the card is the page's to move.
   */
  onRemove: () => Promise<void>
}

/**
 * «Прибрати» on a card of the library page (023 contracts/ui.md section 1). Quiet and outlined,
 * because the card's main action stays «Продовжити» or the title.
 *
 * A `PendingButton`, so it is `aria-disabled` while the request runs and never `disabled`, which
 * would drop focus from it, and its words «Прибираємо…» are generated content. Its name is longer
 * than its label so every one on the page says which book it is about, and begins with the visible
 * word (`label-content-name-mismatch`). It sits above the title link's stretched `::after`, in the
 * stylesheet.
 */
export function RemoveButton({ title, list, onRemove }: RemoveButtonProps) {
  const action = usePendingAction()

  return (
    <PendingButton
      type="button"
      className="book-card__remove"
      pending={action.pending}
      shown={action.shown}
      pendingLabel="Прибираємо…"
      name={
        list === 'saved'
          ? `Прибрати «${title}» зі збережених`
          : `Прибрати «${title}» з „Продовжити слухати“`
      }
      icon={<TrashIcon size={18} className="book-card__remove-icon" />}
      onClick={() => void action.run(onRemove)}
    >
      Прибрати
    </PendingButton>
  )
}
