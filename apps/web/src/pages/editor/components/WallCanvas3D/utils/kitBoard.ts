import type { FaceTree, ResolvedSurface } from '@crimp-studio/wall-geometry'
import { panelShapeIsActive } from '@crimp-studio/wall-geometry'

/** Which board of a box a surface is, or null for a plain panel of the wall */
export type BoardRole = 'side' | 'front' | null

/** A recess's or prow's front and sides are drawn as the boards a builder cuts (ADR-023) */
export function boardRole(surface: ResolvedSurface, faces: FaceTree): BoardRole {
  if (surface.kind === 'side') return 'side'
  return panelShapeIsActive(faces.byId[surface.ownerId]?.shape) ? 'front' : null
}
