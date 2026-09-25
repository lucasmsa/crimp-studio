import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { createDefaultWall, useWallStore } from '@/stores/wallStore'
import { rectOutline, WALL_DEPTH } from '@crimp-studio/wall-geometry'
import { useEditorCamera } from '../useEditorCamera'
import { CAMERA } from '../../constants/editor3d'

const scene = vi.hoisted(() => ({
  camera: null as THREE.PerspectiveCamera | null,
  canvas: null as HTMLCanvasElement | null,
  frames: [] as ((state: unknown, delta: number) => void)[],
}))
vi.mock('@react-three/fiber', () => ({
  useThree: () => ({ camera: scene.camera, gl: { domElement: scene.canvas } }),
  useFrame: (frame: (state: unknown, delta: number) => void) => { scene.frames.push(frame) },
}))

beforeEach(() => {
  scene.camera = new THREE.PerspectiveCamera(CAMERA.FOV, 1, 0.1, 100)
  scene.camera.position.set(0, 0, 10)
  scene.canvas = document.createElement('canvas')
  scene.frames = []
  useWallStore.getState().replaceWall(createDefaultWall())
})
afterEach(cleanup)

function pullRoot(depth: number) {
  const wall = useWallStore.getState().wall
  const id = wall.faces.rootId
  useWallStore.setState({ wall: { ...wall, faces: { ...wall.faces, byId: {
    ...wall.faces.byId, [id]: { ...wall.faces.byId[id], shape: { depth, taper: 1, tilt: 0 } },
  } } } })
}

function settle() {
  act(() => {
    for (let i = 0; i < 4; i++) scene.frames.slice(-2).forEach((frame) => frame({}, 1))
  })
}

it('centers a recess behind the original sheet', () => {
  pullRoot(-200)
  const { result } = renderHook(() => useEditorCamera())

  settle()

  expect(result.current.z).toBeCloseTo(-1 + WALL_DEPTH / 2)
})

it('refits when equal depth changes from outward to inward', () => {
  pullRoot(200)
  const { result } = renderHook(() => useEditorCamera())
  settle()
  expect(result.current.z).toBeCloseTo(1 + WALL_DEPTH / 2)

  act(() => pullRoot(-200))
  settle()

  expect(result.current.z).toBeCloseTo(-1 + WALL_DEPTH / 2)
})

it('fits expanded taper width rather than the original sheet width', () => {
  const wall = useWallStore.getState().wall
  const root = wall.faces.byId[wall.faces.rootId]
  useWallStore.setState({ wall: { ...wall, faces: { rootId: root.id, byId: {
    [root.id]: { ...root, outline: rectOutline(400, 300), childIds: ['top'] },
    top: { id: 'top', parentId: root.id, seamEdge: 2, outline: rectOutline(400, 200),
      angle: 0, color: root.color, childIds: [], shape: { depth: 100, taper: 1.5, tilt: 0 } },
  } } } })
  const { result } = renderHook(() => useEditorCamera())

  settle()

  const expectedDistance = 6 / (2 * Math.tan(THREE.MathUtils.degToRad(CAMERA.FOV) / 2)) * 1.15 + 0.5
  expect(scene.camera!.position.distanceTo(result.current)).toBeCloseTo(expectedDistance)
})

it('backs off far enough on a portrait screen to keep the wall width in view', () => {
  scene.camera!.aspect = 390 / 700
  scene.camera!.updateProjectionMatrix()
  const { result } = renderHook(() => useEditorCamera())

  settle()

  const halfWidth = 2
  const horizontalHalfFov = Math.atan(Math.tan(THREE.MathUtils.degToRad(CAMERA.FOV) / 2) * scene.camera!.aspect)
  const distance = scene.camera!.position.distanceTo(result.current)
  expect(Math.atan(halfWidth / distance)).toBeLessThan(horizontalHalfFov)
})
