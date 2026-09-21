import { useCallback, useEffect, useRef, useState } from 'react'
import type * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import { useWallStore } from '@/stores/wallStore'
import { holdDragAnchors, projectHoldDrag, selectVisibleHoldAtPoint, selectVisibleHoldCenters, type HoldDragAnchor, type SelectionRectangle } from '../utils/holdBoxSelection'

export type HoldSelectionRectangle = SelectionRectangle

/** Select owns the native gesture before orbit or padded hold hit areas see it. */
export function useHoldBoxSelection(panelMeshes: React.RefObject<Map<string, THREE.Mesh>>, onRectangleChange?: (rectangle: HoldSelectionRectangle | null) => void) {
  const { camera, gl, get } = useThree()
  const editorMode = useWallStore((state) => state.editorMode)
  useEffect(() => {
    if (editorMode !== 'select') return
    const canvas = gl.domElement
    const previous = canvas.style.cursor
    canvas.style.setProperty('cursor', 'crosshair')
    return () => { canvas.style.setProperty('cursor', previous) }
  }, [editorMode, gl.domElement])
  const holdMeshes = useRef(new Map<string, THREE.Mesh>())
  const [rectangle, setLocalRectangle] = useState<HoldSelectionRectangle | null>(null)
  const setRectangle = useCallback((next: HoldSelectionRectangle | null) => {
    setLocalRectangle(next)
    onRectangleChange?.(next)
  }, [onRectangleChange])
  const gesture = useRef<{ pointerId: number; start: { x: number; y: number }; anchors: HoldDragAnchor[] | null; moved: boolean } | null>(null)
  const orbit = useRef<{ controls: { enabled: boolean }; enabled: boolean } | null>(null)
  const registerHoldMesh = useCallback((id: string) => (mesh: THREE.Mesh | null) => {
    if (mesh) holdMeshes.current.set(id, mesh)
    else holdMeshes.current.delete(id)
  }, [])

  useEffect(() => {
    const canvas = gl.domElement
    const point = (event: PointerEvent) => {
      const bounds = canvas.getBoundingClientRect()
      return { x: event.clientX - bounds.left, y: event.clientY - bounds.top }
    }
    const selectionOptions = () => {
      const bounds = canvas.getBoundingClientRect()
      const state = useWallStore.getState()
      const liveHolds = new Map([...holdMeshes.current].filter(([id]) =>
        state.wall.holds.some((hold) => hold.id === id) && !state.deletingHoldIds.includes(id)))
      return { camera, canvasSize: { width: bounds.width, height: bounds.height }, holdMeshes: liveHolds, panelMeshes: panelMeshes.current.values() }
    }
    const selectedAt = (at: { x: number; y: number }) => {
      const id = selectVisibleHoldAtPoint({ ...selectionOptions(), point: at })
      return id !== null && useWallStore.getState().selectedHoldIds.includes(id)
    }
    const cursorAt = (at: { x: number; y: number }) => {
      if (useWallStore.getState().editorMode === 'select') canvas.style.cursor = selectedAt(at) ? 'grab' : 'crosshair'
    }
    const cancel = () => {
      const pointerId = gesture.current?.pointerId
      gesture.current = null
      useWallStore.getState().cancelHoldDrag()
      if (useWallStore.getState().editorMode === 'select') canvas.style.cursor = 'crosshair'
      setRectangle(null)
      if (orbit.current) {
        orbit.current.controls.enabled = orbit.current.enabled
        orbit.current = null
      }
      if (pointerId !== undefined && canvas.hasPointerCapture?.(pointerId)) canvas.releasePointerCapture(pointerId)
    }
    const stop = (event: PointerEvent) => {
      event.preventDefault()
      event.stopImmediatePropagation()
    }
    const down = (event: PointerEvent) => {
      if (useWallStore.getState().editorMode !== 'select') return
      stop(event)
      if (gesture.current) { cancel(); return }
      if (event.isPrimary === false || event.button !== 0) return
      const controls = get().controls
      if (controls && 'enabled' in controls && typeof controls.enabled === 'boolean') {
        orbit.current = { controls: controls as { enabled: boolean }, enabled: controls.enabled }
        controls.enabled = false
      }
      const start = point(event)
      const state = useWallStore.getState()
      const dragging = selectedAt(start)
      const selected = state.wall.holds.filter((hold) => state.selectedHoldIds.includes(hold.id))
      const anchors = dragging ? holdDragAnchors(selected, panelMeshes.current, camera, selectionOptions().canvasSize) : null
      // If a panel has not mounted yet, preserve selection but do not move a subset.
      gesture.current = { pointerId: event.pointerId, start, anchors: anchors?.length === selected.length ? anchors : dragging ? [] : null, moved: false }
      if (dragging) canvas.style.cursor = 'grabbing'
      else setRectangle({ start, end: start })
      canvas.setPointerCapture?.(event.pointerId)
    }
    const additionalPointer = (event: PointerEvent) => {
      if (!gesture.current || event.pointerId === gesture.current.pointerId) return
      stop(event)
      cancel()
    }
    const preview = (end: { x: number; y: number }) => {
      const active = gesture.current
      if (!active) return
      const delta = { x: end.x - active.start.x, y: end.y - active.start.y }
      if (Math.hypot(delta.x, delta.y) >= 6) active.moved = true
      if (active.anchors) {
        if (active.moved) useWallStore.getState().holdGroup(projectHoldDrag(
          active.anchors, delta, panelMeshes.current, camera, selectionOptions().canvasSize,
        ))
      } else setRectangle({ start: active.start, end })
    }
    const move = (event: PointerEvent) => {
      if (!gesture.current) { cursorAt(point(event)); return }
      if (event.pointerId !== gesture.current.pointerId) return
      stop(event)
      preview(point(event))
    }
    const up = (event: PointerEvent) => {
      const active = gesture.current
      if (!active || event.pointerId !== active.pointerId) return
      stop(event)
      const end = point(event)
      if (active.anchors) {
        preview(end)
        if (active.moved) useWallStore.getState().dropHold()
        cancel()
      } else {
        const options = selectionOptions()
        const tap = Math.hypot(end.x - active.start.x, end.y - active.start.y) < 6
        const hit = tap ? selectVisibleHoldAtPoint({ ...options, point: end }) : null
        const ids = tap ? (hit ? [hit] : []) : selectVisibleHoldCenters({ ...options, rectangle: { start: active.start, end } })
        cancel()
        useWallStore.getState().selectHolds(ids)
      }
      cursorAt(end)
    }
    const key = (event: KeyboardEvent) => {
      if (!gesture.current) return
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopImmediatePropagation()
        cancel()
      } else if ((event.metaKey || event.ctrlKey) && ['z', 'Z', 'y', 'Y'].includes(event.key)) cancel()
    }
    const pointerCancel = (event: PointerEvent) => {
      if (gesture.current?.pointerId === event.pointerId) cancel()
    }
    const unsubscribe = useWallStore.subscribe((state, previous) => {
      if (state.editorMode !== previous.editorMode || state.wall !== previous.wall || state.selectedHoldIds !== previous.selectedHoldIds) cancel()
    })
    canvas.addEventListener('pointerdown', down, true)
    window.addEventListener('pointerdown', additionalPointer, true)
    window.addEventListener('pointermove', move, true)
    window.addEventListener('pointerup', up, true)
    window.addEventListener('pointercancel', pointerCancel, true)
    canvas.addEventListener('lostpointercapture', pointerCancel)
    window.addEventListener('blur', cancel)
    window.addEventListener('keydown', key, true)
    return () => {
      unsubscribe()
      canvas.removeEventListener('pointerdown', down, true)
      window.removeEventListener('pointerdown', additionalPointer, true)
      window.removeEventListener('pointermove', move, true)
      window.removeEventListener('pointerup', up, true)
      window.removeEventListener('pointercancel', pointerCancel, true)
      canvas.removeEventListener('lostpointercapture', pointerCancel)
      window.removeEventListener('blur', cancel)
      window.removeEventListener('keydown', key, true)
      cancel()
    }
  }, [camera, gl.domElement, get, panelMeshes, setRectangle])

  return { rectangle, registerHoldMesh }
}
