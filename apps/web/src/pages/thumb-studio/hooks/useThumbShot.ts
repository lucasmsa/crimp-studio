import { useEffect, useMemo } from 'react'
import { buildThumbCatalog, shotFromQuery, type ThumbShot } from '../utils/thumbCatalog'

declare global {
  interface Window {
    /** Every picture to bake, for tools/thumbs/capture.mjs */
    __thumbCatalog?: ThumbShot[]
    /** True once the hold has loaded and its pop-in spring has settled */
    __thumbReady?: boolean
    /** The canvas as a square WebP data URL of the given size */
    __thumbWebp?: (size: number) => string
  }
}

/* Halving per step keeps the downscale from aliasing the ink outline */
function canvasToWebp(source: HTMLCanvasElement, size: number): string {
  let current: HTMLCanvasElement = source
  while (current.width / 2 >= size) {
    const next = document.createElement('canvas')
    next.width = current.width / 2
    next.height = current.height / 2
    const context = next.getContext('2d')!
    context.imageSmoothingQuality = 'high'
    context.drawImage(current, 0, 0, next.width, next.height)
    current = next
  }
  return current.toDataURL('image/webp', 0.82)
}

/** The shot named in the address bar, and the hooks the capture script reads */
export function useThumbShot(): ThumbShot | null {
  const shot = useMemo(() => shotFromQuery(window.location.search), [])

  useEffect(() => {
    window.__thumbCatalog = buildThumbCatalog()
    window.__thumbReady = false
    window.__thumbWebp = (size) => canvasToWebp(document.querySelector('canvas')!, size)
  }, [])

  return shot
}

/** Marks the picture ready once the hold has had time to finish growing in */
export function useReadyAfterSettle(settleMs: number) {
  useEffect(() => {
    let frame = 0
    const timer = window.setTimeout(() => {
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => { window.__thumbReady = true })
      })
    }, settleMs)
    return () => {
      window.clearTimeout(timer)
      cancelAnimationFrame(frame)
    }
  }, [settleMs])
}
