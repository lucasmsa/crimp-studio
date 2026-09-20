import { useCallback, useEffect, useRef, useState } from 'react'
import type * as THREE from 'three'
import { useThree } from '@react-three/fiber'
import { useWallStore } from '@/stores/wallStore'
import { selectVisibleHoldAtPoint, selectVisibleHoldCenters, type SelectionRectangle } from '../utils/holdBoxSelection'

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
  const gesture = useRef<{ pointerId: number; start: { x: number; y: number } } | null>(null)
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
    const cancel = () => {
      const pointerId = gesture.current?.pointerId
      gesture.current = null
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
      gesture.current = { pointerId: event.pointerId, start }
      setRectangle({ start, end: start })
      canvas.setPointerCapture?.(event.pointerId)
    }
    const additionalPointer = (event: PointerEvent) => {
      if (!gesture.current || event.pointerId === gesture.current.pointerId) return
      stop(event)
      cancel()
    }
    const move = (event: PointerEvent) => {
      if (!gesture.current || event.pointerId !== gesture.current.pointerId) return
      stop(event)
      setRectangle({ start: gesture.current.start, end: point(event) })
    }
    const up = (event: PointerEvent) => {
      if (!gesture.current || event.pointerId !== gesture.current.pointerId) return
      stop(event)
      const selection = { start: gesture.current.start, end: point(event) }
      const bounds = canvas.getBoundingClientRect()
      const state = useWallStore.getState()
      const liveHolds = new Map([...holdMeshes.current].filter(([id]) =>
        state.wall.holds.some((hold) => hold.id === id) && !state.deletingHoldIds.includes(id)))
      const options = { camera, canvasSize: { width: bounds.width, height: bounds.height }, holdMeshes: liveHolds, panelMeshes: panelMeshes.current.values() }
      const tap = Math.hypot(selection.end.x - selection.start.x, selection.end.y - selection.start.y) < 6
      const hit = tap ? selectVisibleHoldAtPoint({ ...options, point: selection.end }) : null
      const ids = tap ? (hit ? [hit] : []) : selectVisibleHoldCenters({ ...options, rectangle: selection })
      cancel()
      state.selectHolds(ids)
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
      if (state.editorMode !== previous.editorMode || state.wall !== previous.wall) cancel()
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
