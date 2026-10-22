import { useCallback, useEffect, useRef } from 'react'
import type * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import { useWallStore, type Hold } from '@/stores/wallStore'
import { useSelectionRectangleStore } from '@/stores/selectionRectangle'
import { useHandPanStore } from '@/stores/handPan'
import { projectHoldDrag, selectionDragAnchors, selectVisibleHoldAtPoint, selectVisibleHoldCenters, type HoldDragAnchor, type SelectionRectangle } from '../utils/holdBoxSelection'
import { wallChangedBeyondMeasurements } from '../utils/wallMeasurement'
import { boxSelection, resolveSelectionGesture, selectionGestureCursor, tapSelection, type PressTarget } from '../utils/wallGesture'

export type HoldSelectionRectangle = SelectionRectangle

/**
 * The selection gesture owns a press before orbit or padded hold hit areas see
 * it, whenever resolveSelectionGesture says the press is a box or a group carry.
 */
export function useHoldBoxSelection(panelMeshes: React.RefObject<Map<string, THREE.Mesh>>) {
  const { camera, gl, get } = useThree()
  const holdMeshes = useRef(new Map<string, THREE.Mesh>())
  /* Through the store, not state: a box grows on every pointer move, and only
     the overlay that draws it should re-render */
  const setRectangle = useSelectionRectangleStore.getState().setRectangle
  const gesture = useRef<{ pointerId: number; start: { x: number; y: number }; anchors: HoldDragAnchor[] | null; standing: Hold[]; moved: boolean; additive: boolean } | null>(null)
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
    let hover: { x: number; y: number } | null = null
    /* Only Select with a selection, or Place Holds with a group, asks what is
       under the pointer; every other case decides without a hit test */
    const pressAt = (at: { x: number; y: number } | null): { target: PressTarget; id: string | null } => {
      const state = useWallStore.getState()
      const selectedCount = state.selectedHoldIds.length
      const asks = (state.editorMode === 'select' && selectedCount > 0) || (state.editorMode === 'holds' && selectedCount > 1)
      if (!asks || !at) return { target: null, id: null }
      const id = selectVisibleHoldAtPoint({ ...selectionOptions(), point: at })
      if (!id) return { target: null, id: null }
      return { target: state.selectedHoldIds.includes(id) ? 'selected' : 'other', id }
    }
    const gestureFor = (shiftKey: boolean, additive: boolean, pressed: PressTarget) => {
      const state = useWallStore.getState()
      return resolveSelectionGesture({ mode: state.editorMode, shiftKey, additive, selectedCount: state.selectedHoldIds.length, pressed })
    }
    const readModifiers = (event: { shiftKey: boolean; metaKey: boolean; ctrlKey: boolean }) => {
      modifiers.shiftKey = event.shiftKey
      modifiers.additive = event.metaKey || event.ctrlKey
    }
    const refreshCursor = () => {
      if (gesture.current) return
      const pressed = modifiers.shiftKey || modifiers.additive ? null : pressAt(hover).target
      canvas.style.setProperty('cursor', selectionGestureCursor(gestureFor(modifiers.shiftKey, modifiers.additive, pressed)))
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
      /* Right and middle buttons belong to orbit, both as a pan, in every tool */
      if (event.button !== 0) return
      /* Space held: the hand has the press, as a pan */
      if (useHandPanStore.getState().space) return
      const additive = event.metaKey || event.ctrlKey
      const start = point(event)
      const press = event.shiftKey || additive ? { target: null, id: null } : pressAt(start)
      const kind = gestureFor(event.shiftKey, additive, press.target)
      if (!kind) return
      stop(event)
      if (gesture.current) { cancel(); return }
      if (event.isPrimary === false) return
      /* Grab what you press: a hold outside the selection becomes the selection
         before it is carried, so the card and the cord follow it */
      if (kind === 'moveHold' && press.id) useWallStore.getState().selectHolds([press.id])
      const controls = get().controls
      if (controls && 'enabled' in controls && typeof controls.enabled === 'boolean') {
        orbit.current = { controls: controls as { enabled: boolean }, enabled: controls.enabled }
        controls.enabled = false
      }
      const state = useWallStore.getState()
      const dragging = kind !== 'rectangle'
      const anchors = dragging ? selectionDragAnchors(state.wall.holds, state.selectedHoldIds, panelMeshes.current, camera, selectionOptions().canvasSize) : null
      const carried = new Set(anchors?.map((anchor) => anchor.id))
      // If a panel has not mounted yet, preserve selection but do not move a subset.
      gesture.current = {
        pointerId: event.pointerId, start, anchors: dragging ? anchors ?? [] : null,
        standing: state.wall.holds.filter((hold) => !carried.has(hold.id)), moved: false, additive,
      }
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
          active.anchors, delta, panelMeshes.current, camera, selectionOptions().canvasSize, active.standing,
        ))
      } else setRectangle({ start: active.start, end })
    }
    const move = (event: PointerEvent) => {
      readModifiers(event)
      const at = point(event)
      const bounds = canvas.getBoundingClientRect()
      hover = at.x >= 0 && at.y >= 0 && at.x <= bounds.width && at.y <= bounds.height ? at : null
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

  return { registerHoldMesh }
}
