import * as THREE from 'three'
import type { Point2 } from '@crimp-studio/wall-geometry'
import { CM_TO_M, hingeSegment } from '@crimp-studio/wall-geometry'
import type { WallFace } from '@crimp-studio/wall-geometry'
import { HINGE } from '../config/hingeStyle'

/**
 * Where the hinge marker goes on a panel, in the panel's own frame and in
 * metres. Every face keeps its hinge at v = 0, root faces included: the root
 * hinges on the floor, which is the one hinge the wall never draws and the one
 * the bend control talks about most (ADR-010).
 */
export interface HingeMarker {
  /** Midpoint of the hinge along the panel's u axis */
  centerX: number
  /** How long the hinge runs */
  length: number
  /** Both ends of the hinge, where its knuckles go */
  ends: [number, number]
  /** Where along the hinge the direction arc is drawn */
  arcX: number
  /** Radius the direction arc is drawn at */
  arcRadius: number
}

export function hingeMarkerOf(face: WallFace): HingeMarker {
  const { from, to } = hingeSegment(face)
  const left = from * CM_TO_M
  const right = to * CM_TO_M

  return {
    centerX: (left + right) / 2,
    length: right - left,
    ends: [left, right],
    arcX: right + HINGE.arcOffset,
    arcRadius: arcRadiusFor(face.outline),
  }
}

/** A panel shorter than the arc gets a smaller one rather than one hanging off it */
function arcRadiusFor(outline: Point2[]): number {
  const vSpan = (Math.max(...outline.map(([, v]) => v)) - Math.min(...outline.map(([, v]) => v))) * CM_TO_M

  return Math.max(HINGE.arcRadiusMin, Math.min(HINGE.arcRadius, vSpan * HINGE.arcRadiusOfHeight))
}

/**
 * The arc a positive bend sweeps, as points in the panel's frame.
 *
 * A bend turns the panel about its own +X, so a point at (0, r, 0) on the
 * surface travels to (0, r cos t, r sin t). Drawing exactly that path is what
 * makes the marker true rather than decorative: it is the motion, not a symbol
 * for it.
 */
export function bendArcPoints(
  centerX: number,
  radius: number,
  sweepDeg: number = HINGE.arcSweepDeg,
  segments: number = HINGE.arcSegments,
): THREE.Vector3[] {
  const sweep = THREE.MathUtils.degToRad(sweepDeg)

  return Array.from({ length: segments + 1 }, (_, i) => {
    const t = (sweep * i) / segments
    return new THREE.Vector3(centerX, radius * Math.cos(t), radius * Math.sin(t))
  })
}

/** Which way the arc is travelling where it ends, for the arrowhead to point along */
export function bendArcTangent(sweepDeg: number = HINGE.arcSweepDeg): THREE.Vector3 {
  const sweep = THREE.MathUtils.degToRad(sweepDeg)

  return new THREE.Vector3(0, -Math.sin(sweep), Math.cos(sweep))
}
