import type { FaceTree } from '@crimp-studio/wall-geometry'
import type { Hold, HoldType } from '@/stores/wallStore'
import {
  measureHoldFootprint,
  measureWorstCaseFootprint,
} from '../../WallCanvas3D/utils/holdFootprint'
import { getFamilyVariants } from '../../WallCanvas3D/utils/holdModels'
import { inFamily, volumeFamilyOf, type VolumeFamily } from '../../../config/volumeFamilies'
import { holdChangesFit, refitHold, rotatedHold } from '../../WallCanvas3D/utils/holdRefit'
import { planSwap } from '@/stores/utils/volumeSwap'
import type { ResizePlan } from '@/stores/utils/holdResize'

/**
 * Whether the selected holds could all become this type at once.
 *
 * Tested against the box that contains every model of the type rather than any
 * one of them, so a type is offered only when whichever model each hold lands
 * on will fit. That is what lets the click and a later random roll both be
 * safe, and it is why a type is sometimes greyed out where a smaller model of
 * it would have gone in (ADR-008). Members already of the type stay as they are.
 */
export function typeChangeFits(
  faces: FaceTree,
  holds: Hold[],
  members: Hold[],
  type: HoldType,
): boolean {
  const changed = members
    .filter((hold) => hold.type !== type)
    .map((hold) => refitHold(faces, hold, measureWorstCaseFootprint(type, hold.size, hold.rotation), { type }))
  return holdChangesFit(faces, holds, changed)
}

/** What the selected holds, all of one type, taking this model would do, the holds on a swapped volume included (ADR-018) */
export function variantChangePlan(faces: FaceTree, holds: Hold[], members: Hold[], variant: string): ResizePlan {
  const changed = members.filter((hold) => hold.variant !== variant).map((hold) =>
    refitHold(faces, hold, measureHoldFootprint(hold.type, variant, hold.size, hold.rotation), { variant }))
  return planSwap(faces, holds, changed)
}

/** Whether the selected holds, all of one type, could all take this model where they sit */
export function variantChangeFits(faces: FaceTree, holds: Hold[], members: Hold[], variant: string): boolean {
  const plan = variantChangePlan(faces, holds, members, variant)
  return plan.clear || !plan.changed
}

/** What rebuilding the selected volumes in this family would do to the wall */
export function familyChangePlan(faces: FaceTree, holds: Hold[], members: Hold[], family: VolumeFamily): ResizePlan {
  const changed = members
    .filter((hold) => hold.type === 'volume' && hold.variant && volumeFamilyOf(hold.variant) !== family)
    .map((hold) => {
      const variant = inFamily(hold.variant!, family)
      return refitHold(faces, hold, measureHoldFootprint(hold.type, variant, hold.size, hold.rotation), { variant })
    })
  return planSwap(faces, holds, changed)
}

/** Whether every selected hold has some other model of its type, in its family, that fits where it sits */
export function rollFits(faces: FaceTree, holds: Hold[], members: Hold[]): boolean {
  return members.length > 0 && members.every((hold) =>
    getFamilyVariants(hold.type, volumeFamilyOf(hold.variant)).some((model) =>
      model.variant !== hold.variant && variantChangeFits(faces, holds, [hold], model.variant)))
}

/** Whether every selected hold could turn one step on its own bolt at once */
export function rotationFits(faces: FaceTree, holds: Hold[], members: Hold[]): boolean {
  return holdChangesFit(faces, holds, members.map((hold) => rotatedHold(faces, hold)))
}
