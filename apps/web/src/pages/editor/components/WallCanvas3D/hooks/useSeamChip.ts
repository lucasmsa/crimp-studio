import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useWallStore } from '@/stores/wallStore'
import { seamLabelAnchor } from '../utils/seamLabelAnchor'
import { trimTakes } from '../utils/trimTakes'

/** Where the chip sits relative to the seam's end, in px: up and to the right, clear of the cursor */
const OFFSET_X = 14
const OFFSET_Y = -30

/**
 * The seam chip's words and its position. Positioned each frame from the
 * projected anchor rather than through state, for the same reason the
 * selection rope is (ADR-011).
 */
export function useSeamChip() {
  const { t } = useTranslation()
  const drawn = useWallStore((state) => state.drawnSeam)
  const chip = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let frame = 0
    const tick = () => {
      frame = requestAnimationFrame(tick)
      const element = chip.current
      if (!element) return
      element.style.transform = `translate(${seamLabelAnchor.x + OFFSET_X}px, ${seamLabelAnchor.y + OFFSET_Y}px)`
      element.style.visibility = seamLabelAnchor.onScreen ? 'visible' : 'hidden'
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [])

  return {
    chip,
    drawn: drawn?.seam ? drawn : null,
    degrees: t('editor.face.degrees', { value: Math.round(drawn?.angleDeg ?? 0) }),
    takes: takesLabel(trimTakes(drawn), t),
    refusal: drawn && !drawn.clear && drawn.reason ? t(`editor.face.refusal.${drawn.reason}`) : null,
  }
}

function takesLabel(takes: ReturnType<typeof trimTakes>, t: (key: string, options: { count: number }) => string): string | null {
  if (!takes) return null
  if (!takes.panels) return t('editor.face.takes.onlyHolds', { count: takes.holds })
  const panels = t('editor.face.takes.panels', { count: takes.panels })
  return takes.holds ? `${panels}, ${t('editor.face.takes.holds', { count: takes.holds })}` : panels
}
