import type { Hold } from '@/stores/wallStore'
import { useWallStore } from '@/stores/wallStore'
import { useTranslation } from 'react-i18next'
import { holdSelectionAppearance } from '../utils/holdSelection'
import { rotationFits } from '../../ToolRail/utils/holdChangeFits'
import { useUnavailableReason } from '../../../hooks/useUnavailableReason'

/** What the hold popover needs about the selected hold */
export function useHoldControls(holds: Hold[]) {
  const { t } = useTranslation()
  const editorMode = useWallStore((state) => state.editorMode)
  const removeHolds = useWallStore((state) => state.removeHolds)
  const markHoldDeleting = useWallStore((state) => state.markHoldDeleting)
  const rotateHolds = useWallStore((state) => state.rotateHolds)
  const selectHoldsLike = useWallStore((state) => state.selectHoldsLike)
  const faces = useWallStore((state) => state.wall.faces)
  const wallHolds = useWallStore((state) => state.wall.holds)
  const { mixed, single } = holdSelectionAppearance(holds)
  const groupControls = editorMode === 'select' || holds.length > 1
  const ids = holds.map((hold) => hold.id)
  const { explain } = useUnavailableReason('hold')
  /* Each hold turns on its own bolt, so a group turns in place; all or none */
  const rotateBlocked = !rotationFits(faces, wallHolds, holds)
  const wontFit = t('editor.hold.wontFit', { count: holds.length })

  return {
    label: groupControls ? t('editor.selection.holds', { count: holds.length }) : t('editor.hold.label'),
    groupControls,
    rotateBlocked,
    rotateReason: rotateBlocked ? wontFit : undefined,
    /* A problem is the holds that share a colour, so this picks up the rest of it */
    selectSameColor: mixed ? null : () => selectHoldsLike(ids[0]),
    rotate: rotateBlocked ? () => explain(wontFit) : () => rotateHolds(ids),
    remove: () => {
      if (single && !groupControls) markHoldDeleting(single.id)
      else removeHolds(ids)
    },
  }
}
