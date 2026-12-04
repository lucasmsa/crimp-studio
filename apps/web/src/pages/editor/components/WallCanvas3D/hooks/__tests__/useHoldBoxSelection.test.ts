import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { createDefaultWall, useWallStore } from '@/stores/wallStore'
import { useHoldBoxSelection } from '../useHoldBoxSelection'
import { useSelectionRectangleStore } from '@/stores/selectionRectangle'
import { useHandPanStore } from '@/stores/handPan'
import { useEditorKeyboard } from '../useEditorKeyboard'
import { faceMount } from '@crimp-studio/wall-geometry'
import { TNUT_PITCH_CM } from '../../utils/seamSnap'

/** The k-th T-nut from the panel's corner, in cm: group drags slide whole nuts (ADR-025) */
const nut = (k: number) => (k + 0.5) * TNUT_PITCH_CM

const scene = vi.hoisted(() => ({
  canvas: null as HTMLCanvasElement | null,
  camera: null as THREE.OrthographicCamera | null,
  controls: { enabled: true },
  get: () => ({ controls: scene.controls }),
}))
vi.mock('@react-three/fiber', () => ({
  useThree: () => ({ camera: scene.camera, gl: { domElement: scene.canvas }, get: scene.get }),
}))
function pointer(type: string, x: number, y: number, pointerId = 1, shiftKey = false) {
  const event = new MouseEvent(type, { clientX: x, clientY: y, button: 0, bubbles: true, cancelable: true, shiftKey })
  Object.defineProperties(event, { pointerId: { value: pointerId }, isPrimary: { value: pointerId === 1 } })
  act(() => (type === 'pointerdown' ? scene.canvas! : window).dispatchEvent(event))
  return event
}
function mount() {
  const panels = { current: new Map<string, THREE.Mesh>() }
  const hook = renderHook(() => {
    const selection = useHoldBoxSelection(panels)
    useEditorKeyboard()
    return selection
  })
  for (const [id, x] of [['left', -1], ['right', 1]] as const) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.2), new THREE.MeshBasicMaterial())
    mesh.position.set(x, 0, 0)
    hook.result.current.registerHoldMesh(id)(mesh)
  }
  return { ...hook, panels }
}

describe('Select canvas gesture', () => {
  beforeEach(() => {
    scene.canvas = document.createElement('canvas')
    document.body.append(scene.canvas)
    vi.spyOn(scene.canvas, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 400, height: 400 } as DOMRect)
    scene.camera = new THREE.OrthographicCamera(-2, 2, 2, -2, 0.1, 100)
    scene.camera.position.z = 10
    scene.camera.updateMatrixWorld()
    scene.controls.enabled = true
    const wall = createDefaultWall()
    wall.holds = ['left', 'right'].map((id, index) => ({ id, mount: faceMount(wall.faces.rootId), type: 'crimp', size: 10, u: nut(6 + index * 7), v: nut(6) }))
    useWallStore.getState().replaceWall(wall)
    useWallStore.getState().setEditorMode('select')
    useWallStore.getState().selectHolds(['left'])
    useWallStore.temporal.getState().clear()
    useSelectionRectangleStore.getState().setRectangle(null)
  })
  afterEach(() => { cleanup(); scene.canvas!.remove(); vi.restoreAllMocks() })

  it('shows grab over a selected hold and preserves the group on a tap', () => {
    mount()
    act(() => useWallStore.getState().selectHolds(['left', 'right']))
    pointer('pointermove', 100, 200)
    expect(scene.canvas!.style.cursor).toBe('grab')
    pointer('pointerdown', 100, 200)
    expect(scene.canvas!.style.cursor).toBe('grabbing')
    pointer('pointerup', 100, 200)
    expect(useWallStore.getState().selectedHoldIds).toEqual(['left', 'right'])
    expect(scene.canvas!.style.cursor).toBe('grab')
    pointer('pointermove', 30, 30)
    expect(scene.canvas!.style.cursor).toBe('crosshair')
  })

  it('draws a new box from bare wall while holds are selected, replacing the selection', () => {
    mount()
    act(() => useWallStore.getState().selectHolds(['left']))
    const original = useWallStore.getState().wall

    pointer('pointerdown', 250, 150)
    expect(scene.canvas!.style.cursor).not.toBe('grabbing')
    pointer('pointermove', 350, 250)
    expect(useSelectionRectangleStore.getState().rectangle).not.toBeNull()
    pointer('pointerup', 350, 250)

    expect(useWallStore.getState().selectedHoldIds).toEqual(['right'])
    expect(useWallStore.getState().wall).toBe(original)
    expect(useWallStore.temporal.getState().pastStates).toHaveLength(0)
  })

  it('carries a pressed hold outside the selection alone, and makes it the selection', () => {
    const { panels } = mount()
    const state = useWallStore.getState()
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(4, 5), new THREE.MeshBasicMaterial())
    panel.geometry.translate(2, 2.5, 0)
    panel.position.set(-2, -1, 0)
    panels.current.set(state.wall.faces.rootId, panel)
    act(() => state.selectHolds(['left']))

    pointer('pointermove', 300, 200)
    expect(scene.canvas!.style.cursor).toBe('grab')
    pointer('pointerdown', 300, 200)
    expect(scene.canvas!.style.cursor).toBe('grabbing')
    expect(useWallStore.getState().selectedHoldIds).toEqual(['right'])
    pointer('pointermove', 320, 180)
    pointer('pointerup', 340, 160)

    /* A 40cm drag slides whole T-nuts: three, 45.75cm (ADR-025) */
    expect(useWallStore.getState().wall.holds.map((hold) => hold.u)).toEqual([nut(6), expect.closeTo(nut(16), 6)])
    expect(useWallStore.getState().selectedHoldIds).toEqual(['right'])
    expect(useWallStore.temporal.getState().pastStates).toHaveLength(1)
  })

  it('clears the selection on an empty tap and swaps it on a tap on another hold', () => {
    mount()

    pointer('pointerdown', 300, 200)
    pointer('pointerup', 300, 200)
    expect(useWallStore.getState().selectedHoldIds).toEqual(['right'])

    pointer('pointerdown', 30, 30)
    pointer('pointerup', 30, 30)
    expect(useWallStore.getState().selectedHoldIds).toEqual([])
    pointer('pointermove', 30, 30)
    expect(scene.canvas!.style.cursor).toBe('crosshair')
  })

  it('draws a fresh box with Shift held while holds are selected', () => {
    mount()
    act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', shiftKey: true })))
    expect(scene.canvas!.style.cursor).toBe('crosshair')
    act(() => window.dispatchEvent(new KeyboardEvent('keyup', { key: 'Shift' })))
    expect(scene.canvas!.style.cursor).toBe('crosshair')
    pointer('pointermove', 100, 200)
    expect(scene.canvas!.style.cursor).toBe('grab')

    pointer('pointerdown', 250, 150, 1, true)
    pointer('pointermove', 350, 250, 1, true)
    expect(useSelectionRectangleStore.getState().rectangle).not.toBeNull()
    pointer('pointerup', 350, 250, 1, true)

    expect(useWallStore.getState().selectedHoldIds).toEqual(['right'])
    expect(useWallStore.temporal.getState().pastStates).toHaveLength(0)
  })

  it('draws a box from Place Holds with Shift, then carries the group from there', () => {
    const { panels } = mount()
    const state = useWallStore.getState()
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(4, 5), new THREE.MeshBasicMaterial())
    panel.geometry.translate(2, 2.5, 0)
    panel.position.set(-2, -1, 0)
    panels.current.set(state.wall.faces.rootId, panel)
    act(() => state.setEditorMode('holds'))
    const place = vi.fn()
    scene.canvas!.addEventListener('pointerdown', place)

    pointer('pointerdown', 50, 150, 1, false)
    pointer('pointerup', 50, 150)
    expect(place).toHaveBeenCalledTimes(1)
    expect(scene.canvas!.style.cursor).toBe('')

    pointer('pointerdown', 20, 120, 1, true)
    pointer('pointermove', 380, 280, 1, true)
    pointer('pointerup', 380, 280, 1, true)
    expect(place).toHaveBeenCalledTimes(1)
    expect(useWallStore.getState().selectedHoldIds).toEqual(['left', 'right'])
    expect(useWallStore.getState().editorMode).toBe('holds')

    pointer('pointermove', 200, 300)
    expect(scene.canvas!.style.cursor).toBe('')
    pointer('pointermove', 100, 200)
    expect(scene.canvas!.style.cursor).toBe('grab')
    pointer('pointerdown', 100, 200)
    pointer('pointermove', 120, 180)
    pointer('pointerup', 140, 160)
    expect(place).toHaveBeenCalledTimes(1)
    expect(useWallStore.getState().wall.holds.map((hold) => hold.u)).toEqual([expect.closeTo(nut(9), 6), expect.closeTo(nut(16), 6)])
  })
  it('moves a selected group in preview and commits final pointer-up coordinates', () => {
    const { panels } = mount()
    const state = useWallStore.getState()
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(4, 5), new THREE.MeshBasicMaterial())
    panel.geometry.translate(2, 2.5, 0)
    panel.position.set(-2, -1, 0)
    panels.current.set(state.wall.faces.rootId, panel)
    act(() => state.selectHolds(['left', 'right']))
    const original = useWallStore.getState().wall
    pointer('pointerdown', 100, 200)
    pointer('pointermove', 120, 180)
    expect(useSelectionRectangleStore.getState().rectangle).toBeNull()
    expect(useWallStore.getState().heldHolds).toHaveLength(2)
    expect(useWallStore.getState().wall).toBe(original)
    pointer('pointerup', 140, 160)
    expect(useWallStore.getState().wall.holds.map((hold) => hold.u)).toEqual([expect.closeTo(nut(9), 6), expect.closeTo(nut(16), 6)])
    expect(useWallStore.getState().wall.holds.map((hold) => hold.v)).toEqual([expect.closeTo(nut(9), 6), expect.closeTo(nut(9), 6)])
    expect(useWallStore.temporal.getState().pastStates).toHaveLength(1)
    expect(useWallStore.getState().selectedHoldIds).toEqual(['left', 'right'])
  })

  it('keeps carrying the group when a hold only re-measures itself mid-drag', () => {
    const { panels } = mount()
    const state = useWallStore.getState()
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(4, 5), new THREE.MeshBasicMaterial())
    panel.geometry.translate(2, 2.5, 0)
    panel.position.set(-2, -1, 0)
    panels.current.set(state.wall.faces.rootId, panel)
    act(() => state.selectHolds(['left', 'right']))
    pointer('pointerdown', 100, 200)
    pointer('pointermove', 120, 180)

    act(() => useWallStore.getState().reportCollisionBox('left', { halfW: 3, halfH: 3, depth: 2 }))
    pointer('pointermove', 130, 170)
    pointer('pointerup', 140, 160)

    expect(useWallStore.getState().wall.holds.map((hold) => hold.u)).toEqual([expect.closeTo(nut(9), 6), expect.closeTo(nut(16), 6)])
  })

  it.each(['escape', 'blur', 'cancel', 'second-touch', 'lost-capture'])('discards a group preview on %s and restores orbit', (cause) => {
    const { panels } = mount()
    const state = useWallStore.getState()
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(4, 5), new THREE.MeshBasicMaterial())
    panel.geometry.translate(2, 2.5, 0)
    panel.position.set(-2, -1, 0)
    panels.current.set(state.wall.faces.rootId, panel)
    act(() => state.selectHolds(['left', 'right']))
    const original = useWallStore.getState().wall
    pointer('pointerdown', 100, 200)
    pointer('pointermove', 120, 180)
    expect(useWallStore.getState().heldHolds).toHaveLength(2)
    if (cause === 'escape') act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })))
    if (cause === 'blur') act(() => window.dispatchEvent(new Event('blur')))
    if (cause === 'cancel') pointer('pointercancel', 120, 180)
    if (cause === 'second-touch') pointer('pointerdown', 200, 200, 2)
    if (cause === 'lost-capture') {
      const event = new Event('lostpointercapture')
      Object.defineProperty(event, 'pointerId', { value: 1 })
      act(() => scene.canvas!.dispatchEvent(event))
    }
    pointer('pointerup', 120, 180)
    expect(useWallStore.getState().wall).toBe(original)
    expect(useWallStore.getState().heldHolds).toEqual([])
    expect(useWallStore.getState().selectedHoldIds).toEqual(['left', 'right'])
    expect(scene.controls.enabled).toBe(true)
  })

  it('captures Shift presses on a selection, locks orbit immediately and uses final release coordinates', () => {
    mount()
    const orbitPress = vi.fn()
    scene.canvas!.addEventListener('pointerdown', orbitPress)
    const wall = useWallStore.getState().wall
    pointer('pointerdown', 50, 150, 1, true)
    expect(scene.controls.enabled).toBe(false)
    expect(orbitPress).not.toHaveBeenCalled()
    pointer('pointermove', 150, 250, 1, true)
    expect(useSelectionRectangleStore.getState().rectangle?.end.x).toBe(150)
    expect(useWallStore.getState().selectedHoldIds).toEqual(['left'])
    pointer('pointerup', 350, 250, 1, true)
    expect(useWallStore.getState().selectedHoldIds).toEqual(['left', 'right'])
    expect(useWallStore.getState().wall).toBe(wall)
    expect(scene.controls.enabled).toBe(true)
    expect(useSelectionRectangleStore.getState().rectangle).toBeNull()
  })
  it('taps the actual visible mesh, clears on empty taps, and ignores padded hit areas', () => {
    mount()
    pointer('pointerdown', 315, 200)
    pointer('pointerup', 315, 200)
    expect(useWallStore.getState().selectedHoldIds).toEqual(['right'])
    pointer('pointerdown', 335, 200)
    pointer('pointerup', 335, 200)
    expect(useWallStore.getState().selectedHoldIds).toEqual([])
  })
  it('passes actual panel occluders and excludes deleting holds', () => {
    const { panels } = mount()
    const blocker = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8), new THREE.MeshBasicMaterial())
    blocker.position.set(-1, 0, 1)
    panels.current.set('panel', blocker)
    useWallStore.setState({ deletingHoldIds: ['right'] })
    pointer('pointerdown', 50, 150, 1, true)
    pointer('pointerup', 350, 250, 1, true)
    expect(useWallStore.getState().selectedHoldIds).toEqual([])
  })
  it.each(['escape', 'blur', 'cancel', 'tool', 'wall', 'history', 'second-touch', 'unmount'])('cancels on %s without replacing the previous selection', (cause) => {
    const { unmount } = mount()
    pointer('pointerdown', 50, 150, 1, true)
    pointer('pointermove', 350, 250, 1, true)
    act(() => {
      if (cause === 'escape') window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
      if (cause === 'history') window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true }))
      if (cause === 'blur') window.dispatchEvent(new Event('blur'))
      if (cause === 'tool') useWallStore.getState().setEditorMode('holds')
      if (cause === 'wall') useWallStore.setState({ wall: { ...useWallStore.getState().wall, holds: [...useWallStore.getState().wall.holds.slice(1)] } })
      if (cause === 'unmount') unmount()
    })
    if (cause === 'cancel') pointer('pointercancel', 350, 250)
    if (cause === 'second-touch') pointer('pointerdown', 200, 200, 2)
    pointer('pointerup', 350, 250, 1, true)
    expect(useWallStore.getState().selectedHoldIds).toEqual(cause === 'tool' ? [] : ['left'])
    expect(scene.controls.enabled).toBe(true)
    if (cause !== 'unmount') expect(useSelectionRectangleStore.getState().rectangle).toBeNull()
  })
  it('keeps previously disabled orbit disabled and ignores presses in other tools', () => {
    mount()
    scene.controls.enabled = false
    pointer('pointerdown', 50, 150)
    pointer('pointerup', 350, 250)
    expect(scene.controls.enabled).toBe(false)
    act(() => useWallStore.getState().setEditorMode('holds'))
    const press = pointer('pointerdown', 50, 150)
    expect(press.defaultPrevented).toBe(false)
  })
  it('suppresses nudging a group in Select but turns every member with R as one step', () => {
    mount()
    act(() => useWallStore.getState().selectHolds(['left', 'right']))
    const wall = useWallStore.getState().wall
    act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' })))
    expect(useWallStore.getState().wall).toBe(wall)

    act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'r' })))

    const turned = useWallStore.getState().wall.holds
    expect(turned.map((hold) => [hold.u, hold.v])).toEqual(wall.holds.map((hold) => [hold.u, hold.v]))
    expect(turned.every((hold, index) => hold.rotation !== (wall.holds[index].rotation ?? 0))).toBe(true)
    expect(useWallStore.temporal.getState().pastStates).toHaveLength(1)
  })

  it('deletes a selected group atomically', () => {
    mount()
    act(() => useWallStore.getState().selectHolds(['left', 'right']))

    act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete' })))

    expect(useWallStore.getState().wall.holds).toEqual([])
    expect(useWallStore.temporal.getState().pastStates).toHaveLength(1)
  })

  it('leaves right-drag and middle-drag pans to orbit in Select', () => {
    mount()

    for (const button of [1, 2]) {
      const event = new MouseEvent('pointerdown', { clientX: 50, clientY: 150, button, bubbles: true, cancelable: true })
      Object.defineProperties(event, { pointerId: { value: 1 }, isPrimary: { value: true } })
      act(() => scene.canvas!.dispatchEvent(event))

      expect(event.defaultPrevented).toBe(false)
      expect(scene.controls.enabled).toBe(true)
    }
  })
  it('grows a box without re-rendering the component that hosts the gesture', () => {
    const panels = { current: new Map<string, THREE.Mesh>() }
    let renders = 0
    renderHook(() => {
      renders++
      return useHoldBoxSelection(panels)
    })
    act(() => useWallStore.getState().selectHolds([]))
    const before = renders

    pointer('pointerdown', 20, 20)
    for (let step = 1; step <= 10; step++) pointer('pointermove', 20 + step * 20, 20 + step * 20)

    expect(renders - before).toBe(0)
    pointer('pointerup', 220, 220)
  })
  it('leaves the press to the hand while Space is held', () => {
    mount()
    act(() => useWallStore.getState().selectHolds([]))
    act(() => useHandPanStore.getState().dispatch({ kind: 'spaceDown', busy: false }))

    const down = pointer('pointerdown', 250, 150)
    pointer('pointermove', 350, 250)

    expect(down.defaultPrevented).toBe(false)
    expect(useSelectionRectangleStore.getState().rectangle).toBeNull()
    act(() => useHandPanStore.getState().dispatch({ kind: 'blur' }))
  })
})
