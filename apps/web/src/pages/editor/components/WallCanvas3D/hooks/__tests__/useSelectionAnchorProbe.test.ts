import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { createDefaultWall, useWallStore } from '@/stores/wallStore'
import { useSelectionAnchorProbe } from '../useSelectionAnchorProbe'
import { selectionAnchor } from '../../utils/selectionAnchor'
import { faceMount } from '@crimp-studio/wall-geometry'

const scene = vi.hoisted(() => ({ camera: null as THREE.PerspectiveCamera | null, frame: () => {} }))
vi.mock('@react-three/fiber', () => ({
  useThree: (selector: (state: unknown) => unknown) => selector({ camera: scene.camera, size: { width: 800, height: 600 }, invalidate: () => {} }),
  useFrame: (frame: () => void) => { scene.frame = frame },
}))
beforeEach(() => {
  scene.camera = new THREE.PerspectiveCamera(50, 800 / 600, 0.1, 100)
  scene.camera.position.set(0, 0, 10)
  scene.camera.updateMatrixWorld()
  useWallStore.getState().replaceWall(createDefaultWall())
})
afterEach(cleanup)

it('projects a side selection and hides its anchor when a preview collapses that side', () => {
  const wall = useWallStore.getState().wall
  const id = wall.faces.rootId
  useWallStore.setState({ wall: { ...wall, faces: { ...wall.faces, byId: { ...wall.faces.byId,
    [id]: { ...wall.faces.byId[id], shape: { depth: 100, taper: 1, tilt: 0 } },
  } } }, selectedFaceId: `${id}:side:1:0` })
  renderHook(() => useSelectionAnchorProbe())
  act(() => scene.frame())

  expect(selectionAnchor.onScreen).toBe(true)
  expect(Number.isFinite(selectionAnchor.x)).toBe(true)

  act(() => {
    useWallStore.getState().beginShape(id)
    useWallStore.getState().previewShape({ depth: 0, taper: 1, tilt: 0 })
  })
  act(() => scene.frame())
  expect(selectionAnchor.onScreen).toBe(false)
})

it('projects a group anchor between its selected holds', () => {
  const wall = useWallStore.getState().wall
  const holds = [100, 300].map((u, index) => ({ id: `hold-${index}`, mount: faceMount(wall.faces.rootId), type: 'crimp' as const, u, v: 200, size: 10 }))
  useWallStore.setState({ wall: { ...wall, holds }, selectedHoldIds: [holds[0].id] })
  renderHook(() => useSelectionAnchorProbe())
  act(() => scene.frame())
  const left = selectionAnchor.x
  act(() => useWallStore.getState().selectHold(holds[1].id))
  act(() => scene.frame())
  const right = selectionAnchor.x
  act(() => useWallStore.getState().selectHolds(holds.map((hold) => hold.id)))
  act(() => scene.frame())
  expect(selectionAnchor.x).toBeCloseTo((left + right) / 2)
  expect(selectionAnchor.onScreen).toBe(true)
})

it('follows all preview members and restores the cord when movement is cancelled', () => {
  const wall = useWallStore.getState().wall
  const holds = [100, 200].map((u, index) => ({ id: `hold-${index}`, mount: faceMount(wall.faces.rootId), type: 'crimp' as const, u, v: 200, size: 10 }))
  useWallStore.setState({ wall: { ...wall, holds }, selectedHoldIds: holds.map((hold) => hold.id) })
  renderHook(() => useSelectionAnchorProbe())
  act(() => scene.frame())
  const original = selectionAnchor.x
  act(() => useWallStore.getState().holdGroup(holds.map((hold) => ({ id: hold.id, faceId: wall.faces.rootId, u: hold.u + 50, v: hold.v, onWall: true }))))
  act(() => scene.frame())
  expect(selectionAnchor.x).toBeGreaterThan(original)
  act(() => useWallStore.getState().cancelHoldDrag())
  act(() => scene.frame())
  expect(selectionAnchor.x).toBeCloseTo(original)
})

it('frames a selected group on screen, and leaves one selected hold unframed', () => {
  const wall = useWallStore.getState().wall
  const holds = [100, 300].map((u, index) => ({ id: `hold-${index}`, mount: faceMount(wall.faces.rootId), type: 'crimp' as const, u, v: 200, size: 10 }))
  useWallStore.setState({ wall: { ...wall, holds }, selectedHoldIds: [holds[0].id] })
  renderHook(() => useSelectionAnchorProbe())
  act(() => scene.frame())
  const left = selectionAnchor.x
  expect(selectionAnchor.frame).toBeNull()
  /* One hold publishes its own disc, for its resize handles (ADR-019) */
  expect(selectionAnchor.hold).toMatchObject({ x: left, y: selectionAnchor.y })
  expect(selectionAnchor.hold!.r).toBeGreaterThan(0)

  act(() => useWallStore.getState().selectHold(holds[1].id))
  act(() => scene.frame())
  const right = selectionAnchor.x
  act(() => useWallStore.getState().selectHolds(holds.map((hold) => hold.id)))
  act(() => scene.frame())

  const frame = selectionAnchor.frame
  expect(frame).not.toBeNull()
  expect(selectionAnchor.hold).toBeNull()
  expect(frame!.left).toBeLessThan(left)
  expect(frame!.right).toBeGreaterThan(right)
  expect(frame!.top).toBeLessThan(selectionAnchor.y)
  expect(frame!.bottom).toBeGreaterThan(selectionAnchor.y)
})

