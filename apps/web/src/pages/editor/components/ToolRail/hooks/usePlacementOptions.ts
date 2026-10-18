import { useTranslation } from 'react-i18next'
import { useWallStore } from '@/stores/wallStore'
import type { HoldType } from '@/stores/wallStore'
import { HOLD_TYPES } from '../../../config/holdTypes'
import { typeChangeFits } from '../utils/holdChangeFits'
import { sharedHoldType } from '@/stores/utils/sharedHoldType'
import { isPlacedSelection } from '../../../utils/placedSelection'
import { useUnavailableReason } from '../../../hooks/useUnavailableReason'

export interface RailOption {
  active: boolean
  /** The wall cannot take this one where the selected holds sit */
  unavailable: boolean
}

export interface TypeOption extends RailOption {
  type: HoldType
  /** Why it is unavailable, for the tooltip and for a press */
  reason?: string
  /** Picks the type, or says why it cannot */
  press: () => void
}

/**
 * The hold tool's one setting: which type the next tap bolts on. Model and
 * look live on the hold card (ADR-015, amended), so the rail stays the same
 * height whatever is armed.
 *
 * With holds picked by hand a type click retypes them and arms the next
 * placement from the same click (ADR-008). The hold the last tap placed is
 * selected only so its card shows, so a type click there arms the next tap and
 * lets go of it instead of turning it into something else.
 */
export function usePlacementOptions() {
  const { t } = useTranslation()
  const { explain } = useUnavailableReason('rail')
  const wall = useWallStore((state) => state.wall)
  const selectedHoldIds = useWallStore((state) => state.selectedHoldIds)
  const placedHoldId = useWallStore((state) => state.placedHoldId)
  const selectedHoldType = useWallStore((state) => state.selectedHoldType)
  const setSelectedHoldType = useWallStore((state) => state.setSelectedHoldType)
  const setHoldsType = useWallStore((state) => state.setHoldsType)
  const selectHold = useWallStore((state) => state.selectHold)

  const placed = isPlacedSelection(selectedHoldIds, placedHoldId)
  const members = placed ? [] : wall.holds.filter((hold) => selectedHoldIds.includes(hold.id))
  const editing = members.length > 0
  const sharedType = sharedHoldType(members)

  const pickType = (type: HoldType) => {
    setSelectedHoldType(type)
    if (editing) setHoldsType(selectedHoldIds, type)
    else if (placed) selectHold(null)
  }
  /* Who the refusal is about: the selected holds, or the one about to be placed */
  const wontFit = t('editor.hold.wontFit', { count: Math.max(members.length, 1) })

  const types: TypeOption[] = HOLD_TYPES.map((type) => {
    const unavailable = editing ? !typeChangeFits(wall.faces, wall.holds, members, type) : false
    return {
      type,
      active: editing ? sharedType === type : type === selectedHoldType,
      unavailable,
      reason: unavailable ? wontFit : undefined,
      press: unavailable ? () => explain(wontFit) : () => pickType(type),
    }
  })

  return { types }
}
