import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import type { FaceTree } from '@crimp-studio/wall-geometry'
import { computeFaceTransforms, listFaces, resolveWallSurfaces } from '@crimp-studio/wall-geometry'

/** Stiff enough to feel like plywood swinging, damped enough not to wobble */
const STIFFNESS = 90
const DAMPING = 18
/** Below this the spring has arrived and the per-frame rebuild can stop */
const REST_EPSILON = 0.01
/** How far a freshly cut piece opens before it settles flush, in degrees */
const OPEN_DEG = 8

interface AngleSpring {
  value: number
  velocity: number
}

/**
 * Animates a bend by springing the angles and rebuilding the tree from them
 * every frame, then writing the result straight onto the face groups.
 *
 * Springing the angles rather than the finished transforms is what keeps the
 * wall watertight: a face's position comes from its parent's rotation, so
 * easing positions and orientations separately walks each origin off its hinge
 * and cracks the seam open mid-animation. Every frame here is a valid tree.
 *
 * The groups are driven imperatively for the same reason the transforms are
 * not React state: a re-render between frames would snap the wall to its
 * settled shape.
 *
 * A face that a blade just made starts its spring a few degrees open, so the
 * cut is seen to open and settle: it says which piece is new and that it is the
 * one that now bends (ADR-011).
 */
export function useFaceAngleSprings(
  faces: FaceTree,
  faceGroups: React.RefObject<Map<string, THREE.Group>>,
  justCutFaceId: string | null,
  fallbackFaces: FaceTree = faces,
) {
  const springs = useRef(new Map<string, AngleSpring>())
  const writtenFaces = useRef<FaceTree | null>(null)

  const targets = useMemo(
    () => new Map(listFaces(faces).map((face) => [face.id, face.angle])),
    [faces],
  )

  useFrame((_, delta) => {
    /* A long frame (tab wake-up, heavy load) would overshoot the spring */
    const step = Math.min(delta, 1 / 30)
    let moving = false

    for (const [faceId, target] of targets) {
      const spring =
        springs.current.get(faceId) ??
        { value: target + (faceId === justCutFaceId ? OPEN_DEG : 0), velocity: 0 }
      const offset = target - spring.value

      if (Math.abs(offset) < REST_EPSILON && Math.abs(spring.velocity) < REST_EPSILON) {
        spring.value = target
        spring.velocity = 0
      } else {
        spring.velocity += (offset * STIFFNESS - spring.velocity * DAMPING) * step
        spring.value += spring.velocity * step
        moving = true
      }

      springs.current.set(faceId, spring)
    }

    for (const faceId of springs.current.keys()) {
      if (!targets.has(faceId)) springs.current.delete(faceId)
    }

    /* A new tree (a cut, a merge, a fresh angle) has to be written once even
       when no spring is travelling, or the new face renders at the origin */
    const treeChanged = writtenFaces.current !== faces
    if (!moving && !treeChanged) return
    writtenFaces.current = faces

    const structural = computeFaceTransforms(withSprungAngles(faces, springs.current))
    const { transforms } = resolveWallSurfaces(faces, structural)

    const fallback = resolveWallSurfaces(fallbackFaces, structural).transforms
    for (const [faceId, group] of faceGroups.current) {
      const transform = transforms[faceId] ?? fallback[faceId]
      if (!transform) continue
      group.position.copy(transform.position)
      group.quaternion.copy(transform.quaternion)
    }
  })
}

function withSprungAngles(faces: FaceTree, springs: Map<string, AngleSpring>): FaceTree {
  const byId = { ...faces.byId }

  for (const [faceId, spring] of springs) {
    if (byId[faceId]) byId[faceId] = { ...byId[faceId], angle: spring.value }
  }

  return { rootId: faces.rootId, byId }
}
