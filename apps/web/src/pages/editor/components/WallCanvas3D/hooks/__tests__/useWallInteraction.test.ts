import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import type { ThreeEvent } from '@react-three/fiber'
import { createDefaultWall, useWallStore } from '@/stores/wallStore'
import { useWallInteraction } from '../useWallInteraction'
import { useEditorKeyboard } from '../useEditorKeyboard'
import { faceMount } from '@crimp-studio/wall-geometry'
import { measureHoldFootprint } from '../../utils/holdFootprint'
import { TNUT_PITCH_CM } from '../../utils/seamSnap'

/** The k-th T-nut from the panel's corner, in cm: where a dropped hold bolts (ADR-025) */
const nut = (k: number) => (k + 0.5) * TNUT_PITCH_CM

const scene = vi.hoisted(() => ({
  canvas: null as HTMLCanvasElement | null,
  camera: null as THREE.PerspectiveCamera | null,
  controls: { enabled: true },
  frame: () => {},
  invalidate: vi.fn(),
}))

vi.mock('@react-three/fiber', () => ({
  useThree: () => ({
    camera: scene.camera,
    gl: { domElement: scene.canvas },
    get: () => ({ controls: scene.controls }),
  }),
  useFrame: (frame: () => void) => { scene.frame = frame },
  invalidate: () => scene.invalidate(),
}))

function pointerEvent(type: string, clientY = 200, options: PointerEventInit = {}) {
  const nativeEvent = new MouseEvent(type, { clientX: 200, clientY, button: 0, ...options })
  Object.defineProperties(nativeEvent, {
    pointerId: { value: options.pointerId ?? 1 },
    isPrimary: { value: options.isPrimary ?? true },
  })
  return nativeEvent
}

function press(clientY = 200, options: PointerEventInit = {}) {
  return {
    stopPropagation: vi.fn(),
    point: new THREE.Vector3(1, 2, 0),
    nativeEvent: pointerEvent('pointerdown', clientY, options),
  } as unknown as ThreeEvent<PointerEvent>
}

function move(clientY: number) {
  act(() => {
    scene.canvas!.dispatchEvent(new MouseEvent('pointermove', { clientX: 200, clientY, bubbles: true }))
    scene.frame()
  })
}

function mountInteraction() {
  const hook = renderHook(() => useWallInteraction())
  const faceId = useWallStore.getState().wall.faces.rootId
  hook.result.current.registerFaceMesh(faceId)(new THREE.Mesh())
  return { ...hook, faceId }
}

describe('panel bend interaction', () => {
  beforeEach(() => {
    scene.canvas = document.createElement('canvas')
    document.body.append(scene.canvas)
    scene.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
    scene.camera.position.set(0, 0, 6)
    scene.camera.updateMatrixWorld()
    scene.controls.enabled = true
    useWallStore.getState().replaceWall(createDefaultWall())
    useWallStore.getState().setEditorMode('shape')
    useWallStore.getState().selectFace(null)
    useWallStore.temporal.getState().clear()
  })

  afterEach(() => {
    cleanup()
    scene.canvas!.remove()
    vi.restoreAllMocks()
  })

  it.each(['front', 'side'])('selects a shaped %s without arming a bend', (kind) => {
    const { result, faceId } = mountInteraction()
    const wall = useWallStore.getState().wall
    act(() => useWallStore.setState({ wall: {
      ...wall,
      faces: { ...wall.faces, byId: { ...wall.faces.byId, [faceId]: {
        ...wall.faces.byId[faceId], shape: { depth: 100, tilt: 0 },
      } } },
    } }))
    const target = kind === 'front' ? faceId : `${faceId}:side:1`
    result.current.registerFaceMesh(target)(new THREE.Mesh())

    act(() => result.current.handleFacePointerDown(target)(press()))
    act(() => window.dispatchEvent(new MouseEvent('pointerup', { clientX: 200, clientY: 200 })))

    expect(scene.controls.enabled).toBe(true)
    expect(useWallStore.getState().selectedFaceId).toBe(target)
    expect(useWallStore.getState().wall.faces.byId[faceId].angle).toBe(0)
  })

  it('holds the camera and draws a refused seam on a shaped branch, cutting nothing', () => {
    const { result, faceId } = mountInteraction()
    useWallStore.getState().beginShape(faceId)
    useWallStore.getState().previewShape({ depth: 50, tilt: 0 })
    useWallStore.getState().commitShape()
    useWallStore.getState().setEditorMode('blade')
    const wall = useWallStore.getState().wall
    const sideId = `${faceId}:side:1`
    const side = new THREE.Mesh(new THREE.PlaneGeometry(20, 20))
    side.updateMatrixWorld()
    result.current.registerFaceMesh(sideId)(side)

    act(() => result.current.handleFacePointerDown(sideId)(press()))

    expect(useWallStore.getState().drawnSeam).not.toBeNull()
    expect(result.current.isDragging.current).toBe(true)
    act(() => window.dispatchEvent(new MouseEvent('pointerup', { clientX: 200, clientY: 200 })))
    expect(useWallStore.getState().drawnSeam).toBeNull()
    expect(useWallStore.getState().wall).toBe(wall)
    expect(result.current.isDragging.current).toBe(false)
  })

  it.each(['blade', 'trim'] as const)('locks orbit on the press of a %s seam and restores it on release', (tool) => {
    const { result, faceId } = mountInteraction()
    useWallStore.getState().setEditorMode(tool)
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(20, 20))
    panel.updateMatrixWorld()
    result.current.registerFaceMesh(faceId)(panel)

    act(() => result.current.handleFacePointerDown(faceId)(press()))
    expect(scene.controls.enabled).toBe(false)

    act(() => window.dispatchEvent(new MouseEvent('pointerup', { clientX: 200, clientY: 200 })))
    expect(scene.controls.enabled).toBe(true)
  })

  it('does not arm a blade on a side that does not exist', () => {
    const { result, faceId } = mountInteraction()
    useWallStore.getState().setEditorMode('blade')
    const sideId = `${faceId}:side:1`
    result.current.registerFaceMesh(sideId)(new THREE.Mesh())

    act(() => result.current.handleFacePointerDown(sideId)(press()))
    move(160)

    expect(useWallStore.getState().drawnSeam).toBeNull()
    expect(result.current.isDragging.current).toBe(false)
  })

  it('locks orbit on the press, preserves taps, and restores orbit on release', () => {
    const { result, faceId } = mountInteraction()

    act(() => result.current.handleFacePointerDown(faceId)(press()))

    expect(scene.controls.enabled).toBe(false)
    expect(result.current.isDragging.current).toBe(true)
    expect(useWallStore.getState().wall.faces.byId[faceId].angle).toBe(0)

    act(() => window.dispatchEvent(new MouseEvent('pointerup', { clientX: 200, clientY: 200 })))

    expect(scene.controls.enabled).toBe(true)
    expect(result.current.isDragging.current).toBe(false)
    expect(useWallStore.getState().selectedFaceId).toBe(faceId)
    expect(useWallStore.getState().wall.faces.byId[faceId].angle).toBe(0)
  })

  it('starts from the pressed angle and moves up toward overhang after the tap threshold', () => {
    const { result, faceId } = mountInteraction()
    useWallStore.getState().setFaceAngle(faceId, 20)
    act(() => result.current.handleFacePointerDown(faceId)(press()))

    move(197)
    expect(useWallStore.getState().wall.faces.byId[faceId].angle).toBe(20)
    move(190)

    const first = useWallStore.getState().wall.faces.byId[faceId].angle
    expect(first).toBeGreaterThan(20)
    expect(first).toBeLessThan(25)

    move(180)
    expect(useWallStore.getState().wall.faces.byId[faceId].angle - 20).toBeCloseTo(2 * (first - 20))
  })

  it.each(['pointercancel', 'blur'])('restores orbit and stops bending on %s', (eventName) => {
    const { result, faceId } = mountInteraction()
    act(() => result.current.handleFacePointerDown(faceId)(press()))
    move(180)

    act(() => window.dispatchEvent(new Event(eventName)))
    const stoppedAt = useWallStore.getState().wall.faces.byId[faceId].angle
    move(160)

    expect(scene.controls.enabled).toBe(true)
    expect(result.current.isDragging.current).toBe(false)
    expect(useWallStore.getState().wall.faces.byId[faceId].angle).toBe(stoppedAt)
  })

  it('restores orbit when the editor unmounts during a press', () => {
    const { result, faceId, unmount } = mountInteraction()
    act(() => result.current.handleFacePointerDown(faceId)(press()))
    expect(scene.controls.enabled).toBe(false)

    unmount()

    expect(scene.controls.enabled).toBe(true)
  })

  it('leaves ordinary orbit available from a panel in holds mode', () => {
    useWallStore.getState().setEditorMode('holds')
    const { result, faceId } = mountInteraction()
    act(() => result.current.handleFacePointerDown(faceId)(press()))
    move(180)

    expect(scene.controls.enabled).toBe(true)
    expect(result.current.isDragging.current).toBe(false)
    expect(useWallStore.getState().wall.faces.byId[faceId].angle).toBe(0)
  })

  it('uses the release position even when no frame ran after the last pointer movement', () => {
    const { result, faceId } = mountInteraction()
    act(() => result.current.handleFacePointerDown(faceId)(press()))
    move(180)
    const beforeRelease = useWallStore.getState().wall.faces.byId[faceId].angle

    act(() => window.dispatchEvent(new MouseEvent('pointerup', { clientX: 200, clientY: 160 })))

    expect(useWallStore.getState().wall.faces.byId[faceId].angle).toBeCloseTo(2 * beforeRelease)
  })

  it('undoes a bend with a pause in one step', () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(1000)
    const { result, faceId } = mountInteraction()
    act(() => result.current.handleFacePointerDown(faceId)(press()))
    move(180)
    now.mockReturnValue(2000)
    move(160)
    act(() => window.dispatchEvent(new MouseEvent('pointerup', { clientX: 200, clientY: 160 })))

    act(() => useWallStore.temporal.getState().undo())

    expect(useWallStore.getState().wall.faces.byId[faceId].angle).toBe(0)
  })

  it('keeps separate presses as separate undo steps even when they happen quickly', () => {
    vi.spyOn(Date, 'now').mockReturnValue(1000)
    const { result, faceId } = mountInteraction()
    act(() => result.current.handleFacePointerDown(faceId)(press()))
    move(180)
    act(() => window.dispatchEvent(new MouseEvent('pointerup', { clientX: 200, clientY: 180 })))
    const afterFirst = useWallStore.getState().wall.faces.byId[faceId].angle
    act(() => result.current.handleFacePointerDown(faceId)(press()))
    move(180)
    act(() => window.dispatchEvent(new MouseEvent('pointerup', { clientX: 200, clientY: 180 })))

    act(() => useWallStore.temporal.getState().undo())
    expect(useWallStore.getState().wall.faces.byId[faceId].angle).toBe(afterFirst)
    act(() => useWallStore.temporal.getState().undo())
    expect(useWallStore.getState().wall.faces.byId[faceId].angle).toBe(0)
  })

  it('does not create an undo entry when a drag never changes the angle', () => {
    const { result, faceId } = mountInteraction()
    act(() => result.current.handleFacePointerDown(faceId)(press()))
    act(() => {
      scene.canvas!.dispatchEvent(new MouseEvent('pointermove', { clientX: 220, clientY: 200 }))
      scene.frame()
      window.dispatchEvent(new MouseEvent('pointerup', { clientX: 220, clientY: 200 }))
    })

    expect(useWallStore.temporal.getState().pastStates).toHaveLength(0)
    expect(useWallStore.getState().wall.faces.byId[faceId].angle).toBe(0)
  })

  it.each([[0, 0, 6], [4, 3, 8], [-4, 2, 8]])('bends the same amount from camera position (%s, %s, %s)', (x, y, z) => {
    scene.camera!.position.set(x, y, z)
    scene.camera!.lookAt(0, 0, 0)
    scene.camera!.updateMatrixWorld()
    const { result, faceId } = mountInteraction()
    act(() => result.current.handleFacePointerDown(faceId)(press()))

    move(160)

    expect(useWallStore.getState().wall.faces.byId[faceId].angle).toBe(10)
  })

  it('releases the bend gesture on Escape without dropping later motion into the wall', () => {
    const { result, faceId } = mountInteraction()
    act(() => result.current.handleFacePointerDown(faceId)(press()))
    move(180)
    act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })))
    move(160)

    expect(scene.controls.enabled).toBe(true)
    expect(result.current.isDragging.current).toBe(false)
    expect(useWallStore.getState().wall.faces.byId[faceId].angle).toBe(5)
  })

  it('keeps store angle limits in force while the pointer keeps moving', () => {
    const { result, faceId } = mountInteraction()
    act(() => result.current.handleFacePointerDown(faceId)(press()))

    move(-1000)

    expect(useWallStore.getState().wall.faces.byId[faceId].angle).toBe(60)
  })

  it.each([
    { pointerId: 2, isPrimary: false },
    { pointerId: 1, button: 2 },
    { pointerId: 1, button: 0 },
  ])('ignores an additional press during a bend: %j', (options) => {
    const { result, faceId } = mountInteraction()
    act(() => result.current.handleFacePointerDown(faceId)(press()))
    move(180)

    act(() => result.current.handleFacePointerDown(faceId)(press(150, options)))
    move(160)
    act(() => window.dispatchEvent(new MouseEvent('pointerup', { clientX: 200, clientY: 160 })))

    expect(scene.controls.enabled).toBe(true)
    expect(useWallStore.getState().wall.faces.byId[faceId].angle).toBe(10)
    act(() => useWallStore.temporal.getState().undo())
    expect(useWallStore.getState().wall.faces.byId[faceId].angle).toBe(0)
  })

  it.each(['keyboard-first', 'interaction-first'])('ends a live bend before keyboard undo with %s registration', (order) => {
    if (order === 'keyboard-first') renderHook(() => useEditorKeyboard())
    const { result, faceId } = mountInteraction()
    if (order === 'interaction-first') renderHook(() => useEditorKeyboard())
    act(() => result.current.handleFacePointerDown(faceId)(press()))
    move(180)

    act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true })))
    move(160)

    expect(scene.controls.enabled).toBe(true)
    expect(result.current.isDragging.current).toBe(false)
    expect(useWallStore.getState().wall.faces.byId[faceId].angle).toBe(0)
  })

  it('ends an armed bend before redo restores the wall', () => {
    renderHook(() => useEditorKeyboard())
    const { result, faceId } = mountInteraction()
    act(() => {
      useWallStore.getState().setFaceAngle(faceId, 20)
      useWallStore.temporal.getState().undo()
    })
    act(() => result.current.handleFacePointerDown(faceId)(press()))

    act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'y', ctrlKey: true })))
    move(160)

    expect(scene.controls.enabled).toBe(true)
    expect(result.current.isDragging.current).toBe(false)
    expect(useWallStore.getState().wall.faces.byId[faceId].angle).toBe(20)
  })

  it('stops a live bend if another wall replaces the face being dragged', () => {
    const { result, faceId } = mountInteraction()
    act(() => result.current.handleFacePointerDown(faceId)(press()))
    move(180)

    act(() => useWallStore.getState().replaceWall(createDefaultWall()))

    expect(() => move(160)).not.toThrow()
    expect(scene.controls.enabled).toBe(true)
    expect(result.current.isDragging.current).toBe(false)
  })

  it('ignores movement, release and cancellation belonging to a second pointer', () => {
    const { result, faceId } = mountInteraction()
    act(() => result.current.handleFacePointerDown(faceId)(press()))
    move(180)

    act(() => {
      scene.canvas!.dispatchEvent(pointerEvent('pointermove', 100, { pointerId: 2 }))
      scene.frame()
      window.dispatchEvent(pointerEvent('pointerup', 100, { pointerId: 2 }))
      window.dispatchEvent(pointerEvent('pointercancel', 100, { pointerId: 2 }))
    })

    expect(scene.controls.enabled).toBe(false)
    expect(result.current.isDragging.current).toBe(true)
    expect(useWallStore.getState().wall.faces.byId[faceId].angle).toBe(5)
    act(() => window.dispatchEvent(pointerEvent('pointerup', 160)))
    expect(scene.controls.enabled).toBe(true)
    expect(useWallStore.getState().wall.faces.byId[faceId].angle).toBe(10)
  })
})

describe('hold drag interruption', () => {
  beforeEach(() => {
    scene.canvas = document.createElement('canvas')
    document.body.append(scene.canvas)
    scene.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
    scene.camera.position.set(0, 0, 6)
    scene.camera.updateMatrixWorld()
    const wall = createDefaultWall()
    wall.holds = [{ id: 'h', mount: faceMount(wall.faces.rootId), type: 'crimp', size: 10, u: 100, v: 100 }]
    useWallStore.getState().replaceWall(wall)
    useWallStore.getState().setEditorMode('holds')
    useWallStore.temporal.getState().clear()
  })

  afterEach(() => {
    cleanup()
    scene.canvas!.remove()
  })

  function carry() {
    const hook = renderHook(() => {
      useEditorKeyboard()
      return useWallInteraction()
    })
    const faceId = useWallStore.getState().wall.faces.rootId
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(20, 20))
    panel.updateMatrixWorld()
    hook.result.current.registerFaceMesh(faceId)(panel)
    act(() => hook.result.current.handleHoldPointerDown('h')(press()))
    act(() => useWallStore.getState().holdHold('h', 150, 120, faceId))
    return useWallStore.getState().wall
  }

  it.each([
    ['blur', () => window.dispatchEvent(new Event('blur'))],
    ['pointercancel', () => window.dispatchEvent(pointerEvent('pointercancel'))],
    ['Escape', () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))],
  ])('springs the hold back when %s interrupts the drag', (_name, interrupt) => {
    const before = carry()

    act(interrupt)
    act(() => scene.frame())
    expect(useWallStore.getState().heldHolds).toEqual([])
    act(() => window.dispatchEvent(pointerEvent('pointerup')))

    expect(useWallStore.getState().wall).toBe(before)
    expect(useWallStore.getState().heldHolds).toEqual([])
    expect(useWallStore.temporal.getState().pastStates).toHaveLength(0)
  })

  it('still lands the hold on a plain release', () => {
    carry()

    act(() => window.dispatchEvent(pointerEvent('pointerup')))

    expect(useWallStore.getState().wall.holds[0]).toMatchObject({ u: expect.closeTo(nut(9), 6), v: expect.closeTo(nut(7), 6) })
  })

  it('ends the drag on undo, so the release neither lands the hold nor wipes redo', () => {
    act(() => useWallStore.getState().moveHold('h', 120, 100))
    carry()

    act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', metaKey: true })))
    const undone = useWallStore.getState().wall
    act(() => scene.frame())
    expect(useWallStore.getState().heldHolds).toEqual([])
    act(() => window.dispatchEvent(pointerEvent('pointerup')))

    expect(undone.holds[0]).toMatchObject({ u: 100, v: 100 })
    expect(useWallStore.getState().wall).toBe(undone)
    expect(useWallStore.temporal.getState().futureStates).toHaveLength(1)
  })

  it('lands a hold where it is let go when the last move and the release come before any frame', () => {
    const wall = createDefaultWall()
    wall.holds = [
      { id: 'h', mount: faceMount(wall.faces.rootId), type: 'crimp', size: 10, u: 100, v: 100 },
      { id: 'n', mount: faceMount(wall.faces.rootId), type: 'crimp', size: 10, u: 200, v: 100 },
    ]
    useWallStore.getState().replaceWall(wall)
    scene.camera!.position.set(2, 1, 6)
    scene.camera!.updateMatrixWorld()
    vi.spyOn(scene.canvas!, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 400, height: 400, right: 400, bottom: 400, x: 0, y: 0, toJSON: () => ({}) })
    const halfHeight = 6 * Math.tan(THREE.MathUtils.degToRad(25))
    const client = (u: number, v: number) => ({ clientX: 200 + ((u / 100 - 2) / halfHeight) * 200, clientY: 200 - ((v / 100 - 1) / halfHeight) * 200 })
    const hook = renderHook(() => useWallInteraction())
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(20, 20))
    panel.updateMatrixWorld()
    hook.result.current.registerFaceMesh(wall.faces.rootId)(panel)

    act(() => hook.result.current.handleHoldPointerDown('h')(press()))
    act(() => {
      scene.canvas!.dispatchEvent(new MouseEvent('pointermove', { ...client(200, 100), bubbles: true }))
      scene.frame()
    })
    expect(useWallStore.getState().heldHolds[0]).toMatchObject({ clear: false })
    act(() => {
      scene.canvas!.dispatchEvent(new MouseEvent('pointermove', { ...client(300, 100), bubbles: true }))
      window.dispatchEvent(pointerEvent('pointerup', client(300, 100).clientY, { clientX: client(300, 100).clientX }))
    })

    const landed = useWallStore.getState().wall.holds.find((hold) => hold.id === 'h')!
    expect(landed.u).toBeCloseTo(nut(19), 0)
    expect(landed.v).toBeCloseTo(nut(6), 0)
  })

  it('asks the canvas for a frame on each move of a carry, and not for a pointer just passing over', () => {
    carry()
    scene.invalidate.mockClear()

    act(() => { scene.canvas!.dispatchEvent(new MouseEvent('pointermove', { clientX: 210, clientY: 200, bubbles: true })) })
    expect(scene.invalidate).toHaveBeenCalledOnce()

    act(() => window.dispatchEvent(pointerEvent('pointerup')))
    scene.invalidate.mockClear()
    act(() => { scene.canvas!.dispatchEvent(new MouseEvent('pointermove', { clientX: 220, clientY: 200, bubbles: true })) })
    expect(scene.invalidate).not.toHaveBeenCalled()
  })
})

describe('a press on a volume facet (ADR-018)', () => {
  beforeEach(() => {
    scene.canvas = document.createElement('canvas')
    document.body.append(scene.canvas)
    scene.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
    scene.camera.position.set(0, 0, 6)
    scene.camera.updateMatrixWorld()
    scene.controls.enabled = true
    const wall = createDefaultWall()
    wall.holds = [{
      id: 'box', mount: faceMount(wall.faces.rootId), type: 'volume', variant: 'vol_box', size: 10, u: 150, v: 250,
      collisionBox: measureHoldFootprint('volume', 'vol_box', 10),
    }]
    useWallStore.getState().replaceWall(wall)
    useWallStore.getState().setEditorMode('holds')
    useWallStore.setState({ selectedHoldType: 'crimp', variantByType: { crimp: 'bh_5x5_01' } })
    useWallStore.temporal.getState().clear()
  })

  afterEach(() => {
    cleanup()
    scene.canvas!.remove()
  })

  /** A press straight at the middle of the volume, through its hit area */
  function pressOnTop() {
    const placement = new THREE.Group()
    placement.position.set(1.5, 2.5, -0.002)
    const hitArea = new THREE.Mesh()
    placement.add(hitArea)
    return {
      ...press(),
      ray: new THREE.Ray(new THREE.Vector3(1.5, 2.5, 5), new THREE.Vector3(0, 0, -1)),
      object: hitArea,
      intersections: [{ object: hitArea }],
    } as unknown as ThreeEvent<PointerEvent>
  }

  function mount() {
    const hook = renderHook(() => useWallInteraction())
    hook.result.current.registerFaceMesh(useWallStore.getState().wall.faces.rootId)(new THREE.Mesh(new THREE.PlaneGeometry(20, 20)))
    return hook
  }

  const added = () => useWallStore.getState().wall.holds.filter((hold) => hold.id !== 'box')

  it('bolts a hold to the facet on a tap, without picking the volume up', () => {
    const { result } = mount()

    act(() => result.current.handleHoldPointerDown('box')(pressOnTop()))
    expect(scene.controls.enabled).toBe(false)
    expect(useWallStore.getState().selectedHoldIds).toEqual([])
    act(() => window.dispatchEvent(pointerEvent('pointerup')))

    expect(added()).toHaveLength(1)
    expect(added()[0].mount).toMatchObject({ kind: 'volume', volumeId: 'box' })
    expect(useWallStore.getState().wall.holds[0]).toMatchObject({ u: 150, v: 250 })
    expect(useWallStore.getState().selectedHoldIds).toEqual([added()[0].id])
    expect(scene.controls.enabled).toBe(true)
  })

  it('carries the volume once the press moves, and places nothing', () => {
    const { result } = mount()

    act(() => result.current.handleHoldPointerDown('box')(pressOnTop()))
    move(260)
    expect(useWallStore.getState().selectedHoldIds).toEqual(['box'])
    act(() => window.dispatchEvent(pointerEvent('pointerup', 260)))

    expect(added()).toHaveLength(0)
  })

  it('picks the volume up at once with a volume armed, which never sits on a volume', () => {
    useWallStore.setState({ selectedHoldType: 'volume' })
    const { result } = mount()

    act(() => result.current.handleHoldPointerDown('box')(pressOnTop()))

    expect(useWallStore.getState().selectedHoldIds).toEqual(['box'])
  })
})
