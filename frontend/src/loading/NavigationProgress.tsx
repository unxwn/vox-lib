import { useEffect, useState } from 'react'
import { useLocation, useNavigation } from 'react-router'
import { useWaiting } from './useWaiting'

/**
 * The thin bar at the top edge that shows a followed link is on its way (020 R6).
 *
 * The current page stays exactly as it is while the next one loads, so nothing
 * on it moves and focus and scroll are where they were. The bar is drawn only
 * after 300 ms, stays at least 500 ms once drawn, and then completes and fades
 * (`useWaiting`); it never holds the new page back. A change of the hash alone
 * is no wait, and neither is a page whose data is already there.
 *
 * Decoration: `aria-hidden`, and its words are said by the site's waiting region.
 */
export function NavigationProgress() {
  const navigation = useNavigation()
  const location = useLocation()
  const target = navigation.location
  const waiting =
    navigation.state !== 'idle' &&
    target !== undefined &&
    (target.pathname !== location.pathname || target.search !== location.search)
  const view = useWaiting(waiting, { announce: 'Завантажуємо сторінку…' })
  const [phase, setPhase] = useState<'idle' | 'growing' | 'ending'>('idle')

  // Followed while rendering, so the bar changes in the frame the wait does.
  if (view === 'waiting' && phase !== 'growing') {
    setPhase('growing')
  } else if (view !== 'waiting' && phase === 'growing') {
    setPhase('ending')
  }

  // The fade is 200 ms, and with no transition (the off switch) `transitionend` never
  // comes, so the bar is taken away after a little longer in either case.
  useEffect(() => {
    if (phase !== 'ending') {
      return
    }

    const timer = setTimeout(() => setPhase('idle'), 300)

    return () => clearTimeout(timer)
  }, [phase])

  if (phase === 'idle') {
    return null
  }

  return (
    <div
      className="nav-progress"
      data-state={phase}
      aria-hidden="true"
      onTransitionEnd={(event) => {
        if (phase === 'ending' && event.propertyName === 'opacity') {
          setPhase('idle')
        }
      }}
    />
  )
}
