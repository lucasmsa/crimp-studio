import { useWallStore } from '@/stores/wallStore'
import type { HoldType } from '@/stores/wallStore'
import { getModelVariants } from '../../WallCanvas3D/utils/holdModels'
import { HOLD_TYPES } from '../../../config/holdTypes'
import { formatVariantLabel } from '../../../utils/variantLabel'
import { rollFits, typeChangeFits, variantChangeFits } from '../utils/holdChangeFits'
import { sharedHoldType } from '@/stores/utils/sharedHoldType'

export interface RailOption {
  active: boolean
  /** The wall cannot take this one where the selected holds sit */
  unavailable: boolean
}

export interface TypeOption extends RailOption {
  type: HoldType
}

export interface ModelOption extends RailOption {
  variant: string
  label: string
}

/**
 * What the hold tool is set to, which is also what the selected holds are.
 *
 * One control with one meaning (ADR-008): with holds selected these buttons
 * change every one of them and arm the next placement from the same click, so
 * nothing is stashed and restored when the selection goes. A group changes all
 * together or not at all, so an option is greyed out when any member has no
 * room for it. Models belong to a type, so a group of mixed types gets its
 * model row only once a type click has made them one.
 */
export function usePlacementOptions() {
  const wall = useWallStore((state) => state.wall)
  const selectedHoldIds = useWallStore((state) => state.selectedHoldIds)
  const selectedHoldType = useWallStore((state) => state.selectedHoldType)
  const variantByType = useWallStore((state) => state.variantByType)
  const setSelectedHoldType = useWallStore((state) => state.setSelectedHoldType)
  const setSelectedVariant = useWallStore((state) => state.setSelectedVariant)
  const setHoldsType = useWallStore((state) => state.setHoldsType)
  const setHoldsVariant = useWallStore((state) => state.setHoldsVariant)
  const rollHoldsVariant = useWallStore((state) => state.rollHoldsVariant)

  const members = wall.holds.filter((hold) => selectedHoldIds.includes(hold.id))
  const editing = members.length > 0
  const sharedType = sharedHoldType(members)
  const modelType = editing ? sharedType : selectedHoldType
  const armed = variantByType[selectedHoldType] ?? null

  const types: TypeOption[] = HOLD_TYPES.map((type) => ({
    type,
    active: editing ? sharedType === type : type === selectedHoldType,
    unavailable: editing ? !typeChangeFits(wall.faces, wall.holds, members, type) : false,
  }))

  const models: ModelOption[] = modelType === null ? [] : getModelVariants(modelType).map(({ variant }) => ({
    variant,
    label: formatVariantLabel(variant),
    /* Selected holds show the model they actually are, and a group of mixed
       models lights none; with nothing selected the row shows what the next
       tap will place */
    active: editing ? members.every((hold) => hold.variant === variant) : armed === variant,
    unavailable: editing ? !variantChangeFits(wall.faces, wall.holds, members, variant) : false,
  }))

  return {
    types,
    models,
    mixedTypes: editing && sharedType === null,
    /* Who the refusal is about: the selected holds, or the one about to be placed */
    holdCount: Math.max(members.length, 1),
    /* Random is a verb while holds are selected, so it never lights up there:
       each hold has one model and the row says which. It is spent when any
       member has no other model that would fit */
    random: {
      active: !editing && armed === null,
      unavailable: editing ? !rollFits(wall.faces, wall.holds, members) : false,
    },
    pickType: (type: HoldType) => {
      setSelectedHoldType(type)
      if (editing) setHoldsType(selectedHoldIds, type)
    },
    pickModel: (variant: string) => {
      setSelectedVariant(variant)
      if (editing) setHoldsVariant(selectedHoldIds, variant)
    },
    pickRandom: () => {
      if (editing) rollHoldsVariant(selectedHoldIds)
      else setSelectedVariant(null)
    },
  }
}
