import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { advanceFade, BOLT_PITCH_M, landingRingRadius, nearestBolt, showsEmptyWallGlow, showsPlacementGlow } from '../placementGlow'
import { PLACEMENT_GLOW_UNIFORMS, patchPlacementGlow } from '../placementGlowShader'

describe('showsEmptyWallGlow', () => {
  it('shows on an empty wall while Place Holds is armed', () => {
    expect(showsEmptyWallGlow(0, 'holds')).toBe(true)
  })

  it('hides once a hold is on the wall', () => {
    expect(showsEmptyWallGlow(1, 'holds')).toBe(false)
  })

  it('hides under every other tool, where a click would not place a hold', () => {
    for (const mode of ['select', 'shape', 'blade', 'trim'] as const) {
      expect(showsEmptyWallGlow(0, mode)).toBe(false)
    }
  })
})

describe('showsPlacementGlow', () => {
  const ready = {
    mode: 'holds' as const,
    selectedHoldIds: [] as string[],
    placedHoldId: null as string | null,
    faceId: 'root',
    pointerHeld: false,
    gestureInProgress: false,
    overHold: false,
  }

  it('shows whenever Place Holds is armed and a click would place, holds on the wall or not', () => {
    expect(showsPlacementGlow(ready)).toBe(true)
  })

  it('keeps showing right after a placement, since the next click places again', () => {
    expect(showsPlacementGlow({ ...ready, selectedHoldIds: ['h1'], placedHoldId: 'h1' })).toBe(true)
  })

  it('hides while another hold is selected, because the click deselects instead', () => {
    expect(showsPlacementGlow({ ...ready, selectedHoldIds: ['h1'] })).toBe(false)
  })

  it('hides under every other tool', () => {
    for (const mode of ['select', 'shape', 'blade', 'trim'] as const) {
      expect(showsPlacementGlow({ ...ready, mode })).toBe(false)
    }
  })

  it('hides while the pointer is held: a drag, an orbit or a box', () => {
    expect(showsPlacementGlow({ ...ready, pointerHeld: true })).toBe(false)
  })

  it('hides while holds are carried, a box is drawn or a seam is drawn', () => {
    expect(showsPlacementGlow({ ...ready, gestureInProgress: true })).toBe(false)
  })

  it('hides over a hold, where a click selects it', () => {
    expect(showsPlacementGlow({ ...ready, overHold: true })).toBe(false)
  })
})

describe('nearestBolt', () => {
  it('lands on the T-nut grid, half a pitch in from the panel corner', () => {
    expect(nearestBolt(0, 0)).toEqual({ x: BOLT_PITCH_M / 2, y: BOLT_PITCH_M / 2 })
  })

  it('picks the closer of two neighbouring bolts', () => {
    const between = BOLT_PITCH_M * 1.4

    expect(nearestBolt(between, between).x).toBeCloseTo(BOLT_PITCH_M * 1.5)
    expect(nearestBolt(BOLT_PITCH_M * 0.9, 0).x).toBeCloseTo(BOLT_PITCH_M * 0.5)
  })

  it('keeps the grid running past the first sheet, one pitch per bolt', () => {
    const far = nearestBolt(2.0, 3.0)

    expect((far.x / BOLT_PITCH_M) % 1).toBeCloseTo(0.5)
    expect((far.y / BOLT_PITCH_M) % 1).toBeCloseTo(0.5)
    expect(Math.abs(far.x - 2.0)).toBeLessThanOrEqual(BOLT_PITCH_M / 2)
  })
})

describe('advanceFade', () => {
  it('moves toward its target by the share of the duration that passed', () => {
    expect(advanceFade(0, 1, 75, 150, false)).toBeCloseTo(0.5)
    expect(advanceFade(1, 0, 75, 150, false)).toBeCloseTo(0.5)
  })

  it('never passes its target', () => {
    expect(advanceFade(0.9, 1, 150, 150, false)).toBe(1)
    expect(advanceFade(0.1, 0, 150, 150, false)).toBe(0)
  })

  it('lands at once under reduced motion, appearing and disappearing without a fade', () => {
    expect(advanceFade(0, 1, 1, 150, true)).toBe(1)
    expect(advanceFade(1, 0, 1, 150, true)).toBe(0)
  })
})

describe('landingRingRadius', () => {
  it('is a hold-sized ring, in metres', () => {
    const radius = landingRingRadius('jug', null)

    expect(radius).toBeGreaterThan(0.03)
    expect(radius).toBeLessThan(0.3)
  })

  it('takes the widest model when none is armed, so the ring holds whatever the roll lands', () => {
    expect(landingRingRadius('jug', null)).toBeGreaterThanOrEqual(landingRingRadius('jug', 'ch1_xs'))
  })
})

describe('patchPlacementGlow', () => {
  it('reaches the toon and standard shaders the wall panels use', () => {
    for (const lib of [THREE.ShaderLib.toon, THREE.ShaderLib.standard]) {
      const shader = { uniforms: {}, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader } as Parameters<typeof patchPlacementGlow>[0]

      patchPlacementGlow(shader)

      expect(shader.vertexShader).toContain('vGlowWorld = (modelMatrix')
      expect(shader.fragmentShader).toContain('uniform float uGlowStrength')
      expect(shader.fragmentShader).toContain('diffuseColor.rgb = mix(diffuseColor.rgb, uGlowInk')
      expect(shader.uniforms.uGlowStrength).toBe(PLACEMENT_GLOW_UNIFORMS.uGlowStrength)
    }
  })
})
