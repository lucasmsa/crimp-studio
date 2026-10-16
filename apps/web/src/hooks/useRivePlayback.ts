import { useEffect, useState, useSyncExternalStore } from 'react'
import { useWallStore } from '@/stores/wallStore'
import { gestureInProgress } from '@/stores/utils/gestureInProgress'
import { riveShouldPlay } from '@/lib/rive/moments'

function subscribeVisibility(onChange: () => void): () => void {
  document.addEventListener('visibilitychange', onChange)
  return () => document.removeEventListener('visibilitychange', onChange)
}

const pageHidden = () => document.visibilityState === 'hidden'

/**
 * The one signal every Rive canvas follows: draw only while the tab is
 * visible, the canvas is on screen, and nothing on the wall is being dragged.
 */
export function useRivePlayback(element: React.RefObject<Element | null>): boolean {
  const hidden = useSyncExternalStore(subscribeVisibility, pageHidden, () => false)
  const gestureActive = useWallStore(gestureInProgress)
  const [onScreen, setOnScreen] = useState(true)

  useEffect(() => {
    const target = element.current
    if (!target || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting))
    observer.observe(target)
    return () => observer.disconnect()
  }, [element])

  return riveShouldPlay({ pageHidden: hidden, onScreen, gestureActive })
}
