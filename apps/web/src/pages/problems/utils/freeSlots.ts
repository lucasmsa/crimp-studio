import { computeFaceTransforms, faceMount, outlineBounds, resolveWallSurfaces } from '@crimp-studio/wall-geometry'
import { NEW_HOLD_SIZES_CM, type GenSlot } from '@crimp-studio/route-gen'
import type { Wall } from '@/stores/wallStore'
import { planHoldPlacement } from '@/stores/utils/holdPlacement'
import { holdFramesOn } from '@/pages/editor/components/WallCanvas3D/utils/holdFrames'
import { measureHoldFootprint } from '@/pages/editor/components/WallCanvas3D/utils/holdFootprint'
import { getModelVariants } from '@/pages/editor/components/WallCanvas3D/utils/holdModels'
import { DEFAULT_HOLD_SIZE } from '@/pages/editor/components/WallCanvas3D/config/holdGeometryConfig'
import { TNUT_PITCH_CM } from '@/pages/editor/components/WallCanvas3D/utils/seamSnap'
import { genPlacement as genPlacementOf } from './toGenWall'

/** A free T-nut a new hold could go on: where it is on its panel, and as the generator reads it */
export interface FreeSlot extends GenSlot {
  faceId: string
  u: number
  v: number
}

/* Two nuts apart, so new holds on neighbouring slots can never touch each other (ADR-027) */
const SLOT_STEP_CM = 2 * TNUT_PITCH_CM

/* A slot has room for a jug at the largest size a new hold comes in, so any new hold fits it */
const slotBox = () => measureHoldFootprint('jug', getModelVariants('jug')[0]?.variant, Math.max(...NEW_HOLD_SIZES_CM))

/**
 * The free T-nuts a new hold could be bolted to, two nuts apart across every
 * panel: each spot asked through the editor's own placement check, so it is on
 * the plywood, clear of the edges and of every hold, and on a nut. Volume
 * facets get none.
 */
export function freeSlots(wall: Pick<Wall, 'faces' | 'holds'>): FreeSlot[] {
  const box = slotBox()
  const seen = new Set<string>()
  const spots = resolveWallSurfaces(wall.faces).surfaces.flatMap((surface) => {
    const { uMin, uMax, vMin, vMax } = outlineBounds(surface.outline)
    const found: { faceId: string; u: number; v: number }[] = []
    for (let u = uMin + TNUT_PITCH_CM / 2; u <= uMax; u += SLOT_STEP_CM) {
      for (let v = vMin + TNUT_PITCH_CM / 2; v <= vMax; v += SLOT_STEP_CM) {
        const plan = planHoldPlacement(wall, surface.id, u, v, box)
        const key = plan && `${surface.id}:${Math.round(plan.u)}:${Math.round(plan.v)}`
        if (!plan?.fits || !key || seen.has(key)) continue
        /* A spot clamped off an edge can land one nut from its neighbour; that one is skipped */
        if (found.some((spot) => Math.hypot(spot.u - plan.u, spot.v - plan.v) < SLOT_STEP_CM - 1)) continue
        seen.add(key)
        found.push({ faceId: surface.id, u: plan.u, v: plan.v })
      }
    }
    return found
  })

  const asHolds = spots.map((spot, i) => ({ id: `slot-${i}`, type: 'jug' as const, size: DEFAULT_HOLD_SIZE, mount: faceMount(spot.faceId), u: spot.u, v: spot.v }))
  const frameOf = holdFramesOn(asHolds, computeFaceTransforms(wall.faces))
  return spots.flatMap((spot, i) => {
    const frame = frameOf(asHolds[i])
    return frame ? [{ id: `${spot.faceId}:${Math.round(spot.u)}:${Math.round(spot.v)}`, ...spot, ...genPlacementOf(frame) }] : []
  })
}
