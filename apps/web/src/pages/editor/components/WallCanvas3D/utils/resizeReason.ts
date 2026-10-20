import type { TFunction } from 'i18next'
import type { ResizeOutcome } from '@/stores/wallStore'
import { KEYBOARD_SHORTCUTS } from '../constants/editor3d'

/** Steps a key resizes the selection by: one up, one down, or none for any other key */
export function resizeStepsFor(key: string): number {
  if (KEYBOARD_SHORTCUTS.GROW_HOLD.includes(key)) return 1
  if (KEYBOARD_SHORTCUTS.SHRINK_HOLD.includes(key)) return -1
  return 0
}

/**
 * What the hint line says after a resize key (ADR-019): why nothing changed,
 * or how many holds came off a volume that changed. Null when a resize simply
 * happened.
 */
export function resizeOutcomeReason(outcome: ResizeOutcome, t: TFunction): string | null {
  switch (outcome.kind) {
    case 'noRoom':
      return t('editor.resize.noRoom', { count: outcome.count })
    case 'atLimit':
      return t(outcome.grow ? 'editor.resize.largest' : 'editor.resize.smallest')
    case 'resized':
      return outcome.dropped > 0 ? t('editor.resize.dropped', { count: outcome.dropped }) : null
    case 'none':
      return null
  }
}

/** What the hint line says while a handle is out on a volume whose holds would come off */
export function wouldDropReason(count: number, t: TFunction): string | null {
  return count > 0 ? t('editor.resize.wouldDrop', { count }) : null
}
