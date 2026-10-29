import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { countChip } from '../../config/editorControlStyles'
import { useWallReadout } from './hooks/useWallReadout'
import { useWallSaveState } from './hooks/useWallSaveState'
import { useShapeRebuildNotice } from './hooks/useShapeRebuildNotice'

/* Phones wrap the strip into two short rows of smaller chips rather than
   scrolling it sideways, where the last chips read as cut off */
const chip = cn(countChip, 'px-1.5 text-[10px] md:px-2.5 md:text-xs')

/** What is on the wall and what the wall measures, along the bottom of the canvas */
export function StatusStrip() {
  const { t } = useTranslation()
  const { readout, holdCount, panelCount } = useWallReadout()
  const { name, saved } = useWallSaveState()
  const rebuilt = useShapeRebuildNotice()

  return (
    <div
      className="absolute bottom-3 left-3 right-3 z-10 flex flex-wrap items-center gap-1.5 whitespace-nowrap md:bottom-4 md:left-4 md:right-4 md:gap-2"
      data-testid="status-strip"
    >
      <span className={chip} data-testid="wall-save-state" data-saved={saved}>
        <span className="inline-block max-w-[7rem] truncate md:max-w-[10rem] align-bottom normal-case">{name}</span>
        <span className="ml-2 text-muted-foreground">{t(saved ? 'editor.saveState.saved' : 'editor.saveState.unsaved')}</span>
      </span>
      <span className={chip} data-testid="hold-count">
        {t('editor.holdCount', { count: holdCount })}
      </span>
      <span className={chip} data-testid="face-count">
        {t('editor.faceCount', { count: panelCount })}
      </span>
      <span className={chip} data-testid="readout-height">
        {t('editor.readout.height', { value: readout.height })}
      </span>
      <span className={chip} data-testid="readout-depth">
        {t('editor.readout.depth', { value: readout.depth })}
      </span>
      <span className={chip} data-testid="readout-plywood">
        {t('editor.readout.plywood', { value: readout.plywood })}
      </span>
      <span role="status" className="contents">
        {rebuilt.visible && (
          <button
            type="button"
            className={cn(chip, 'cursor-pointer normal-case')}
            onClick={rebuilt.dismiss}
            aria-label={`${rebuilt.message}. ${rebuilt.dismissLabel}`}
            data-testid="shapes-rebuilt"
          >
            {rebuilt.message}
            <span aria-hidden="true" className="ml-2">x</span>
          </button>
        )}
      </span>
    </div>
  )
}
