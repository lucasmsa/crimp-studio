import * as THREE from 'three'
import { CM_TO_M, HOLD_EMBED_DEPTH, seatedFootprintRadius, type FacetFrame } from '@crimp-studio/wall-geometry'
import type { Hold } from '@/stores/wallStore'
import { holdGeometryConfigs } from '../config/holdGeometryConfig'
import { volumeFacet } from './volumeFacets'
import { facetUnderPointer } from './facetHit'

export interface SeatedFacetGroup {
  index: number
  /** In the volume's model frame, before its own turn */
  frame: FacetFrame
  holds: Hold[]
}

/** The holds on one volume's facets, and where that volume's model frame sits on its panel */
export interface SeatedVolumeGroup {
  volumeId: string
  /** The volume's origin in its panel's frame, metres, where its mesh is drawn */
  position: [number, number, number]
  /** The volume's own turn about its panel's normal, radians */
  rotationZ: number
  facets: SeatedFacetGroup[]
}

/**
 * The holds bolted to these volumes' facets, grouped so each draws under its
 * volume's pose and its facet's frame, inside the panel the volume is on: a
 * bend then carries them with the volume, and their panel's batches draw them
 * (ADR-018). A hold on a facet its volume does not have is left out.
 */
export function seatedHoldGroups(volumes: readonly Hold[], holds: readonly Hold[]): SeatedVolumeGroup[] {
  const groups: SeatedVolumeGroup[] = []

  for (const volume of volumes) {
    if (volume.type !== 'volume') continue
    const byFacet = new Map<number, SeatedFacetGroup>()

    for (const hold of holds) {
      if (hold.mount.kind !== 'volume' || hold.mount.volumeId !== volume.id) continue
      const index = hold.mount.facet
      const existing = byFacet.get(index)
      if (existing) {
        existing.holds.push(hold)
        continue
      }
      const facet = volumeFacet(volume, index)
      if (facet) byFacet.set(index, { index, frame: facet.frame, holds: [hold] })
    }

    if (byFacet.size === 0) continue
    groups.push({
      volumeId: volume.id,
      position: volumeModelOrigin(volume),
      rotationZ: THREE.MathUtils.degToRad(volume.rotation ?? 0),
      facets: [...byFacet.values()].sort((a, b) => a.index - b.index),
    })
  }

  return groups
}

/**
 * The hold bolted to this facet whose ring covers (u, v), cm from the facet's
 * middle, nearest first. A volume's hit area wraps the holds on it, so a press
 * there asks this before it takes the volume.
 */
export function riderAt(holds: readonly Hold[], volumeId: string, facet: number, u: number, v: number): Hold | undefined {
  let nearest: Hold | undefined
  let nearestDistance = Infinity
  for (const hold of holds) {
    if (hold.mount.kind !== 'volume' || hold.mount.volumeId !== volumeId || hold.mount.facet !== facet) continue
    const distance = Math.hypot(hold.u - u, hold.v - v)
    const reach = seatedFootprintRadius(hold.collisionBox ?? { halfW: 0, halfH: 0 })
    if (distance <= reach && distance < nearestDistance) {
      nearest = hold
      nearestDistance = distance
    }
  }
  return nearest
}

/** A press on a volume's hit area, as the pointer event reports it */
export interface VolumePress {
  ray: THREE.Ray
  /** The volume's hit area, whose parent places the volume on its panel */
  object: THREE.Object3D
  /** Everything the press passes through, nearest first */
  intersections: ReadonlyArray<{ object: THREE.Object3D }>
}

/**
 * The hold bolted to this volume that a press on the volume is really on. A
 * volume's hit area wraps the holds on it, so the press reaches the volume
 * first and this decides whether it was meant for one of them: one whose own
 * hit area the press passes through, as easy to hit as on a panel, or else
 * one whose ring covers where the press meets the facet.
 */
export function riderUnderPress(holds: readonly Hold[], volumeId: string, press: VolumePress): string | undefined {
  const volume = holds.find((hold) => hold.id === volumeId)
  if (volume?.type !== 'volume') return undefined
  const passedThrough = riderHitArea(volumeId, press.intersections)
  if (passedThrough) return passedThrough
  const hit = facetUnderPointer(volume, press.ray, press.object)
  return hit ? riderAt(holds, volumeId, hit.index, hit.u, hit.v)?.id : undefined
}

/** The nearest hit area among these that belongs to a hold bolted to this volume */
export function riderHitArea(volumeId: string, intersections: ReadonlyArray<{ object: THREE.Object3D }>): string | undefined {
  for (const { object } of intersections) {
    const { holdId, ridesOn } = object.userData as { holdId?: unknown; ridesOn?: unknown }
    if (ridesOn === volumeId && typeof holdId === 'string') return holdId
  }
  return undefined
}

/** Where a volume's model frame sits in its panel's frame, metres, as its mesh is drawn */
export function volumeModelOrigin(volume: Pick<Hold, 'u' | 'v'>): [number, number, number] {
  return [volume.u * CM_TO_M, volume.v * CM_TO_M, -HOLD_EMBED_DEPTH + holdGeometryConfigs.volume.zOffset]
}

/** A volume's model frame in the world, from its panel's world frame: placed, then turned */
export function volumeModelMatrix(volume: Pick<Hold, 'u' | 'v' | 'rotation'>, panelWorld: THREE.Matrix4): THREE.Matrix4 {
  return panelWorld.clone()
    .multiply(new THREE.Matrix4().makeTranslation(...volumeModelOrigin(volume)))
    .multiply(new THREE.Matrix4().makeRotationZ(THREE.MathUtils.degToRad(volume.rotation ?? 0)))
}

/** Where a hold at (u, v) on a volume's facet is bolted, in the world: the frame `facetUnderRay` measures in */
export function seatedBoltWorld(
  volume: Pick<Hold, 'type' | 'variant' | 'size' | 'u' | 'v' | 'rotation'>,
  facetIndex: number,
  u: number,
  v: number,
  panelWorld: THREE.Matrix4,
): THREE.Vector3 | undefined {
  const facet = volumeFacet(volume, facetIndex)
  if (!facet) return undefined
  const model = volumeModelMatrix(volume, panelWorld)
  const turn = new THREE.Quaternion()
  model.decompose(new THREE.Vector3(), turn, new THREE.Vector3())
  const along = new THREE.Vector3(u * CM_TO_M, v * CM_TO_M, 0).applyQuaternion(turn.multiply(facet.frame.quaternion))
  return facet.frame.origin.clone().applyMatrix4(model).add(along)
}
