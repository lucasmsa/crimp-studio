import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createDefaultWall, useWallStore } from '@/stores/wallStore'
import * as THREE from 'three'
import { colors } from '@/lib/colors'
import { useEmptyWallGlowVisible, usePlacementGlow } from '../usePlacementGlow'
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

  const panel = () => {
    const mesh = new THREE.Mesh()
    mesh.updateMatrixWorld()
    return mesh
  }

  it('draws the ring in ink where the click would place', () => {
    const mesh = panel()

    placementGlowDriver.aim(new THREE.Vector3(1, 1, 0), mesh, { center: new THREE.Vector3(1, 1, 0), refused: false })

    expect(PLACEMENT_GLOW_UNIFORMS.uRingColor.value.getHexString()).toBe(new THREE.Color(colors.scene.outline).getHexString())
  })

  it('turns the ring red where the click would be refused', () => {
    const mesh = panel()

    placementGlowDriver.aim(new THREE.Vector3(1, 1, 0), mesh, { center: new THREE.Vector3(1, 1, 0), refused: true })

    const red = new THREE.Color(colors.error)
    expect(PLACEMENT_GLOW_UNIFORMS.uRingColor.value.r).toBeGreaterThan(PLACEMENT_GLOW_UNIFORMS.uRingColor.value.g * 2)
    expect(PLACEMENT_GLOW_UNIFORMS.uRingColor.value.r).toBeLessThan(red.r)
  })

  it('puts the ring where the hold will land, not under the pointer', () => {
    const mesh = panel()

    placementGlowDriver.aim(new THREE.Vector3(0.01, 1, 0), mesh, { center: new THREE.Vector3(0.06, 1, 0), refused: false })

    expect(PLACEMENT_GLOW_UNIFORMS.uRingCenter.value.x).toBeCloseTo(0.06)
    expect(PLACEMENT_GLOW_UNIFORMS.uGlowCenter.value.x).toBeCloseTo(0.01)
  })

  it('lets go of the ring once a hold lands, until the pointer moves again', () => {
    store().replaceWall(createDefaultWall())
    useWallStore.setState({ selectedHoldType: 'jug', variantByType: {} })
    store().setEditorMode('holds')
    renderHook(() => usePlacementGlow(() => null))
    placementGlowDriver.aim(new THREE.Vector3(1, 1, 0), panel(), { center: new THREE.Vector3(1, 1, 0), refused: false })
    runFrame(150)
    expect(PLACEMENT_GLOW_UNIFORMS.uGlowStrength.value).toBe(1)

    act(() => store().addHold(store().wall.faces.rootId, 150, 200))
    runFrame(300)

    expect(PLACEMENT_GLOW_UNIFORMS.uGlowStrength.value).toBe(0)
  })

  it('appears in one frame under reduced motion', () => {
    placementGlowDriver.setReduced(true)

    placementGlowDriver.fadeTo(1, 150)
    runFrame(1)

    expect(PLACEMENT_GLOW_UNIFORMS.uGlowStrength.value).toBe(1)
    expect(frames).toHaveLength(0)
  })
})
