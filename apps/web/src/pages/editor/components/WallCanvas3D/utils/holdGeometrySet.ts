import type * as THREE from 'three'
import { HOLD_EMBED_DEPTH } from '@crimp-studio/wall-geometry'
import { createOutlineGeometry } from '@/lib/three/outline'
import { toonConfig } from '../config/sceneStyleConfig'
import { buildSurfaceGeometry, type SurfaceGeometry } from './holdSurface'
import { createSharedCache } from './sharedCache'

/**
 * A hold's mesh geometry and what is built from it, made once per shape and
 * drawn by every hold of that model and size. The outline hull and the
 * textured surface are built the first time a hold asks for them.
 */
export interface HoldGeometrySet {
  geometry: THREE.BufferGeometry
  outline: () => THREE.BufferGeometry
  surface: () => SurfaceGeometry
  dispose: () => void
}

export function createHoldGeometrySet(geometry: THREE.BufferGeometry): HoldGeometrySet {
  let outline: THREE.BufferGeometry | null = null
  let surface: SurfaceGeometry | null = null

  return {
    geometry,
    /* minZ must clear HOLD_EMBED_DEPTH: the hold sits that far into the wall,
       so a hull floor below it is depth-culled and the stroke detaches wherever
       the silhouette relies on the base ring (bulging holds, upper contours) */
    outline: () => (outline ??= createOutlineGeometry(geometry, toonConfig.holdOutline, { minZ: HOLD_EMBED_DEPTH + 0.002 })),
    surface: () => (surface ??= buildSurfaceGeometry(geometry)),
    dispose: () => {
      geometry.dispose()
      outline?.dispose()
      surface?.full.dispose()
      surface?.grip.dispose()
    },
  }
}

export const holdGeometries = createSharedCache<HoldGeometrySet>((set) => set.dispose())
