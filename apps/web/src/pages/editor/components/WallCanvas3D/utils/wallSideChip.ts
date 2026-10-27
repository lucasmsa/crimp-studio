import type { TFunction } from 'i18next'
import type { HeldWallResize } from '@/stores/wallStore'
import { sideHandle, type WallResizeRefusal } from './wallResize'

const REFUSAL_KEYS: Record<WallResizeRefusal, string> = {
  limit: 'editor.wallSide.refusal.limit',
  shaped: 'editor.wallSide.refusal.shaped',
  'too-small': 'editor.face.refusal.too-small',
}

const metres = (cm: number) => (cm / 100).toFixed(2)

/**
 * What the chip beside a dragged side says (ADR-020): the size it would land
 * at, in the status strip's words; how many holds it takes off; and, where it
 * is refused, why.
 */
export function wallSideChipText(held: HeldWallResize, t: TFunction) {
  return {
    value: sizeText(held, t),
    takes: held.droppedHoldIds.length ? t('editor.face.takes.onlyHolds', { count: held.droppedHoldIds.length }) : null,
    refusal: held.refusal ? t(REFUSAL_KEYS[held.refusal]) : null,
  }
}

/** The wall's width for a side, its height for the top, or a bent top panel's own length */
function sizeText(held: HeldWallResize, t: TFunction): string {
  if (held.side !== 'top') return t('editor.wallSide.wide', { value: metres(held.width) })
  const handle = sideHandle(held.tree, held.side)
  if (handle?.measure === 'long') return t('editor.wallSide.long', { value: metres(handle.lengthCm) })
  return t('editor.readout.height', { value: metres(held.height) })
}

export function wallSideRefusalText(refusal: WallResizeRefusal, t: TFunction): string {
  return t(REFUSAL_KEYS[refusal])
}
