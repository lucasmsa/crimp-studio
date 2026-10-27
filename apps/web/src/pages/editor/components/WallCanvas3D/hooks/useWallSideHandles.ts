import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useWallStore } from '@/stores/wallStore'
import { useUnavailableReason } from '../../../hooks/useUnavailableReason'
import { pointerOnCanvas } from './useResizeHandles'
import type { ScreenPoint } from '../utils/resizeHandles'
import type { WallSide } from '../utils/wallResize'
import { chipPosition, dragDeltaCm, wallSideAnchors, wallSideSteps, type WallSideRuler } from '../utils/wallSideAnchors'
import { wallSideChipText, wallSideRefusalText } from '../utils/wallSideChip'

export const WALL_SIDES: WallSide[] = ['left', 'right', 'top']

interface SideDrag {
  side: WallSide
  start: ScreenPoint
  /** The side's on-screen ruler when the drag began: the handle rides the side, the ruler stays */
  ruler: WallSideRuler
}

/**
 * The handles on the wall's left, right and top in Shape Panels (ADR-020). They
 * follow their sides every animation frame from the scene's projection, as the
 * hold resize handles do. A drag reads the pointer's travel along the side in
 * centimetres and shows the wall where it would land; letting go lands it or,
 * refused, puts it back. Arrow keys on a focused handle move the side 5cm a press.
 */
export function useWallSideHandles() {
  const { t } = useTranslation()
  const shows = useWallStore((state) => state.editorMode === 'shape')
  const held = useWallStore((state) => state.heldWallResize)
  const { explain } = useUnavailableReason('rail')
  const [active, setActive] = useState<WallSide | null>(null)
  const handles = useRef<Partial<Record<WallSide, HTMLElement | null>>>({})
  const strips = useRef<Partial<Record<WallSide, HTMLElement | null>>>({})
  const chip = useRef<HTMLDivElement>(null)
  const drag = useRef<SideDrag | null>(null)

  useEffect(() => {
    if (!shows) return
    let frame = 0
    const tick = () => {
      frame = requestAnimationFrame(tick)
      for (const side of WALL_SIDES) placeSide(side, handles.current[side], strips.current[side])
      const dragged = useWallStore.getState().heldWallResize?.side
      const element = chip.current
      const layer = element?.parentElement
      if (element && layer && dragged) {
        const anchor = wallSideAnchors[dragged]
        const at = chipPosition(
          dragged,
          anchor,
          { width: element.offsetWidth, height: element.offsetHeight },
          { width: layer.clientWidth, height: layer.clientHeight },
        )
        element.style.transform = `translate(${at.x}px, ${at.y}px)`
        element.style.visibility = 'visible'
      }
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [shows])

  const end = useCallback((keep: boolean) => {
    if (!drag.current) return
    drag.current = null
    setActive(null)
    if (keep) useWallStore.getState().dropWallResize()
    else useWallStore.getState().cancelWallResize()
  }, [])

  const handlersFor = (side: WallSide) => ({
    onPointerEnter: () => {
      if (!drag.current) setActive(side)
    },
    onPointerLeave: () => {
      if (!drag.current) setActive(null)
    },
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      const anchor = wallSideAnchors[side]
      if (e.button !== 0 || !anchor.onScreen) return
      e.preventDefault()
      e.stopPropagation()
      e.currentTarget.setPointerCapture?.(e.pointerId)
      drag.current = { side, start: pointerOnCanvas(e), ruler: { ...anchor } }
      setActive(side)
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      const current = drag.current
      if (!current) return
      useWallStore.getState().holdWallResize(current.side, dragDeltaCm(current.ruler, current.start, pointerOnCanvas(e)))
    },
    onPointerUp: () => end(true),
    onPointerCancel: () => end(false),
    onLostPointerCapture: () => end(false),
    onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => {
      const steps = wallSideSteps(side, e.key)
      if (steps === 0) return
      e.preventDefault()
      e.stopPropagation()
      const outcome = useWallStore.getState().nudgeWallSide(side, steps)
      if (outcome.kind === 'refused') explain(wallSideRefusalText(outcome.refusal, t))
    },
  })

  const refFor = useCallback((side: WallSide) => (element: HTMLElement | null) => {
    handles.current[side] = element
  }, [])
  const stripRefFor = useCallback((side: WallSide) => (element: HTMLElement | null) => {
    strips.current[side] = element
  }, [])

  return {
    shows,
    active,
    held,
    chip,
    chipText: held ? wallSideChipText(held, t) : null,
    refFor,
    stripRefFor,
    handlersFor,
  }
}

/** Puts a side's handle at its middle and lays its strip along its edge, or hides both */
function placeSide(side: WallSide, handle: HTMLElement | null | undefined, strip: HTMLElement | null | undefined) {
  const anchor = wallSideAnchors[side]
  const visibility = anchor.onScreen ? 'visible' : 'hidden'
  if (handle) {
    handle.style.visibility = visibility
    handle.style.transform = `translate(${anchor.x}px, ${anchor.y}px)`
  }
  if (strip) {
    strip.style.visibility = visibility
    strip.style.width = `${Math.hypot(anchor.toX - anchor.fromX, anchor.toY - anchor.fromY)}px`
    strip.style.transform = `translate(${anchor.fromX}px, ${anchor.fromY}px) rotate(${Math.atan2(anchor.toY - anchor.fromY, anchor.toX - anchor.fromX)}rad)`
  }
}
