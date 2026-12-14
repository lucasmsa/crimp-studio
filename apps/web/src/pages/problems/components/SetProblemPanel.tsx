import { useTranslation } from 'react-i18next'
import { Minus, Plus } from 'lucide-react'
import type { DisabledStyleCode, Style } from '@crimp-studio/route-gen'
import { Button } from '@/components/ui/button'
import { STYLES } from '../config/problemsConfig'

interface SetProblemPanelProps {
  targetLabel: string
  canEasier: boolean
  canHarder: boolean
  isBusy: boolean
  isSetting: boolean
  style: Style
  disabledStyles: Partial<Record<Style, DisabledStyleCode>>
  onStyle: (style: Style) => void
  onStep: (delta: number) => void
  onSet: () => void
}

export function SetProblemPanel({ targetLabel, canEasier, canHarder, isBusy, isSetting, style, disabledStyles, onStyle, onStep, onSet }: SetProblemPanelProps) {
  const { t } = useTranslation()

  return (
    <section className="flex flex-col gap-3 border-2 border-foreground bg-card p-4 shadow-[4px_4px_0_0_var(--color-foreground)]" aria-labelledby="set-problem-label" data-testid="set-problem">
      <h2 id="set-problem-label" className="text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground">{t('problems.set.label')}</h2>
      <div className="flex flex-wrap items-stretch gap-3">
        <div className="flex items-stretch border-2 border-foreground" role="group" aria-label={t('problems.set.grade')}>
          <button type="button" className="grid w-10 cursor-pointer place-items-center hover:bg-accent/20 disabled:cursor-not-allowed disabled:opacity-40" onClick={() => onStep(-1)} disabled={!canEasier} aria-label={t('problems.set.easier')} data-testid="grade-easier">
            <Minus size={18} aria-hidden />
          </button>
          <output className="grid min-w-20 place-items-center border-x-2 border-foreground px-3 font-poster text-3xl" aria-live="polite" data-testid="grade-target">
            {targetLabel}
          </output>
          <button type="button" className="grid w-10 cursor-pointer place-items-center hover:bg-accent/20 disabled:cursor-not-allowed disabled:opacity-40" onClick={() => onStep(1)} disabled={!canHarder} aria-label={t('problems.set.harder')} data-testid="grade-harder">
            <Plus size={18} aria-hidden />
          </button>
        </div>
        <Button size="lg" className="h-auto min-h-10 min-w-40 flex-1" onClick={onSet} disabled={isBusy} data-testid="set-problem-button">
          {isSetting ? t('problems.set.setting') : t('problems.set.action')}
        </Button>
      </div>
      <div className="grid grid-cols-3 gap-0.5 border-2 border-foreground bg-foreground" role="radiogroup" aria-label={t('problems.style.label')} data-testid="style-picker">
        {STYLES.map((option) => (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={style === option}
            disabled={option in disabledStyles}
            className="cursor-pointer bg-card px-2 py-1.5 text-xs font-bold uppercase tracking-wide hover:bg-muted disabled:cursor-not-allowed disabled:text-muted-foreground disabled:line-through aria-checked:bg-foreground aria-checked:text-background"
            onClick={() => onStyle(option)}
            data-testid={`style-${option}`}
          >
            {t(`problems.style.${option}`)}
          </button>
        ))}
      </div>
      {STYLES.filter((option) => disabledStyles[option]).map((option) => (
        <p key={option} className="text-sm text-muted-foreground" data-testid={`style-reason-${option}`}>{t(`problems.refused.codes.${disabledStyles[option]}`)}</p>
      ))}
    </section>
  )
}
