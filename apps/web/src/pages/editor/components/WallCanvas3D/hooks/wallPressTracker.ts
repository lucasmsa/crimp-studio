/**
 * Whether a hand is down on the wall canvas or its handles. The editor's own
 * gestures stop pointer events at the window in the capture phase (box select,
 * group drag), so a listener added later from an effect can miss the release.
 * These are added when the module loads, before any component mounts, which
 * puts them first in line.
 */
type PressListener = (pressed: boolean) => void

const listeners = new Set<PressListener>()
let pressed = false

/* Every press notifies, even one that follows a release the browser never sent
   (let go outside the window), so a stale press cannot swallow the next one */
function notify(next: boolean) {
  if (!next && !pressed) return
  pressed = next
  listeners.forEach((listener) => listener(next))
}

if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', (event) => {
    if (event.target instanceof Element && event.target.closest('[data-wall-canvas]')) notify(true)
  }, true)
  window.addEventListener('pointerup', () => notify(false), true)
  window.addEventListener('pointercancel', () => notify(false), true)
}

export function onWallPress(listener: PressListener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
