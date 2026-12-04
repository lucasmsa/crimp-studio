import { describe, expect, it } from 'vitest'
import type { Point2 } from '@crimp-studio/wall-geometry'
import { SEAM_ANGLE_STEP_DEG, TNUT_PITCH_CM, snapSeamAnchor, snapSeamToward } from '../seamSnap'

const angleOf = (from: Point2, to: Point2) =>
  (Math.atan2(to[1] - from[1], to[0] - from[0]) * 180) / Math.PI

describe('snapSeamAnchor', () => {
  it('lands a press on the nearest crossing between T-nuts', () => {
    expect(snapSeamAnchor([150, 250])).toEqual([10 * TNUT_PITCH_CM, 16 * TNUT_PITCH_CM])
  })

  it('keeps a press already on a sheet join on it', () => {
    expect(snapSeamAnchor([122, 0])).toEqual([122, 0])
  })
})

describe('snapSeamToward', () => {
  it('turns a nearly level drag into a level one', () => {
    const anchor: [number, number] = [0, 0]

    const toward = snapSeamToward(anchor, [100, 6])

    expect(toward[1]).toBeCloseTo(0)
    expect(toward[0]).toBeGreaterThan(0)
  })

  it('rounds any drag to the nearest angle step', () => {
    const anchor: [number, number] = [30, 30]

    const toward = snapSeamToward(anchor, [30 + 100, 30 + 100 * Math.tan((157 * Math.PI) / 180 - Math.PI)])

    const steps = angleOf(anchor, toward) / SEAM_ANGLE_STEP_DEG
    expect(steps).toBeCloseTo(Math.round(steps))
  })
})
