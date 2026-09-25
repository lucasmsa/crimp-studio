import { useCallback, useEffect, useRef, useState } from 'react'
import type * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import { useWallStore } from '@/stores/wallStore'
import { holdDragAnchors, projectHoldDrag, selectVisibleHoldAtPoint, selectVisibleHoldCenters, type HoldDragAnchor, type SelectionRectangle } from '../utils/holdBoxSelection'
import { wallChangedBeyondMeasurements } from '../utils/wallMeasurement'
import { boxSelection, resolveSelectionGesture, selectionGestureCursor, tapSelection } from '../utils/wallGesture'

export type HoldSelectionRectangle = SelectionRectangle

/**
 * The selection gesture owns a press before orbit or padded hold hit areas see
 * it, whenever resolveSelectionGesture says the press is a box or a group carry.
 */
export function useHoldBoxSelection(panelMeshes: React.RefObject<Map<string, THREE.Mesh>>, onRectangleChange?: (rectangle: HoldSelectionRectangle | null) => void) {
  const { camera, gl, get } = useThree()
  const holdMeshes = useRef(new Map<string, THREE.Mesh>())
  const [rectangle, setLocalRectangle] = useState<HoldSelectionRectangle | null>(null)
  const setRectangle = useCallback((next: HoldSelectionRectangle | null) => {
    setLocalRectangle(next)
    onRectangleChange?.(next)
  }, [onRectangleChange])
  const gesture = useRef<{ pointerId: number; start: { x: number; y: number }; anchors: HoldDragAnchor[] | null; moved: boolean; additive: boolean } | null>(null)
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
    const modifiers = { shiftKey: false, additive: false }
    const gestureFor = (shiftKey: boolean, additive: boolean) => {
      const state = useWallStore.getState()
      return resolveSelectionGesture({ mode: state.editorMode, shiftKey, additive, selectedCount: state.selectedHoldIds.length })
    }
    const readModifiers = (event: { shiftKey: boolean; metaKey: boolean; ctrlKey: boolean }) => {
      modifiers.shiftKey = event.shiftKey
      modifiers.additive = event.metaKey || event.ctrlKey
    }
    const refreshCursor = () => {
      if (!gesture.current) canvas.style.setProperty('cursor', selectionGestureCursor(gestureFor(modifiers.shiftKey, modifiers.additive)))
    }
    const cancel = () => {
      const pointerId = gesture.current?.pointerId
      gesture.current = null
      useWallStore.getState().cancelHoldDrag()
      refreshCursor()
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
      /* Right and middle buttons belong to orbit (pan, dolly) in every tool */
      if (event.button !== 0) return
      const additive = event.metaKey || event.ctrlKey
      const kind = gestureFor(event.shiftKey, additive)
      if (!kind) return
      stop(event)
      if (gesture.current) { cancel(); return }
      if (event.isPrimary === false) return
      const controls = get().controls
      if (controls && 'enabled' in controls && typeof controls.enabled === 'boolean') {
        orbit.current = { controls: controls as { enabled: boolean }, enabled: controls.enabled }
        controls.enabled = false
      }
      const start = point(event)
      const state = useWallStore.getState()
      const dragging = kind === 'moveGroup'
      const selected = state.wall.holds.filter((hold) => state.selectedHoldIds.includes(hold.id))
      const anchors = dragging ? holdDragAnchors(selected, panelMeshes.current, camera, selectionOptions().canvasSize) : null
      // If a panel has not mounted yet, preserve selection but do not move a subset.
      gesture.current = { pointerId: event.pointerId, start, anchors: anchors?.length === selected.length ? anchors : dragging ? [] : null, moved: false, additive }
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
      readModifiers(event)
      if (!gesture.current) { refreshCursor(); return }
      if (event.pointerId !== gesture.current.pointerId) return
      stop(event)
      preview(point(event))
    }
    const up = (event: PointerEvent) => {
      const active = gesture.current
      if (!active || event.pointerId !== active.pointerId) return
      stop(event)
      const end = point(event)
      if (active.anchors) preview(end)
      const options = selectionOptions()
      const tap = !active.moved && Math.hypot(end.x - active.start.x, end.y - active.start.y) < 6
      const selectedIds = useWallStore.getState().selectedHoldIds
      if (tap) {
        const ids = tapSelection(selectVisibleHoldAtPoint({ ...options, point: end }), selectedIds, active.additive)
        cancel()
        useWallStore.getState().selectHolds(ids)
      } else if (active.anchors) {
        useWallStore.getState().dropHold()
        cancel()
      } else {
        const ids = boxSelection(selectVisibleHoldCenters({ ...options, rectangle: { start: active.start, end } }), selectedIds, active.additive)
        cancel()
        useWallStore.getState().selectHolds(ids)
      }
      readModifiers(event)
      refreshCursor()
    }
    const shift = (event: KeyboardEvent) => {
      if (!['Shift', 'Meta', 'Control'].includes(event.key)) return
      readModifiers(event)
      refreshCursor()
    }
    const blur = () => {
      modifiers.shiftKey = false
      modifiers.additive = false
      cancel()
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
      if (state.editorMode !== previous.editorMode || wallChangedBeyondMeasurements(state.wall, previous.wall) || state.selectedHoldIds !== previous.selectedHoldIds) cancel()
    })
    refreshCursor()
    canvas.addEventListener('pointerdown', down, true)
    window.addEventListener('pointerdown', additionalPointer, true)
    window.addEventListener('pointermove', move, true)
    window.addEventListener('pointerup', up, true)
    window.addEventListener('pointercancel', pointerCancel, true)
    canvas.addEventListener('lostpointercapture', pointerCancel)
    window.addEventListener('blur', blur)
    window.addEventListener('keydown', key, true)
    window.addEventListener('keydown', shift)
    window.addEventListener('keyup', shift)
    return () => {
      unsubscribe()
      canvas.removeEventListener('pointerdown', down, true)
      window.removeEventListener('pointerdown', additionalPointer, true)
      window.removeEventListener('pointermove', move, true)
      window.removeEventListener('pointerup', up, true)
      window.removeEventListener('pointercancel', pointerCancel, true)
      canvas.removeEventListener('lostpointercapture', pointerCancel)
      window.removeEventListener('blur', blur)
      window.removeEventListener('keydown', key, true)
      window.removeEventListener('keydown', shift)
      window.removeEventListener('keyup', shift)
      cancel()
      canvas.style.setProperty('cursor', '')
    }
  }, [camera, gl.domElement, get, panelMeshes, setRectangle])

  return { rectangle, registerHoldMesh }
}
