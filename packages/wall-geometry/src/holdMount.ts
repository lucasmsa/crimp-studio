import * as THREE from 'three'
import type { FaceTransforms } from './faceTransform'
import { faceLocalToWorld } from './faceTransform'
import { CM_TO_M } from './units'

/**
 * What a hold is bolted to (ADR-018): a wall surface, or a flat facet of a
 * volume that is itself on a wall surface. One level deep: a volume never
 * mounts on a volume.
 */
export type HoldMount =
  | { kind: 'face'; faceId: string }
  | { kind: 'volume'; volumeId: string; facet: number }

/** The part of a hold the mount chain reads; the store's holds fit this */
export interface MountedHold {
  id: string
  mount: HoldMount
  /** cm on the face from its frame origin, or on the facet from its centre */
  u: number
  v: number
  rotation?: number
}

/**
 * A volume facet in the volume's model frame: origin on the facet, +Z out of
 * it, +X level along it. Metres at the volume's placed scale, before the
 * volume's own rotation, which the chain applies.
 */
export interface FacetFrame {
  origin: THREE.Vector3
  quaternion: THREE.Quaternion
}

/** Looks a volume's facet up; undefined when the model has no such facet */
export type FacetFrameOf = (volume: MountedHold, facet: number) => FacetFrame | undefined

/** Where a hold's (u, v) lands in the world, oriented like the surface under it */
export interface SurfaceFrame {
  position: THREE.Vector3
  quaternion: THREE.Quaternion
}

const Z_AXIS = new THREE.Vector3(0, 0, 1)

export function faceMount(faceId: string): HoldMount {
  return { kind: 'face', faceId }
}

/** The wall surface a hold is bolted to directly, or undefined for a hold on a volume */
export function mountedFaceId(hold: { mount: HoldMount }): string | undefined {
  return hold.mount.kind === 'face' ? hold.mount.faceId : undefined
}

/**
 * The surface frame at a hold's (u, v), through its face, or through its face,
 * its volume and the volume's facet. The hold's own rotation is not in it:
 * callers turn the hold about the frame's +Z, as they turn a hold on a face.
 * Undefined when anything in the chain is missing.
 */
export function holdSurfaceFrame(
  hold: MountedHold,
  transforms: FaceTransforms,
  holdsById: ReadonlyMap<string, MountedHold>,
  facetFrameOf?: FacetFrameOf,
): SurfaceFrame | undefined {
  const { mount } = hold
  if (mount.kind === 'face') {
    const transform = transforms[mount.faceId]
    if (!transform) return undefined
    return { position: faceLocalToWorld(transform, hold.u, hold.v), quaternion: transform.quaternion.clone() }
  }

  const volume = holdsById.get(mount.volumeId)
  if (!volume || volume.mount.kind !== 'face') return undefined
  const base = holdSurfaceFrame(volume, transforms, holdsById)
  const facet = facetFrameOf?.(volume, mount.facet)
  if (!base || !facet) return undefined

  const model = base.quaternion.clone().multiply(turnAboutZ(volume.rotation))
  const quaternion = model.clone().multiply(facet.quaternion)
  const position = facet.origin.clone().applyQuaternion(model).add(base.position)
    .add(new THREE.Vector3(hold.u * CM_TO_M, hold.v * CM_TO_M, 0).applyQuaternion(quaternion))
  return { position, quaternion }
}

/** A point (u, v) cm across a frame and `outward` metres off it */
export function pointOnSurface(frame: SurfaceFrame, u: number, v: number, outward = 0): THREE.Vector3 {
  return new THREE.Vector3(u * CM_TO_M, v * CM_TO_M, outward).applyQuaternion(frame.quaternion).add(frame.position)
}

/**
 * A facet's frame from its outward normal and flat polygon (model frame,
 * metres, as `tools/holds/volumes.json` lists them), scaled like the volume.
 * The origin is the polygon's centroid; +X is the model's +X laid onto the
 * facet, or its +Y where the facet faces along X.
 */
export function facetFrameFromPolygon(
  normal: readonly [number, number, number],
  polygon: readonly (readonly [number, number, number])[],
  scale: number,
): FacetFrame {
  const z = new THREE.Vector3(...normal).normalize()
  const centroid = polygon
    .reduce((sum, [x, y, w]) => sum.add(new THREE.Vector3(x, y, w)), new THREE.Vector3())
    .divideScalar(polygon.length)

  const level = alongFacet(new THREE.Vector3(1, 0, 0), z) ?? alongFacet(new THREE.Vector3(0, 1, 0), z)!
  const y = new THREE.Vector3().crossVectors(z, level)
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(level, y, z))

  return { origin: centroid.multiplyScalar(scale), quaternion }
}

function alongFacet(axis: THREE.Vector3, normal: THREE.Vector3): THREE.Vector3 | undefined {
  const projected = axis.clone().addScaledVector(normal, -axis.dot(normal))
  return projected.lengthSq() > 1e-6 ? projected.normalize() : undefined
}

function turnAboutZ(degrees = 0): THREE.Quaternion {
  return new THREE.Quaternion().setFromAxisAngle(Z_AXIS, THREE.MathUtils.degToRad(degrees))
}
