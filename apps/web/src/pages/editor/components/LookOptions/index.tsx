import { useTranslation } from 'react-i18next'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'
import { ColorSwatches } from '../ColorSwatches'
import { controlState, holdTypeButtonBase, sectionLabel, swatchAction } from '../../config/editorControlStyles'
import { useLookOptions } from './hooks/useLookOptions'

interface LookOptionsProps {
  /** Rail and popover both carry LOOK, so their test ids need telling apart */
  testIdPrefix: string
}

/**
 * Colour, finish and chalk behind one row (ADR-015). Collapsed it is a single
 * line saying what the holds look like; style options that come later join it
 * here rather than adding rows to the rail.
 */
export function LookOptions({ testIdPrefix }: LookOptionsProps) {
  const { t } = useTranslation()
  const look = useLookOptions()

  return (
    <div className="space-y-2" data-testid={testIdPrefix}>
      <button
        type="button"
        onClick={look.toggle}
        aria-expanded={look.open}
        title={look.summary}
        className="flex w-full cursor-pointer items-center gap-2 text-left"
        data-testid={`${testIdPrefix}-toggle`}
      >
        <span className={sectionLabel}>{t('editor.look.label')}</span>
        {look.dotColor && (
          <span
            aria-hidden
            className="h-2.5 w-2.5 shrink-0 rounded-full border border-foreground/60"
            style={{ backgroundColor: look.dotColor }}
          />
        )}
        <span className="min-w-0 flex-1 truncate font-body text-xs text-foreground" data-testid={`${testIdPrefix}-summary`}>
          {look.summary}
        </span>
        <ChevronDown aria-hidden size={14} className={cn('shrink-0 transition-transform', look.open && 'rotate-180')} />
      </button>

      {look.open && (
        <div className="space-y-3" data-testid={`${testIdPrefix}-options`}>
          <ColorSwatches
            swatches={look.swatches}
            value={look.color}
            labelPrefix={look.swatchLabelPrefix}
            testIdPrefix={`${testIdPrefix}-swatches`}
            onPick={look.pickColor}
          />

          <div className="space-y-1.5">
            <h3 className={sectionLabel}>{t('editor.look.finish')}</h3>
            <div className="grid grid-cols-2 gap-2">
              {look.finishes.map((option) => (
                <button
                  key={option.finish}
                  type="button"
                  onClick={option.pick}
                  aria-pressed={option.active}
                  className={cn(holdTypeButtonBase, option.wide && 'col-span-2', controlState({ selected: option.active }))}
                  data-testid={`${testIdPrefix}-finish-${option.finish}`}
                >
                  {t(`editor.look.finishes.${option.finish}`)}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={look.chalk.toggle}
              aria-pressed={look.chalk.active}
              className={cn(holdTypeButtonBase, 'w-full', controlState({ selected: look.chalk.active }))}
              data-testid={`${testIdPrefix}-chalk`}
            >
              {t('editor.look.chalk')}
            </button>
          </div>

          {look.everyHold && (
            <div className="flex flex-col gap-1.5">
              <button type="button" className={swatchAction} onClick={look.everyHold.chalk} data-testid={`${testIdPrefix}-chalk-every`}>
                {t('editor.look.chalkEveryHold')}
              </button>
              <button type="button" className={swatchAction} onClick={look.everyHold.dualtex} data-testid={`${testIdPrefix}-dualtex-every`}>
                {t('editor.look.dualtexEveryHold')}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
