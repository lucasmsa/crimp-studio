import { useWallStore } from '@/stores/wallStore'
import { withChalk, withColor, withFinish } from '@/stores/utils/holdLook'
import { HOLD_SWATCHES, WOOD_SWATCHES } from '../../../config/holdSwatches'
import { CHALK_THUMB_URL, finishThumbUrl } from '../../../utils/holdThumbs'
import { sharedLook } from '../utils/sharedLook'
import { FINISH_ORDER } from '../config/finishOrder'

/**
 * Colour, finish and chalk for the selected holds, on the hold card.
 *
 * The same rule as the model (ADR-008): a pick changes every selected hold and
 * arms the next placement from the same click, so dressing the hold you just
 * placed dresses the next one too. Selecting a hold does not arm its look, so
 * clicking a red hold does not quietly make every hold you place next red.
 */
export function useLookOptions() {
  const holds = useWallStore((state) => state.wall.holds)
  const selectedHoldIds = useWallStore((state) => state.selectedHoldIds)
  const armedLook = useWallStore((state) => state.armedLook)
  const setArmedLook = useWallStore((state) => state.setArmedLook)
  const setHoldsColor = useWallStore((state) => state.setHoldsColor)
  const setHoldsFinish = useWallStore((state) => state.setHoldsFinish)
  const setHoldsChalk = useWallStore((state) => state.setHoldsChalk)

  const members = holds.filter((hold) => selectedHoldIds.includes(hold.id))
  const ids = members.map((hold) => hold.id)
  const look = sharedLook(members)
  const wood = look.finish === 'wood'
  const allIds = holds.map((hold) => hold.id)

  return {
    swatches: wood ? WOOD_SWATCHES : HOLD_SWATCHES,
    swatchLabelPrefix: wood ? 'editor.woodSwatches' : 'editor.swatches',
    color: look.color ?? undefined,
    pickColor: (color: string) => {
      setArmedLook(withColor(armedLook, color))
      setHoldsColor(ids, color)
    },
    finishes: FINISH_ORDER.map((finish) => ({
      finish,
      thumb: finishThumbUrl(finish),
      active: look.finish === finish,
      pick: () => {
        setArmedLook(withFinish(armedLook, finish))
        setHoldsFinish(ids, finish)
      },
    })),
    chalk: {
      thumb: CHALK_THUMB_URL,
      active: look.chalk,
      toggle: () => {
        setArmedLook(withChalk(armedLook, !look.chalk))
        setHoldsChalk(ids, !look.chalk)
      },
    },
    /* Whole-wall links, one undo step each, like painting every panel */
    everyHold: {
      chalk: () => setHoldsChalk(allIds, true),
      dualtex: () => setHoldsFinish(allIds, 'dualtex'),
    },
  }
}
