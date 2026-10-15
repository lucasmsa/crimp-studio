import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { ColorSwatches } from '../ColorSwatches'
import { cardChip, controlState, sectionLabel, swatchAction, textureDot } from '../../config/editorControlStyles'
import { useLookOptions } from './hooks/useLookOptions'

/**
 * Colour, finish and chalk for the selected holds (ADR-015). Each finish leads
 * with a crop of what it looks like on a hold, so the surface shows before the
 * word does. Style options that come later join this block.
 */
export function LookOptions() {
  const { t } = useTranslation()
  const look = useLookOptions()

  return (
    <div className="space-y-2" data-testid="hold-look">
      <h3 className={sectionLabel}>{t('editor.look.label')}</h3>
      <ColorSwatches
        swatches={look.swatches}
        value={look.color}
        labelPrefix={look.swatchLabelPrefix}
        testIdPrefix="hold-look-swatches"
        onPick={look.pickColor}
      />

      {/* Columns sized to their words: "Dupla textura" needs more room than "Liso" */}
      <div className="flex gap-1.5" role="group" aria-label={t('editor.look.finish')}>
        {look.finishes.map((option) => (
          <button
            key={option.finish}
            type="button"
            onClick={option.pick}
            aria-pressed={option.active}
            className={cn(cardChip, 'flex-auto', controlState({ selected: option.active }))}
            data-testid={`hold-look-finish-${option.finish}`}
          >
            <img src={option.thumb} alt="" width={16} height={16} loading="lazy" className={textureDot} />
            {t(`editor.look.finishes.${option.finish}`)}
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={look.chalk.toggle}
        aria-pressed={look.chalk.active}
        className={cn(cardChip, 'w-full', controlState({ selected: look.chalk.active }))}
        data-testid="hold-look-chalk"
      >
        <img src={look.chalk.thumb} alt="" width={16} height={16} loading="lazy" className={textureDot} />
        {t('editor.look.chalk')}
      </button>

      <div className="flex flex-col items-start gap-1.5 pt-1">
        <button type="button" className={swatchAction} onClick={look.everyHold.chalk} data-testid="hold-look-chalk-every">
          {t('editor.look.chalkEveryHold')}
        </button>
        <button type="button" className={swatchAction} onClick={look.everyHold.dualtex} data-testid="hold-look-dualtex-every">
          {t('editor.look.dualtexEveryHold')}
        </button>
      </div>
    </div>
  )
}
