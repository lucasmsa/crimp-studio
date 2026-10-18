import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDefaultWall, useWallStore } from '@/stores/wallStore'
import { useEmptyWallGlowVisible } from '../usePlacementGlow'
import { placementGlowDriver } from '../placementGlowDriver'
import { PLACEMENT_GLOW_UNIFORMS } from '../../utils/placementGlowShader'

const store = () => useWallStore.getState()

describe('useEmptyWallGlowVisible', () => {
  beforeEach(() => {
    store().replaceWall(createDefaultWall())
    useWallStore.setState({ selectedHoldType: 'jug', variantByType: {} })
    store().setEditorMode('holds')
  })

  it('shows on an empty wall with Place Holds armed, goes on the first hold, returns on Clear Holds', () => {
    const { result } = renderHook(() => useEmptyWallGlowVisible())
    expect(result.current).toBe(true)

    act(() => store().addHold(store().wall.faces.rootId, 200, 250))
    expect(result.current).toBe(false)

    act(() => store().clearHolds())
    expect(result.current).toBe(true)
  })

  it('hides while another tool is armed', () => {
    const { result } = renderHook(() => useEmptyWallGlowVisible())

    act(() => store().setEditorMode('select'))

    expect(result.current).toBe(false)
  })
})

describe('placementGlowDriver', () => {
  let frames: FrameRequestCallback[] = []
  let now = 0

  beforeEach(() => {
    frames = []
    now = 0
    vi.spyOn(performance, 'now').mockImplementation(() => now)
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb))
    vi.stubGlobal('cancelAnimationFrame', () => {})
    placementGlowDriver.stop()
  })

  afterEach(() => {
    placementGlowDriver.setReduced(false)
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  const runFrame = (atMs: number) => {
    now = atMs
    const pending = frames
    frames = []
    pending.forEach((cb) => cb(atMs))
  }

  it('fades in over duration.fast and then stops asking for frames', () => {
    placementGlowDriver.fadeTo(1, 150)

    runFrame(75)
    expect(PLACEMENT_GLOW_UNIFORMS.uGlowStrength.value).toBeCloseTo(0.5)

    runFrame(150)
    expect(PLACEMENT_GLOW_UNIFORMS.uGlowStrength.value).toBe(1)
    expect(frames).toHaveLength(0)
  })

  it('appears in one frame under reduced motion', () => {
    placementGlowDriver.setReduced(true)

    placementGlowDriver.fadeTo(1, 150)
    runFrame(1)

    expect(PLACEMENT_GLOW_UNIFORMS.uGlowStrength.value).toBe(1)
    expect(frames).toHaveLength(0)
  })
})
