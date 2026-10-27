import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useWallStore } from '@/stores/wallStore'
import { useUnavailableReasonStore } from '@/stores/unavailableReason'
import { RESIZE_HANDLE } from '../config/resizeHandleConfig'
import { selectionAnchor } from '../utils/selectionAnchor'
import {
  draggedSize,
  HANDLE_CORNERS,
  handlePosition,
  showsResizeHandles,
  type HandleCorner,
  type ScreenPoint,
} from '../utils/resizeHandles'
import { wouldDropReason } from '../utils/resizeReason'

interface HandleDrag {
  id: string
  size: number
  middle: ScreenPoint
  start: ScreenPoint
}

/** The pointer in the canvas's pixels: the handles' layer covers the canvas exactly */
export function pointerOnCanvas(e: React.PointerEvent<HTMLElement>): ScreenPoint {
  const layer = e.currentTarget.parentElement!.getBoundingClientRect()
  return { x: e.clientX - layer.left, y: e.clientY - layer.top }
}

/**
 * Corner handles on one selected hold (ADR-019). They follow the hold on screen
 * every animation frame from the scene's projection, written straight to their
 * transforms, as the selection rope is. Dragging one shows the hold at the step
 * size the pointer asks for; letting go keeps it if it fits, or puts it back.
 */
export function useResizeHandles() {
  const { t } = useTranslation()
  const shows = useWallStore(showsResizeHandles)
  const [active, setActive] = useState<HandleCorner | null>(null)
  const handles = useRef<Partial<Record<HandleCorner, HTMLElement | null>>>({})
  const drag = useRef<HandleDrag | null>(null)

  useEffect(() => {
    if (!shows) return
    let frame = 0
    const tick = () => {
      frame = requestAnimationFrame(tick)
      const hold = selectionAnchor.onScreen ? selectionAnchor.hold : null
      for (const corner of HANDLE_CORNERS) {
        const element = handles.current[corner]
        if (!element) continue
        element.style.visibility = hold ? 'visible' : 'hidden'
        if (!hold) continue
        const { x, y } = handlePosition(hold, corner, RESIZE_HANDLE.paddingPx)
        element.style.transform = `translate(${x}px, ${y}px)`
      }
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [shows])

  const refFor = useCallback((corner: HandleCorner) => (element: HTMLElement | null) => {
    handles.current[corner] = element
  }, [])

  const end = useCallback((keep: boolean) => {
    if (!drag.current) return
    drag.current = null
    setActive(null)
    if (keep) useWallStore.getState().dropResize()
    else useWallStore.getState().cancelResize()
  }, [])

  const handlersFor = (corner: HandleCorner) => ({
    onPointerEnter: () => {
      if (!drag.current) setActive(corner)
    },
    onPointerLeave: () => {
      if (!drag.current) setActive(null)
    },
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      const state = useWallStore.getState()
      const hold = state.wall.holds.find((candidate) => candidate.id === state.selectedHoldIds[0])
      const disc = selectionAnchor.hold
      if (e.button !== 0 || !hold || !disc) return
      e.preventDefault()
      e.stopPropagation()
      e.currentTarget.setPointerCapture(e.pointerId)
      drag.current = { id: hold.id, size: hold.size, middle: { x: disc.x, y: disc.y }, start: pointerOnCanvas(e) }
      setActive(corner)
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      const held = drag.current
      if (!held) return
      useWallStore.getState().holdResize(held.id, draggedSize(held.size, held.middle, held.start, pointerOnCanvas(e)))
      /* A volume's holds that would come off are named while the handle is out */
      const reason = wouldDropReason(useWallStore.getState().heldResize?.droppingHoldIds.length ?? 0, t)
      if (reason) useUnavailableReasonStore.getState().explain('rail', reason)
    },
    onPointerUp: () => end(true),
    onPointerCancel: () => end(false),
    onLostPointerCapture: () => end(false),
  })

  return { shows, active, refFor, handlersFor }
}
