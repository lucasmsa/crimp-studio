import { useTranslation } from 'react-i18next'
import { useWallLibraryStore } from '@/stores/wallLibrary'

/** How many shapes the loaded wall could not keep as saved, until the user dismisses it (ADR-021) */
export function useShapeRebuildNotice() {
  const { t } = useTranslation()
  const count = useWallLibraryStore((state) => state.rebuiltShapes)

  return {
    visible: count > 0,
    message: t('editor.shape.rebuilt', { count }),
    dismissLabel: t('editor.shape.dismissRebuilt'),
    dismiss: () => useWallLibraryStore.getState().noteRebuiltShapes(0),
  }
}
