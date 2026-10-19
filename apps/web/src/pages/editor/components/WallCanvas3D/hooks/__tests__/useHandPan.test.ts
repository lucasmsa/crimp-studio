import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { createDefaultWall, useWallStore } from '@/stores/wallStore'
import { useHandPanStore } from '@/stores/handPan'
import { ORBIT_MOUSE_BUTTONS } from '../../constants/editor3d'
import { useHandPan } from '../useHandPan'

const scene = vi.hoisted(() => ({
  canvas: null as HTMLCanvasElement | null,
  controls: { enabled: true, mouseButtons: {} as Record<string, number> },
  setEvents: (() => {}) as (events: { enabled: boolean }) => void,
}))
const glow = vi.hoisted(() => ({ fadeTo: (() => {}) as (value: number, ms: number) => void }))
vi.mock('@react-three/fiber', () => ({
  useThree: () => ({ gl: { domElement: scene.canvas }, get: () => ({ controls: scene.controls }), setEvents: scene.setEvents }),
}))
vi.mock('../placementGlowDriver', () => ({ placementGlowDriver: { fadeTo: (value: number, ms: number) => glow.fadeTo(value, ms) } }))

function key(type: 'keydown' | 'keyup', target: EventTarget = document.body, code = 'Space') {
  const event = new KeyboardEvent(type, { code, key: ' ', bubbles: true, cancelable: true })
  act(() => target.dispatchEvent(event))
  return event
}
function pointer(type: string, button = 0, target: EventTarget = scene.canvas!) {
  const event = new MouseEvent(type, { button, bubbles: true, cancelable: true })
  act(() => target.dispatchEvent(event))
  return event
}
const cursor = () => scene.canvas!.dataset.hand

describe('useHandPan', () => {
  let setEvents: ReturnType<typeof vi.fn<(events: { enabled: boolean }) => void>>

  beforeEach(() => {
    scene.canvas = document.createElement('canvas')
    document.body.append(scene.canvas)
    scene.controls = { enabled: true, mouseButtons: { ...ORBIT_MOUSE_BUTTONS } }
    setEvents = vi.fn()
    scene.setEvents = setEvents
    glow.fadeTo = vi.fn()
    useWallStore.getState().replaceWall(createDefaultWall())
    useHandPanStore.getState().dispatch({ kind: 'blur' })
    renderHook(() => useHandPan())
  })
  afterEach(() => {
    cleanup()
    scene.canvas!.remove()
    document.body.replaceChildren()
  })

  it('turns a left drag into a pan while Space is held, and gives everything back on release', () => {
    const down = key('keydown')

    expect(down.defaultPrevented).toBe(true)
    expect(cursor()).toBe('grab')
    expect(setEvents).toHaveBeenLastCalledWith({ enabled: false })
    expect(scene.controls.mouseButtons.LEFT).toBe(THREE.MOUSE.PAN)
    expect(glow.fadeTo).toHaveBeenCalledWith(0, expect.any(Number))

    pointer('pointerdown')
    expect(cursor()).toBe('grabbing')
    pointer('pointerup', 0, window)
    expect(cursor()).toBe('grab')

    key('keyup')
    expect(cursor()).toBeUndefined()
    expect(setEvents).toHaveBeenLastCalledWith({ enabled: true })
    expect(scene.controls.mouseButtons.LEFT).toBe(THREE.MOUSE.ROTATE)
  })

  it('keeps the pan going when Space is let go before the button', () => {
    key('keydown')
    pointer('pointerdown')

    key('keyup')

    expect(cursor()).toBe('grabbing')
    expect(scene.controls.mouseButtons.LEFT).toBe(THREE.MOUSE.PAN)
    pointer('pointerup', 0, window)
    expect(cursor()).toBeUndefined()
    expect(setEvents).toHaveBeenLastCalledWith({ enabled: true })
  })

  it('pans with a middle drag without Space, and keeps the browser from autoscrolling', () => {
    const down = pointer('pointerdown', 1)

    expect(down.defaultPrevented).toBe(true)
    expect(cursor()).toBe('grabbing')
    expect(setEvents).toHaveBeenLastCalledWith({ enabled: false })
    expect(scene.controls.mouseButtons.LEFT).toBe(THREE.MOUSE.ROTATE)
    pointer('pointerup', 1, window)
    expect(cursor()).toBeUndefined()
  })

  it.each([
    ['a text field', () => document.createElement('input')],
    ['a text area', () => document.createElement('textarea')],
    ['a list', () => document.createElement('select')],
    /* jsdom has no isContentEditable, so the div reports it as a browser would */
    ['editable text', () => Object.defineProperty(document.createElement('div'), 'isContentEditable', { value: true })],
  ])('leaves Space to %s', (_, make) => {
    const field = make()
    document.body.append(field)

    const down = key('keydown', field)

    expect(down.defaultPrevented).toBe(false)
    expect(cursor()).toBeUndefined()
    expect(setEvents).not.toHaveBeenCalled()
  })

  it('does nothing when Space comes in the middle of another drag', () => {
    pointer('pointerdown')

    key('keydown')

    expect(cursor()).toBeUndefined()
    expect(scene.controls.mouseButtons.LEFT).toBe(THREE.MOUSE.ROTATE)
  })

  it('does nothing while a hold is being carried', () => {
    scene.controls.enabled = false

    key('keydown')

    expect(useHandPanStore.getState().space).toBe(false)
  })

  it('lets a plain Space tap still press a focused button', () => {
    const button = document.createElement('button')
    document.body.append(button)

    const down = key('keydown', button)
    const up = key('keyup', button)

    expect(down.defaultPrevented).toBe(false)
    expect(up.defaultPrevented).toBe(false)
  })

  it('keeps a focused button from firing when Space was held for a pan', () => {
    const button = document.createElement('button')
    document.body.append(button)

    key('keydown', button)
    pointer('pointerdown')
    pointer('pointerup', 0, window)
    const up = key('keyup', button)

    expect(up.defaultPrevented).toBe(true)
  })

  it('puts the hand away when the window loses focus', () => {
    key('keydown')
    pointer('pointerdown')

    act(() => window.dispatchEvent(new Event('blur')))

    expect(cursor()).toBeUndefined()
    expect(setEvents).toHaveBeenLastCalledWith({ enabled: true })
    expect(scene.controls.mouseButtons.LEFT).toBe(THREE.MOUSE.ROTATE)
  })

  it('leaves Space with a modifier and other keys alone', () => {
    key('keydown', document.body, 'KeyR')
    const event = new KeyboardEvent('keydown', { code: 'Space', metaKey: true, cancelable: true })
    act(() => window.dispatchEvent(event))

    expect(cursor()).toBeUndefined()
  })
})
