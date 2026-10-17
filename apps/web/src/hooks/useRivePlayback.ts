import { useEffect, useState, useSyncExternalStore } from 'react'
import { useWallStore } from '@/stores/wallStore'
import { gestureInProgress } from '@/stores/utils/gestureInProgress'
import { riveShouldPlay } from '@/lib/rive/moments'

function subscribeVisibility(onChange: () => void): () => void {
  document.addEventListener('visibilitychange', onChange)
  return () => document.removeEventListener('visibilitychange', onChange)
}

const pageHidden = () => document.visibilityState === 'hidden'

/* One shared count of pressed pointers: pointerup can land outside any element, so listen on the window */
let pressed = 0
const pressListeners = new Set<() => void>()
const notifyPress = () => pressListeners.forEach((listener) => listener())
const onDown = () => { pressed += 1; notifyPress() }
const onUp = () => { pressed = 0; notifyPress() }

function subscribePress(onChange: () => void): () => void {
  if (pressListeners.size === 0) {
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('pointerup', onUp, true)
    window.addEventListener('pointercancel', onUp, true)
    window.addEventListener('blur', onUp)
  }
  pressListeners.add(onChange)
  return () => {
    pressListeners.delete(onChange)
    if (pressListeners.size > 0) return
    window.removeEventListener('pointerdown', onDown, true)
    window.removeEventListener('pointerup', onUp, true)
    window.removeEventListener('pointercancel', onUp, true)
    window.removeEventListener('blur', onUp)
  }
}

const pointerHeld = () => pressed > 0

/**
 * The one signal every Rive canvas follows: draw only while the tab is
 * visible, the canvas is on screen, nothing on the wall is being dragged, and
 * no pointer is held (an orbit or pan is a drag too).
 */
export function useRivePlayback(element: React.RefObject<Element | null>): boolean {
  const hidden = useSyncExternalStore(subscribeVisibility, pageHidden, () => false)
  const gestureActive = useWallStore(gestureInProgress)
  const held = useSyncExternalStore(subscribePress, pointerHeld, () => false)
  const [onScreen, setOnScreen] = useState(true)

  useEffect(() => {
    const target = element.current
    if (!target || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting))
    observer.observe(target)
    return () => observer.disconnect()
  }, [element])

  return riveShouldPlay({ pageHidden: hidden, onScreen, gestureActive, pointerHeld: held })
}
