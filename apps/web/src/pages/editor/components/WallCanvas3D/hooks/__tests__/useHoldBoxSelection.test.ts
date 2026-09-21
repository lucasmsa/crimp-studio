import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { createDefaultWall, useWallStore } from '@/stores/wallStore'
import { useHoldBoxSelection } from '../useHoldBoxSelection'
import { useEditorKeyboard } from '../useEditorKeyboard'

const scene = vi.hoisted(() => ({
  canvas: null as HTMLCanvasElement | null,
  camera: null as THREE.OrthographicCamera | null,
  controls: { enabled: true },
  get: () => ({ controls: scene.controls }),
}))
vi.mock('@react-three/fiber', () => ({
  useThree: () => ({ camera: scene.camera, gl: { domElement: scene.canvas }, get: scene.get }),
}))
function pointer(type: string, x: number, y: number, pointerId = 1) {
  const event = new MouseEvent(type, { clientX: x, clientY: y, button: 0, bubbles: true, cancelable: true })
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
    wall.holds = ['left', 'right'].map((id, index) => ({ id, faceId: wall.faces.rootId, type: 'crimp', size: 10, u: 100 + index * 100, v: 100 }))
    useWallStore.getState().replaceWall(wall)
    useWallStore.getState().setEditorMode('select')
    useWallStore.getState().selectHolds(['left'])
    useWallStore.temporal.getState().clear()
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
  it('moves a selected group in preview and commits final pointer-up coordinates', () => {
    const { panels, result } = mount()
    const state = useWallStore.getState()
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(4, 5), new THREE.MeshBasicMaterial())
    panel.geometry.translate(2, 2.5, 0)
    panel.position.set(-2, -1, 0)
    panels.current.set(state.wall.faces.rootId, panel)
    act(() => state.selectHolds(['left', 'right']))
    const original = useWallStore.getState().wall
    pointer('pointerdown', 100, 200)
    pointer('pointermove', 120, 180)
    expect(result.current.rectangle).toBeNull()
    expect(useWallStore.getState().heldHolds).toHaveLength(2)
    expect(useWallStore.getState().wall).toBe(original)
    pointer('pointerup', 140, 160)
    expect(useWallStore.getState().wall.holds.map((hold) => Math.round(hold.u))).toEqual([140, 240])
    expect(useWallStore.getState().wall.holds.every((hold) => Math.round(hold.v) === 140)).toBe(true)
    expect(useWallStore.temporal.getState().pastStates).toHaveLength(1)
    expect(useWallStore.getState().selectedHoldIds).toEqual(['left', 'right'])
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

  it('captures empty-canvas presses, locks orbit immediately and uses final release coordinates', () => {
    const { result } = mount()
    const orbitPress = vi.fn()
    scene.canvas!.addEventListener('pointerdown', orbitPress)
    const wall = useWallStore.getState().wall
    pointer('pointerdown', 50, 150)
    expect(scene.controls.enabled).toBe(false)
    expect(orbitPress).not.toHaveBeenCalled()
    pointer('pointermove', 150, 250)
    expect(result.current.rectangle?.end.x).toBe(150)
    expect(useWallStore.getState().selectedHoldIds).toEqual(['left'])
    pointer('pointerup', 350, 250)
    expect(useWallStore.getState().selectedHoldIds).toEqual(['left', 'right'])
    expect(useWallStore.getState().wall).toBe(wall)
    expect(scene.controls.enabled).toBe(true)
    expect(result.current.rectangle).toBeNull()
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
    pointer('pointerdown', 50, 150)
    pointer('pointerup', 350, 250)
    expect(useWallStore.getState().selectedHoldIds).toEqual([])
  })
  it.each(['escape', 'blur', 'cancel', 'tool', 'wall', 'history', 'second-touch', 'unmount'])('cancels on %s without replacing the previous selection', (cause) => {
    const { result, unmount } = mount()
    pointer('pointerdown', 50, 150)
    pointer('pointermove', 350, 250)
    act(() => {
      if (cause === 'escape') window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
      if (cause === 'history') window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true }))
      if (cause === 'blur') window.dispatchEvent(new Event('blur'))
      if (cause === 'tool') useWallStore.getState().setEditorMode('holds')
      if (cause === 'wall') useWallStore.setState({ wall: { ...useWallStore.getState().wall } })
      if (cause === 'unmount') unmount()
    })
    if (cause === 'cancel') pointer('pointercancel', 350, 250)
    if (cause === 'second-touch') pointer('pointerdown', 200, 200, 2)
    pointer('pointerup', 350, 250)
    expect(useWallStore.getState().selectedHoldIds).toEqual(cause === 'tool' ? [] : ['left'])
    expect(scene.controls.enabled).toBe(true)
    if (cause !== 'unmount') expect(result.current.rectangle).toBeNull()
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
  it('deletes a selected group atomically and suppresses rotate/nudge in Select', () => {
    mount()
    act(() => useWallStore.getState().selectHolds(['left', 'right']))
    const wall = useWallStore.getState().wall
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'r' }))
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }))
    })
    expect(useWallStore.getState().wall).toBe(wall)
    act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete' })))
    expect(useWallStore.getState().wall.holds).toEqual([])
    expect(useWallStore.temporal.getState().pastStates).toHaveLength(1)
  })
})
