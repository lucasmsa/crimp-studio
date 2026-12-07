import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import type { SurfaceFrame } from '@crimp-studio/wall-geometry'
import { cruxArrow, holdHalfHeightCm, startStrips, topStrip } from '../problemMarks'

/** A hold on a vertical wall, 1 m across and 2 m up */
const frameAt = (x: number, y: number): SurfaceFrame => ({ position: new THREE.Vector3(x, y, 0), quaternion: new THREE.Quaternion() })

/** Which way a strip's length runs, as an angle from the wall's horizontal, in degrees */
const heading = (q: THREE.Quaternion) => {
  const axis = new THREE.Vector3(1, 0, 0).applyQuaternion(q)
  return THREE.MathUtils.radToDeg(Math.atan2(axis.y, axis.x))
}

describe('startStrips', () => {
  it('tapes a two-hand start as a V under the hold, one strip either side, pointing up at it', () => {
    const [left, right] = startStrips(frameAt(1, 2), 2, 5)

    expect(left.position.y).toBeLessThan(2 - 0.05)
    expect(right.position.y).toBeCloseTo(left.position.y)
    expect(left.position.x).toBeLessThan(1)
    expect(right.position.x).toBeGreaterThan(1)
    expect(heading(left.quaternion)).toBeCloseTo(62)
    expect(heading(right.quaternion)).toBeCloseTo(118)
  })

  it('tapes a one-hand start as a single upright strip under the hold', () => {
    const strips = startStrips(frameAt(1, 2), 1, 5)

    expect(strips).toHaveLength(1)
    expect(strips[0].position.x).toBeCloseTo(1)
    expect(heading(strips[0].quaternion)).toBeCloseTo(90)
  })

  it('sits just off the plywood, so the tape never sinks into it', () => {
    const [strip] = startStrips(frameAt(1, 2), 1, 5)

    expect(strip.position.z).toBeGreaterThan(0)
    expect(strip.position.z).toBeLessThan(0.01)
  })
})

describe('topStrip', () => {
  it('letters a strip TOP under the top hold, clear of the hold', () => {
    const strip = topStrip(frameAt(1, 4), 6)

    expect(strip.label).toBe('top')
    expect(strip.position.y).toBeLessThan(4 - 0.06)
    expect(Math.abs(heading(strip.quaternion))).toBeLessThan(5)
  })
})

describe('holdHalfHeightCm', () => {
  it('uses the hold’s measured box and falls back to its size', () => {
    expect(holdHalfHeightCm({ size: 10, collisionBox: { halfH: 4 } })).toBe(4)
    expect(holdHalfHeightCm({ size: 20 })).toBe(12)
  })
})

describe('cruxArrow', () => {
  it('runs from just off one hold to just short of the next, bowed to one side and off the wall', () => {
    const arrow = cruxArrow(frameAt(1, 1), frameAt(1, 2))
    const first = arrow.points[0]
    const last = arrow.points[arrow.points.length - 1]
    const middle = arrow.points[12]

    expect(first.y).toBeGreaterThan(1)
    expect(last.y).toBeLessThan(2)
    expect(last.y).toBeGreaterThan(1.8)
    expect(Math.abs(middle.x - 1)).toBeGreaterThan(0.1)
    expect(arrow.points.every((point) => point.z > 0.03)).toBe(true)
  })

  it('points the arrowhead at the hold moved to', () => {
    const { head } = cruxArrow(frameAt(1, 1), frameAt(1, 2))

    expect(head[1].y).toBeGreaterThan(head[0].y)
    expect(head[1].y).toBeGreaterThan(head[2].y)
  })

  it('puts the CRUX strip beside the bow, on the wall', () => {
    const { label, points } = cruxArrow(frameAt(1, 1), frameAt(1, 2))

    expect(label.label).toBe('crux')
    expect(Math.abs(label.position.x - 1)).toBeGreaterThan(Math.abs(points[12].x - 1))
    expect(label.position.z).toBeLessThan(0.01)
  })
})
