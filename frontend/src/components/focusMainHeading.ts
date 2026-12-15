/**
 * Takes focus out of a toast, if it is in one. Sonner gives focus back to whatever had it
 * before the toast was entered as soon as focus leaves the toast for anywhere, and it does so
 * on the blur itself, so this has to come first: a focus given while the toast still holds it
 * is overridden by that refocus. Every path out of the closing message calls it before it
 * focuses (the button, the ×, Escape).
 */
export function leaveToast() {
  const active = document.activeElement

  if (active instanceof HTMLElement && active.closest('[data-sonner-toast]')) {
    active.blur()
  }
}

/**
 * Focus for a page that has just lost the player's control: its first main
 * heading, made focusable by script, or the main content if it has none.
 */
export function focusMainHeading() {
  leaveToast()

  const main = document.getElementById('main')
  const heading = main?.querySelector<HTMLElement>('h1') ?? null

  if (heading !== null) {
    if (!heading.hasAttribute('tabindex')) {
      heading.setAttribute('tabindex', '-1')
    }

    heading.focus()
  } else {
    main?.focus()
  }
}
