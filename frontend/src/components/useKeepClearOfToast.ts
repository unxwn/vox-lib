import { useEffect } from 'react'

/**
 * While a toast card (the closing message, 018; a session message, 021) is on screen the end of the page, the footer included, scrolls clear
 * of it, and an element that takes focus is never scrolled beneath it (WCAG 2.4.11), as for the
 * bar. Its height and its distance from the viewport's bottom are measured from the card, which
 * Sonner mounts a moment after it is asked for, so the card is looked for as the region changes.
 */
export function useKeepClearOfToast(present: boolean, cardSelector: string) {
  useEffect(() => {
    if (!present) {
      return
    }

    const root = document.documentElement
    const body = document.body
    const resize = new ResizeObserver(() => update())
    let watched: Element | null = null

    function update() {
      const card = document.querySelector<HTMLElement>(cardSelector)

      if (card !== watched) {
        if (watched !== null) {
          resize.unobserve(watched)
        }

        watched = card

        if (card !== null) {
          resize.observe(card)
        }
      }

      const stack = card?.closest('[data-sonner-toaster]')

      // No card is no room to write: the bar's own hook keeps what it wrote
      // while a message goes, and the cleanup below hands the rest back.
      if (card === null || !(stack instanceof HTMLElement)) {
        return
      }

      const room = `${card.offsetHeight + parseFloat(getComputedStyle(stack).bottom)}px`

      root.style.scrollPaddingBottom = room
      body.style.paddingBottom = room
    }

    const region = document.querySelector('section[aria-label="Сповіщення"]')
    const mutations = new MutationObserver(update)

    if (region !== null) {
      mutations.observe(region, { childList: true, subtree: true })
    }

    window.addEventListener('resize', update)
    update()

    return () => {
      mutations.disconnect()
      resize.disconnect()
      window.removeEventListener('resize', update)
      root.style.scrollPaddingBottom = ''
      body.style.paddingBottom = ''
      // The bar's hook wrote its room before this one overwrote it and only
      // writes again when the bar or the window changes; ask it to.
      window.dispatchEvent(new Event('resize'))
    }
  }, [present, cardSelector])
}
