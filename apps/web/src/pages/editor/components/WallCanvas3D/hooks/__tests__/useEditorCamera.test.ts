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
  controls: null as { target: THREE.Vector3 } | null,
  invalidate: vi.fn(),
}))
vi.mock('@react-three/fiber', () => ({
  useThree: () => ({ camera: scene.camera, gl: { domElement: scene.canvas }, get: () => ({ controls: scene.controls }), invalidate: scene.invalidate }),
  useFrame: (frame: (state: unknown, delta: number) => void) => { scene.frames.push(frame) },
}))

beforeEach(() => {
  scene.camera = new THREE.PerspectiveCamera(CAMERA.FOV, 1, 0.1, 100)
  scene.camera.position.set(0, 0, 10)
  scene.canvas = document.createElement('canvas')
  scene.frames = []
  scene.controls = null
  scene.invalidate = vi.fn()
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
    for (let i = 0; i < 4; i++) scene.frames.slice(-2).forEach((frame) => frame({ invalidate: scene.invalidate }, 1))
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

it('frames the whole wall straight on when asked, from wherever the camera was turned', () => {
  const { result } = renderHook(() => useEditorCamera())
  settle()
  const fitted = scene.camera!.position.distanceTo(result.current)
  act(() => scene.camera!.position.set(result.current.x + 3, result.current.y + 1, result.current.z + 0.5))

  act(() => useWallStore.getState().requestCamera('frameWall'))
  settle()

  const direction = scene.camera!.position.clone().sub(result.current).normalize()
  expect(direction.z).toBeCloseTo(1, 2)
  expect(scene.camera!.position.distanceTo(result.current)).toBeCloseTo(fitted, 2)
})

it('turns toward the selected panel again when asked after the hand moved the camera', () => {
  const state = useWallStore.getState()
  state.beginSeam('blade', state.wall.faces.rootId, [150, 250])
  useWallStore.getState().aimSeam([200, 250])
  useWallStore.getState().releaseSeam()
  const roofId = useWallStore.getState().selectedFaceId!
  useWallStore.getState().setFaceAngle(roofId, 90)
  act(() => useWallStore.getState().selectFace(null))
  const { result } = renderHook(() => useEditorCamera())
  settle()
  act(() => useWallStore.getState().selectFace(roofId))
  settle()
  const aimed = scene.camera!.position.clone().sub(result.current).normalize()
  expect(Math.abs(aimed.y)).toBeGreaterThan(0.2)

  act(() => {
    scene.canvas!.dispatchEvent(new Event('pointerdown'))
    scene.camera!.position.set(result.current.x, result.current.y, result.current.z + 8)
  })
  act(() => useWallStore.getState().requestCamera('aimAtPanel'))
  settle()

  const again = scene.camera!.position.clone().sub(result.current).normalize()
  expect(again.angleTo(aimed)).toBeLessThan(0.05)
})

it('brings a panned orbit target back to the wall on reset, so the camera looks at it', () => {
  scene.controls = { target: new THREE.Vector3() }
  const { result } = renderHook(() => useEditorCamera())
  settle()
  const center = result.current.clone()
  act(() => {
    scene.controls!.target.set(center.x - 0.9, center.y + 0.2, center.z)
    scene.camera!.position.x -= 0.9
  })

  act(() => useWallStore.getState().requestCamera('frameWall'))
  settle()

  expect(scene.controls.target.distanceTo(center)).toBeLessThan(1e-3)
  expect(scene.camera!.position.clone().sub(scene.controls.target).normalize().z).toBeCloseTo(1, 2)
})

function frames(count: number, delta: number) {
  act(() => {
    for (let i = 0; i < count; i++) scene.frames.slice(-2).forEach((frame) => frame({ invalidate: scene.invalidate }, delta))
  })
}

it('lets go of a reset the moment the hand presses the canvas', () => {
  const { result } = renderHook(() => useEditorCamera())
  settle()
  act(() => scene.camera!.position.set(result.current.x + 3, result.current.y + 1, result.current.z + 2))
  act(() => useWallStore.getState().requestCamera('frameWall'))
  frames(3, 1 / 60)

  act(() => { scene.canvas!.dispatchEvent(new Event('pointerdown')) })
  const grabbed = scene.camera!.position.clone()
  frames(60, 1 / 60)

  expect(scene.camera!.position.distanceTo(grabbed)).toBeLessThan(1e-6)
})

it('finishes Reset view in about half a second at 60 frames a second', () => {
  const { result } = renderHook(() => useEditorCamera())
  settle()
  const fitted = scene.camera!.position.distanceTo(result.current)
  act(() => scene.camera!.position.set(result.current.x + 3, result.current.y + 1, result.current.z + 2))
  act(() => useWallStore.getState().requestCamera('frameWall'))

  let seconds = 0
  const framed = () => {
    const offset = scene.camera!.position.clone().sub(result.current)
    return offset.clone().normalize().z > 0.999 && Math.abs(offset.length() - fitted) < fitted * 0.01
  }
  while (!framed() && seconds < 5) {
    frames(1, 1 / 60)
    seconds += 1 / 60
  }

  expect(seconds).toBeGreaterThan(0.3)
  expect(seconds).toBeLessThan(0.7)
})

it('asks for the next frame while Reset view travels and stops once it has landed', () => {
  const { result } = renderHook(() => useEditorCamera())
  settle()
  act(() => scene.camera!.position.set(result.current.x + 3, result.current.y + 1, result.current.z + 2))
  act(() => useWallStore.getState().requestCamera('frameWall'))

  scene.invalidate.mockClear()
  frames(3, 1 / 60)
  expect(scene.invalidate).toHaveBeenCalledTimes(3)

  frames(120, 1 / 60)
  scene.invalidate.mockClear()
  frames(3, 1 / 60)
  expect(scene.invalidate).not.toHaveBeenCalled()
})

it('asks for a frame when Reset view is asked for, without waiting on another frame', () => {
  renderHook(() => useEditorCamera())
  settle()
  scene.invalidate.mockClear()

  act(() => useWallStore.getState().requestCamera('frameWall'))

  expect(scene.invalidate).toHaveBeenCalled()
})

it('asks for a frame when a panel is selected that the camera turns toward', () => {
  const state = useWallStore.getState()
  state.beginSeam('blade', state.wall.faces.rootId, [150, 250])
  useWallStore.getState().aimSeam([200, 250])
  useWallStore.getState().releaseSeam()
  const roofId = useWallStore.getState().selectedFaceId!
  useWallStore.getState().setFaceAngle(roofId, 90)
  act(() => useWallStore.getState().selectFace(null))
  renderHook(() => useEditorCamera())
  settle()
  scene.invalidate.mockClear()

  act(() => useWallStore.getState().selectFace(roofId))

  expect(scene.invalidate).toHaveBeenCalled()
})

it('moves with the wall when it re-centres on a new size, so the view does not jump (ADR-020)', () => {
  scene.controls = { target: new THREE.Vector3(0.2, 0.1, 0) }
  const { result } = renderHook(() => useEditorCamera())
  const position = scene.camera!.position.clone()
  const target = scene.controls.target.clone()

  act(() => useWallStore.setState({ cameraRequest: { kind: 'shift', offset: [0.5, -0.25, 0], id: 99 } }))

  expect(scene.camera!.position.toArray()).toEqual(position.add(new THREE.Vector3(0.5, -0.25, 0)).toArray())
  expect(scene.controls.target.toArray()).toEqual(target.clone().add(new THREE.Vector3(0.5, -0.25, 0)).toArray())
  expect(result.current.toArray()).toEqual(scene.controls.target.toArray())
  expect(scene.invalidate).toHaveBeenCalled()
})
