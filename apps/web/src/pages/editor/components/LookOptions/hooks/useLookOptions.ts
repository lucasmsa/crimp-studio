import { useTranslation } from 'react-i18next'
import { useWallStore } from '@/stores/wallStore'
import { withChalk, withColor, withFinish } from '@/stores/utils/holdLook'
import { HOLD_SWATCHES, WOOD_SWATCHES } from '../../../config/holdSwatches'
import { armedAsShared, lookSummaryKeys, sharedLook } from '../utils/sharedLook'
import { useLookExpanded } from './useLookExpanded'
import { FINISH_LAYOUT } from '../config/finishLayout'

/**
 * Colour, finish and chalk, for the selected holds or the next one placed.
 *
 * The same rule as the rest of the rail (ADR-008): with holds selected a pick
 * changes all of them and arms the next placement from the same click; with
 * nothing selected it only arms. Selecting a hold does not arm its look, so
 * clicking a red hold does not quietly make every hold you place next red.
 */
export function useLookOptions() {
  const { t } = useTranslation()
  const holds = useWallStore((state) => state.wall.holds)
  const selectedHoldIds = useWallStore((state) => state.selectedHoldIds)
  const selectedHoldType = useWallStore((state) => state.selectedHoldType)
  const armedLook = useWallStore((state) => state.armedLook)
  const setArmedLook = useWallStore((state) => state.setArmedLook)
  const setHoldsColor = useWallStore((state) => state.setHoldsColor)
  const setHoldsFinish = useWallStore((state) => state.setHoldsFinish)
  const setHoldsChalk = useWallStore((state) => state.setHoldsChalk)
  const { open, toggle } = useLookExpanded()

  const members = holds.filter((hold) => selectedHoldIds.includes(hold.id))
  const ids = members.map((hold) => hold.id)
  const editing = members.length > 0
  const look = editing ? sharedLook(members) : armedAsShared(armedLook, selectedHoldType)
  const wood = look.finish === 'wood'
  const allIds = holds.map((hold) => hold.id)

  return {
    open,
    toggle,
    summary: lookSummaryKeys(look).map((key) => t(key)).join(', '),
    /* Mixed colours show no dot rather than the first hold's */
    dotColor: look.color,
    swatches: wood ? WOOD_SWATCHES : HOLD_SWATCHES,
    swatchLabelPrefix: wood ? 'editor.woodSwatches' : 'editor.swatches',
    color: look.color ?? undefined,
    pickColor: (color: string) => {
      setArmedLook(withColor(armedLook, color))
      if (editing) setHoldsColor(ids, color)
    },
    finishes: FINISH_LAYOUT.map(({ finish, wide }) => ({
      finish,
      wide,
      active: look.finish === finish,
      pick: () => {
        setArmedLook(withFinish(armedLook, finish))
        if (editing) setHoldsFinish(ids, finish)
      },
    })),
    chalk: {
      active: look.chalk,
      toggle: () => {
        setArmedLook(withChalk(armedLook, !look.chalk))
        if (editing) setHoldsChalk(ids, !look.chalk)
      },
    },
    /* Whole-wall links, one undo step each, like painting every panel */
    everyHold: allIds.length > 0 ? {
      chalk: () => setHoldsChalk(allIds, true),
      dualtex: () => setHoldsFinish(allIds, 'dualtex'),
    } : null,
  }
}
