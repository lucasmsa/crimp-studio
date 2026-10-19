import { useMemo } from 'react'
import type * as THREE from 'three'
import type { Hold } from '@/stores/wallStore'
import { getSurfaceConfig } from '../config/holdFinishConfig'
import { measureFootprint } from '../utils/holdSurface'
import type { HoldGeometrySet } from '../utils/holdGeometrySet'
import { getChalkTexture, getFinishTexture } from '../utils/finishTextures'

export interface HoldSurfaceLayer {
  key: string
  /** Every triangle, or only the upward-facing grip side */
  part: 'full' | 'grip'
  geometry: THREE.BufferGeometry
  map: THREE.Texture
  tinted: boolean
  opacity: number
}

/**
 * What a hold's finish and chalk add to its mesh (ADR-015): the geometry to
 * draw, with UVs once anything is textured, a texture for the hold itself, and
 * layers drawn over it. A plain, clean hold gets its own geometry back and no
 * textures, so it costs exactly what it did before finishes existed. The
 * textured geometry is built once per shape and shared like the shape itself.
 */
export function useHoldSurface(hold: Hold, shapes: HoldGeometrySet) {
  const { geometry } = shapes
  const finish = hold.finish ?? 'plain'
  const chalk = hold.chalk ?? false
  const footprint = useMemo(() => measureFootprint(geometry), [geometry])

  /* Stable while the hold's shape and finish are, so a hold that re-renders
     for an unrelated reason hands its batches the same layers */
  return useMemo(() => {
    const config = getSurfaceConfig(finish, chalk)
    const textured = config.base !== null || config.layers.length > 0
    const surface = textured ? shapes.surface() : null

    const layers: HoldSurfaceLayer[] = surface
      ? config.layers.map((layer, index) => ({
        key: `${layer.texture}-${layer.part}-${index}`,
        part: layer.part,
        geometry: surface[layer.part],
        map: layer.texture === 'chalk' ? getChalkTexture(hold.id, footprint) : getFinishTexture(layer.texture, hold.id),
        tinted: layer.tinted,
        opacity: layer.opacity,
      }))
      : []

    return {
      geometry: surface?.full ?? geometry,
      map: config.base ? getFinishTexture(config.base, hold.id) : null,
      layers,
    }
  }, [shapes, geometry, finish, chalk, hold.id, footprint])
}
