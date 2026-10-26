import type { FaceTransforms, MountedHold, SurfaceFrame } from '@crimp-studio/wall-geometry'
import { holdSurfaceFrame } from '@crimp-studio/wall-geometry'
import type { Hold } from '@/stores/wallStore'
import { volumeFacet } from './volumeFacets'

/**
 * Where each hold sits in the world, through its face or through its volume
 * and the volume's facet (ADR-018). The one place facet frames are passed into
 * the chain.
 */
export function holdFramesOn<T extends MountedHold & Pick<Hold, 'type' | 'variant' | 'size'>>(
  holds: readonly T[],
  transforms: FaceTransforms,
): (hold: T) => SurfaceFrame | undefined {
  const byId = new Map<string, T>(holds.map((hold) => [hold.id, hold]))
  const facetFrameOf = (volume: MountedHold, facet: number) => {
    const hold = byId.get(volume.id)
    return hold ? volumeFacet(hold, facet)?.frame : undefined
  }
  return (hold) => holdSurfaceFrame(hold, transforms, byId, facetFrameOf)
}
