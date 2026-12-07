import type { GenHold } from '@crimp-studio/route-gen'
import { faceMount } from '@crimp-studio/wall-geometry'
import type { Hold } from '@/stores/wallStore'
import { getModelVariants } from '@/pages/editor/components/WallCanvas3D/utils/holdModels'
import { DEFAULT_HOLD_SIZE } from '@/pages/editor/components/WallCanvas3D/config/holdGeometryConfig'
import type { FreeSlot } from './freeSlots'

/** A model of the type picked by the slot, so a ghost always shows the same hold */
function variantFor(type: Hold['type'], slotId: string): string | undefined {
  const variants = getModelVariants(type)
  if (variants.length === 0) return undefined
  const hash = [...slotId].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 7)
  return variants[hash % variants.length].variant
}

/**
 * The holds a problem would add, as editor holds on their free nuts: drawn as
 * ghosts until the problem is kept, and bolted on as they are when it is.
 */
export function ghostHolds(newHolds: GenHold[], slots: ReadonlyMap<string, FreeSlot>, color: string): Hold[] {
  return newHolds.flatMap((hold) => {
    const slot = hold.slotId === undefined ? undefined : slots.get(hold.slotId)
    if (!slot) return []
    return [{
      id: hold.id,
      type: hold.type,
      mount: faceMount(slot.faceId),
      u: slot.u,
      v: slot.v,
      size: DEFAULT_HOLD_SIZE,
      variant: variantFor(hold.type, slot.id),
      color,
    }]
  })
}
