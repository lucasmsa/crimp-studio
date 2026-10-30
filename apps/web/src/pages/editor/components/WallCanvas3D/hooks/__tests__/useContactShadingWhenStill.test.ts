import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useContactShadingWhenStill } from '../useContactShadingWhenStill'

const scene = vi.hoisted(() => ({
  area: null as HTMLDivElement | null,
  canvas: null as HTMLCanvasElement | null,
  frames: [] as (() => void)[],
  invalidate: vi.fn(),
}))
vi.mock('@react-three/fiber', () => ({
  useThree: () => ({ gl: { domElement: scene.canvas }, invalidate: scene.invalidate }),
  useFrame: (frame: () => void) => { scene.frames.push(frame) },
}))

beforeEach(() => {
  vi.useFakeTimers()
  scene.area = document.createElement('div')
  scene.area.setAttribute('data-wall-canvas', '')
  scene.canvas = document.createElement('canvas')
  scene.area.append(scene.canvas, document.createElement('button'))
  document.body.append(scene.area)
  scene.frames = []
  scene.invalidate = vi.fn()
})
afterEach(() => {
  window.dispatchEvent(new PointerEvent('pointerup'))
  cleanup()
  scene.area?.remove()
  vi.useRealTimers()
})

function mount() {
  const pass = { enabled: true, configuration: { intensity: 4 } }
  renderHook(() => {
    const ref = useContactShadingWhenStill()
    ;(ref as { current: unknown }).current = pass
  })
  const frame = () => act(() => scene.frames.at(-1)!())
  return { pass, frame }
}

it('switches the shading off on a press anywhere on the canvas area, handles included', () => {
  const { pass } = mount()

  scene.area!.querySelector('button')!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))

  expect(pass.enabled).toBe(false)
})

it('fades back in a moment after release, asking for frames until it lands', () => {
  const { pass, frame } = mount()
  scene.canvas!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
  window.dispatchEvent(new PointerEvent('pointerup'))
  frame()
  expect(pass.enabled).toBe(false)

  act(() => vi.advanceTimersByTime(150))
  frame()
  expect(pass.enabled).toBe(true)
  expect(pass.configuration.intensity).toBeLessThan(4)
  expect(scene.invalidate).toHaveBeenCalled()

  act(() => vi.advanceTimersByTime(200))
  frame()
  expect(pass.configuration.intensity).toBe(4)
})

it('stays off while the hand is down, however long', () => {
  const { pass, frame } = mount()
  scene.canvas!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))

  act(() => vi.advanceTimersByTime(2000))
  frame()

  expect(pass.enabled).toBe(false)
})

it('switches off for a wheel zoom and comes back once the wheel stops', () => {
  const { pass, frame } = mount()

  scene.canvas!.dispatchEvent(new WheelEvent('wheel', { bubbles: true }))
  expect(pass.enabled).toBe(false)
  act(() => vi.advanceTimersByTime(400))
  frame()

  expect(pass.enabled).toBe(true)
})

it('comes back after a gesture that swallows the release at the window, as box select does', () => {
  const { pass, frame } = mount()
  const swallow = (event: Event) => event.stopImmediatePropagation()
  window.addEventListener('pointerup', swallow, true)
  try {
    scene.canvas!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    window.dispatchEvent(new PointerEvent('pointerup'))
    act(() => vi.advanceTimersByTime(400))
    frame()

    expect(pass.enabled).toBe(true)
  } finally {
    window.removeEventListener('pointerup', swallow, true)
  }
})

it('ignores presses outside the wall, on the editor panels', () => {
  const { pass } = mount()
  const panel = document.createElement('button')
  document.body.append(panel)

  panel.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))

  expect(pass.enabled).toBe(true)
  panel.remove()
})

it('keeps the shading while the pointer only hovers', () => {
  const { pass, frame } = mount()

  scene.canvas!.dispatchEvent(new PointerEvent('pointermove', { bubbles: true }))
  frame()

  expect(pass.enabled).toBe(true)
})
