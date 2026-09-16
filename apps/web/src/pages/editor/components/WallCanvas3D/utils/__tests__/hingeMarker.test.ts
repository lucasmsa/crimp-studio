import { describe, it, expect } from 'vitest'
import { createRootFaceTree, getFace } from '@crimp-studio/wall-geometry'
import { bendArcPoints, bendArcTangent, hingeMarkerOf } from '../hingeMarker'
import { HINGE } from '../../config/hingeStyle'

const rootFace = (width = 400, height = 500) => {
  const tree = createRootFaceTree(width, height, '#ffffff')
  return getFace(tree, tree.rootId)
}

describe('hingeMarkerOf', () => {
  it('spans the panel s floor edge, centred on it', () => {
    const marker = hingeMarkerOf(rootFace())

    expect(marker.length).toBeCloseTo(4)
    expect(marker.centerX).toBeCloseTo(2)
  })

  it('shrinks the arc on a panel too short to carry a full one', () => {
    expect(hingeMarkerOf(rootFace(400, 500)).arcRadius).toBeCloseTo(HINGE.arcRadius)
    expect(hingeMarkerOf(rootFace(400, 40)).arcRadius).toBeCloseTo(0.18)
    expect(hingeMarkerOf(rootFace(400, 10)).arcRadius).toBeCloseTo(HINGE.arcRadiusMin)
  })
})

describe('bendArcPoints', () => {
  it('starts on the panel surface and leaves it, which is where a bend goes', () => {
    const points = bendArcPoints(1, 0.5, 90, 2)

    expect(points[0].toArray().map((n) => +n.toFixed(6))).toEqual([1, 0.5, 0])
    expect(points.at(-1)!.y).toBeCloseTo(0)
    expect(points.at(-1)!.z).toBeCloseTo(0.5)
  })

  it('stays on the hinge it was given', () => {
    expect(bendArcPoints(1.4, 0.3).every((p) => p.x === 1.4)).toBe(true)
  })

  it('keeps every point on the arc s radius', () => {
    expect(
      bendArcPoints(0, 0.4).every((p) => Math.abs(Math.hypot(p.y, p.z) - 0.4) < 1e-9),
    ).toBe(true)
  })
})

describe('bendArcTangent', () => {
  it('points the way the arc is travelling where it ends', () => {
    const tangent = bendArcTangent(0)
    expect(tangent.toArray().map((n) => +n.toFixed(6))).toEqual([0, 0, 1])

    expect(bendArcTangent(90).y).toBeCloseTo(-1)
  })
})
