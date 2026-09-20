import type { Hold } from '@/stores/wallStore'
import { useWallStore } from '@/stores/wallStore'
import { useTranslation } from 'react-i18next'
import { holdSelectionAppearance } from '../utils/holdSelection'

/** What the hold popover needs about the selected hold */
export function useHoldControls(holds: Hold[]) {
  const { t } = useTranslation()
  const editorMode = useWallStore((state) => state.editorMode)
  const setHoldsColor = useWallStore((state) => state.setHoldsColor)
  const removeHolds = useWallStore((state) => state.removeHolds)
  const markHoldDeleting = useWallStore((state) => state.markHoldDeleting)
  const rotateHold = useWallStore((state) => state.rotateHold)
  const { color, mixed, single } = holdSelectionAppearance(holds)
  const groupControls = editorMode === 'select' || holds.length > 1
  const ids = holds.map((hold) => hold.id)

  return {
    color,
    mixed,
    label: groupControls ? t('editor.selection.holds', { count: holds.length }) : t('editor.hold.label'),
    groupControls,
    showRotate: Boolean(single) && !groupControls,
    setColor: (color: string) => setHoldsColor(ids, color),
    rotate: () => { if (single) rotateHold(single.id) },
    remove: () => {
      if (single && !groupControls) markHoldDeleting(single.id)
      else removeHolds(ids)
    },
  }
}
