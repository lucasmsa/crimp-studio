import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { createDefaultWall, useWallStore } from '@/stores/wallStore'
import { resolveWallSurfaces } from '@crimp-studio/wall-geometry'
import { useWallSceneState } from '../useWallSceneState'
import { faceMount } from '@crimp-studio/wall-geometry'

const scene = vi.hoisted(() => ({
  canvas: null as HTMLCanvasElement | null,
  frames: [] as ((state: unknown, delta: number) => void)[],
}))
vi.mock('@react-three/fiber', () => ({
  useThree: () => ({ gl: { domElement: scene.canvas }, get: () => ({}) }),
  useFrame: (frame: (state: unknown, delta: number) => void) => { scene.frames.push(frame) },
  invalidate: vi.fn(),
}))

beforeEach(() => {
  scene.canvas = document.createElement('canvas')
  scene.frames = []
  useWallStore.getState().replaceWall(createDefaultWall())
})
afterEach(cleanup)

it('renders front and sides from the preview while keeping the document unchanged', () => {
  const original = useWallStore.getState().wall
  const faceId = original.faces.rootId
  const { result } = renderHook(() => useWallSceneState(vi.fn()))

  act(() => {
    useWallStore.getState().beginShape(faceId)
    useWallStore.getState().previewShape({ depth: 50, tilt: 0 })
  })

  expect(result.current.panels.length).toBeGreaterThan(1)
  expect(useWallStore.getState().wall).toBe(original)
  const side = result.current.panels.find((panel) => panel.face.kind === 'side')!
  expect(side.canBend).toBe(false)
  expect(result.current.panels.find((panel) => panel.face.kind === 'front')!.canBend).toBe(false)

  const group = new THREE.Group()
  side.groupRef(group)
  act(() => scene.frames.forEach((frame) => frame({}, 1 / 60)))
  expect(group.position.distanceTo(side.face.transform.position)).toBeLessThan(1e-8)
  expect(group.quaternion.angleTo(side.face.transform.quaternion)).toBeLessThan(1e-8)

  act(() => useWallStore.getState().cancelShape())
  expect(result.current.panels).toHaveLength(1)
})

it('keeps side hold identity and paint on the matching render surface', () => {
  const wall = useWallStore.getState().wall
  const faceId = wall.faces.rootId
  const sideId = `${faceId}:side:1`
  const shape = { depth: 50, tilt: 0, sideColors: { [sideId]: '#123456' } }
  const faces = { ...wall.faces, byId: { ...wall.faces.byId, [faceId]: { ...wall.faces.byId[faceId], shape } } }
  const side = resolveWallSurfaces(faces).byId[sideId]
  useWallStore.setState({ wall: { ...wall, faces, holds: [{
    id: 'side-hold', mount: faceMount(sideId), type: 'crimp', size: 1, u: 100, v: 20,
  }] } })

  const { result } = renderHook(() => useWallSceneState(vi.fn()))
  const rendered = result.current.panels.find((panel) => panel.face.id === sideId)!

  expect(rendered.face.color).toBe(side.color)
  expect(rendered.holds.map((hold) => hold.id)).toEqual(['side-hold'])
  expect(result.current.panels.find((panel) => panel.face.id === faceId)!.holds).toEqual([])
})

it('keeps a collapsed occupied side visible as a conflict without moving its hold', () => {
  const wall = useWallStore.getState().wall
  const faceId = wall.faces.rootId
  const sideId = `${faceId}:side:1`
  const faces = { ...wall.faces, byId: { ...wall.faces.byId, [faceId]: {
    ...wall.faces.byId[faceId], shape: { depth: 50, tilt: 0 },
  } } }
  useWallStore.setState({ wall: { ...wall, faces, holds: [{
    id: 'side-hold', mount: faceMount(sideId), type: 'crimp', size: 1, u: 250, v: 20,
    collisionBox: { halfW: 3, halfH: 3, depth: 3 },
  }] } })
  const before = useWallStore.getState().wall
  const { result } = renderHook(() => useWallSceneState(vi.fn()))

  act(() => {
    useWallStore.getState().beginShape(faceId)
    useWallStore.getState().previewShape({ depth: 0, tilt: 0 })
  })

  const ghost = result.current.panels.find((panel) => panel.face.id === sideId)!
  expect(ghost.isDoomed).toBe(true)
  expect(ghost.holds[0].id).toBe('side-hold')
  expect(ghost.blockingHoldIds).toContain('side-hold')
  const group = new THREE.Group()
  ghost.groupRef(group)
  act(() => scene.frames.forEach((frame) => frame({}, 1 / 60)))
  expect(group.position.distanceTo(ghost.face.transform.position)).toBeLessThan(1e-8)
  expect(useWallStore.getState().wall).toBe(before)
})

it('does not re-render the scene for store writes it does not draw', () => {
  let renders = 0
  renderHook(() => {
    renders += 1
    return useWallSceneState(vi.fn())
  })
  const before = renders

  act(() => {
    useWallStore.getState().setSelectedHoldType('crimp')
    useWallStore.getState().setEditorMode('shape')
  })

  expect(renders).toBe(before)
})

it('marks panels a clear trim carries away apart from shape conflicts', () => {
  const rootId = useWallStore.getState().wall.faces.rootId
  const state = useWallStore.getState()
  state.beginSeam('blade', rootId, [150, 250])
  useWallStore.getState().aimSeam([200, 250])
  useWallStore.getState().releaseSeam()
  const upperId = useWallStore.getState().selectedFaceId!
  useWallStore.getState().addHold(upperId, 150, 100)
  const holdId = useWallStore.getState().wall.holds[0].id
  const { result } = renderHook(() => useWallSceneState(vi.fn()))

  act(() => {
    useWallStore.getState().beginSeam('trim', rootId, [280, 100])
    useWallStore.getState().aimSeam([280, 160])
  })

  const upper = result.current.panels.find((panel) => panel.face.id === upperId)!
  expect(useWallStore.getState().drawnSeam?.leavingFaceIds).toContain(upperId)
  expect(upper.isCarried).toBe(true)
  expect(upper.isDoomed).toBe(false)
  expect(useWallStore.getState().drawnSeam?.leavingHoldIds).toContain(holdId)
  expect(upper.blockingHoldIds).not.toContain(holdId)
})

it('marks the panel a refused blade seam would split, while the seam is drawn', () => {
  const rootId = useWallStore.getState().wall.faces.rootId
  useWallStore.getState().beginSeam('blade', rootId, [150, 250])
  useWallStore.getState().aimSeam([200, 250])
  useWallStore.getState().releaseSeam()
  const upperId = useWallStore.getState().selectedFaceId!
  const { result } = renderHook(() => useWallSceneState(vi.fn()))

  act(() => {
    useWallStore.getState().beginSeam('blade', rootId, [280, 100])
    useWallStore.getState().aimSeam([280, 160])
  })

  const panelOf = (id: string) => result.current.panels.find((panel) => panel.face.id === id)!
  expect(useWallStore.getState().drawnSeam?.reason).toBe('child-in-the-way')
  expect(useWallStore.getState().drawnSeam?.blockedFaceIds).toEqual([upperId])
  expect(panelOf(upperId).isInTheWay).toBe(true)
  expect(panelOf(rootId).isInTheWay).toBe(false)

  act(() => useWallStore.getState().cancelSeam())

  expect(panelOf(upperId).isInTheWay).toBe(false)
})

it('hands each volume the holds bolted to it, so they turn and slide with its own springs (ADR-018)', () => {
  const wall = useWallStore.getState().wall
  const rootId = wall.faces.rootId
  useWallStore.setState({ wall: { ...wall, holds: [
    { id: 'box', mount: faceMount(rootId), type: 'volume', variant: 'vol_box', size: 10, u: 150, v: 200, rotation: 30 },
    { id: 'crimp', mount: { kind: 'volume', volumeId: 'box', facet: 2 }, type: 'crimp', variant: 'bh_5x5_01', size: 10, u: 0, v: 0 },
  ] } })
  const { result } = renderHook(() => useWallSceneState(vi.fn()))

  const panel = result.current.panels.find((entry) => entry.face.id === rootId)!

  expect(panel.riders.get('box')!.map((facet) => facet.holds.map((hold) => hold.id))).toEqual([['crimp']])
})
