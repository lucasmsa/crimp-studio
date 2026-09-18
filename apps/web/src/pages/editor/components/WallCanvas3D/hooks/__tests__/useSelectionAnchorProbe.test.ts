import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { createDefaultWall, useWallStore } from '@/stores/wallStore'
import { useSelectionAnchorProbe } from '../useSelectionAnchorProbe'
import { selectionAnchor } from '../../utils/selectionAnchor'

const scene = vi.hoisted(() => ({ camera: null as THREE.PerspectiveCamera | null, frame: () => {} }))
vi.mock('@react-three/fiber', () => ({
  useThree: (selector: (state: unknown) => unknown) => selector({ camera: scene.camera, size: { width: 800, height: 600 } }),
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
