import type { ImgHTMLAttributes } from 'react'
import { useReveal } from './useReveal'

/**
 * A decorative picture that fades in when it has loaded, if it was mounted after
 * the page (020 R9). Keyed by its source by the caller, so a different book's
 * cover fades in again instead of swapping under a picture that is already shown.
 */
export function RevealImg(props: ImgHTMLAttributes<HTMLImageElement>) {
  const { ref, reveal, onLoad } = useReveal()

  return <img {...props} ref={ref} data-reveal={reveal} onLoad={onLoad} />
}
