import * as THREE from 'three'
import { CM_TO_M, HOLD_EMBED_DEPTH, seatedFootprintRadius, type FacetFrame } from '@crimp-studio/wall-geometry'
import type { Hold } from '@/stores/wallStore'
import { holdGeometryConfigs } from '../config/holdGeometryConfig'
import { volumeFacet } from './volumeFacets'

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
