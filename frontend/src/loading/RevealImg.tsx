import { useState, type ImgHTMLAttributes, type ReactNode } from 'react'
import { useReveal } from './useReveal'

/**
 * A decorative picture that fades in when it has loaded, if it was mounted after
 * the page (020 R9). Keyed by its source by the caller, so a different book's
 * cover fades in again instead of swapping under a picture that is already shown.
 * One that fails to load becomes `fallback`, or nothing (020 contract section 5),
 * and the caller's key resets that for the next source.
 */
export function RevealImg({
  fallback,
  ...props
}: ImgHTMLAttributes<HTMLImageElement> & { fallback?: ReactNode }) {
  const { ref, reveal, onLoad } = useReveal()
  const [failed, setFailed] = useState(false)

  if (failed) {
    return fallback ?? null
  }

  return (
    <img
      {...props}
      ref={ref}
      data-reveal={reveal}
      onLoad={onLoad}
      onError={() => setFailed(true)}
    />
  )
}
