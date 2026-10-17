import { useCallback, useEffect, useRef } from 'react'
import { DURATION } from '@/lib/motion'

/** How long a moment plays on first show where nothing can hover it */
export const HOVER_PULSE_MS = DURATION.exit3d

/**
 * Drives a moment's `hover` boolean: on while the pointer or keyboard focus is
 * on it, off otherwise. A device with no hover plays it once when it first
 * shows, so the moment is not lost on touch.
 */
export function useHoverInput(setBoolean: (name: string, value: boolean) => void, ready: boolean, noHover: boolean) {
  const pulsed = useRef(false)

  useEffect(() => {
    if (!ready || !noHover || pulsed.current) return
    pulsed.current = true
    setBoolean('hover', true)
    const timer = setTimeout(() => setBoolean('hover', false), HOVER_PULSE_MS)
    return () => clearTimeout(timer)
  }, [ready, noHover, setBoolean])

  const on = useCallback(() => setBoolean('hover', true), [setBoolean])
  const off = useCallback(() => setBoolean('hover', false), [setBoolean])

  return { onPointerEnter: on, onPointerLeave: off, onFocus: on, onBlur: off }
}
