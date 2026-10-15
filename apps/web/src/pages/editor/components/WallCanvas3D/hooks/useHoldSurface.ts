import { useEffect, useMemo } from 'react'
import type * as THREE from 'three'
import type { Hold } from '@/stores/wallStore'
import { getSurfaceConfig } from '../config/holdFinishConfig'
import { buildSurfaceGeometry, measureFootprint } from '../utils/holdSurface'
import { getChalkTexture, getFinishTexture } from '../utils/finishTextures'

export interface HoldSurfaceLayer {
  key: string
  geometry: THREE.BufferGeometry
  map: THREE.Texture
  tinted: boolean
  opacity: number
}

/**
 * What a hold's finish and chalk add to its mesh (ADR-015): the geometry to
 * draw, with UVs once anything is textured, a texture for the hold itself, and
 * layers drawn over it. A plain, clean hold gets its own geometry back and no
 * textures, so it costs exactly what it did before finishes existed.
 */
export function useHoldSurface(hold: Hold, geometry: THREE.BufferGeometry) {
  const config = getSurfaceConfig(hold.finish ?? 'plain', hold.chalk ?? false)
  const textured = config.base !== null || config.layers.length > 0
  const surface = useMemo(() => (textured ? buildSurfaceGeometry(geometry) : null), [textured, geometry])
  const footprint = useMemo(() => measureFootprint(geometry), [geometry])

  useEffect(() => () => {
    surface?.full.dispose()
    surface?.grip.dispose()
  }, [surface])

  const layers: HoldSurfaceLayer[] = surface
    ? config.layers.map((layer, index) => ({
      key: `${layer.texture}-${layer.part}-${index}`,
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
}
