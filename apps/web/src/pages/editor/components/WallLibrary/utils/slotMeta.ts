import type { WallSummary } from '@/lib/walls'
import { savedAgo } from './savedAgo'

type Translate = (key: string, options?: Record<string, unknown>) => string

/** The line under a saved wall's name: when it was saved, then what is on it */
export function slotMeta(summary: WallSummary, t: Translate): string {
  return [
    savedAgo(summary.savedAt, t),
    t('editor.faceCount', { count: summary.faceCount }),
    t('editor.holdCount', { count: summary.holdCount }),
  ].join(', ')
}
