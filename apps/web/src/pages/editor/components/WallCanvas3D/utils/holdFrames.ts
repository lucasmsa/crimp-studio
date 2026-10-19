import type { FaceTransforms, MountedHold, SurfaceFrame } from '@crimp-studio/wall-geometry'
import { holdSurfaceFrame } from '@crimp-studio/wall-geometry'

/**
 * Where each hold sits in the world, through its face or through its volume
 * (ADR-018). A hold on a volume has no frame until facet frames ship with
 * placing on facets; this is the one place that will pass them in.
 */
export function holdFramesOn<T extends MountedHold>(
  holds: readonly T[],
  transforms: FaceTransforms,
): (hold: T) => SurfaceFrame | undefined {
  const byId = new Map<string, MountedHold>(holds.map((hold) => [hold.id, hold]))
  return (hold) => holdSurfaceFrame(hold, transforms, byId)
}
