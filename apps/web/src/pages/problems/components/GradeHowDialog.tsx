import { useTranslation } from 'react-i18next'
import type { GradeFactor, GradeWeights } from '@crimp-studio/route-gen'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { WEIGHT_RANGE } from '../config/problemsConfig'
import type { ShownProblem } from '../hooks/useShownProblem'
import { FACTOR_ORDER, factorShares } from '../utils/factorShares'

interface GradeHowDialogProps {
  open: boolean
  shown: ShownProblem | null
  weights: GradeWeights
  weightsChanged: boolean
  onClose: () => void
  onWeight: (factor: GradeFactor, value: number) => void
  onReset: () => void
}

/** The model behind the grade, one tap away from the card: what makes this problem hard, and the weights */
export function GradeHowDialog({ open, shown, weights, weightsChanged, onClose, onWeight, onReset }: GradeHowDialogProps) {
  const { t } = useTranslation()

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent data-testid="grade-how">
        <div className="flex items-center justify-between gap-3 pr-8">
          <DialogTitle className="font-poster text-2xl uppercase">{t('problems.how.title')}</DialogTitle>
          <span className="bg-foreground px-2 font-poster text-sm uppercase tracking-wider text-background">{t('problems.how.model')}</span>
        </div>
        <DialogDescription className="text-base text-foreground">{t('problems.how.intro')}</DialogDescription>

        {shown && (
          <section className="flex flex-col gap-2" aria-labelledby="how-split">
            <h3 id="how-split" className="flex items-baseline justify-between text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground">
              <span>{t('problems.how.split', { name: shown.name })}</span>
              <span className="font-poster text-xl normal-case tracking-normal text-foreground">{shown.gradeLabel}</span>
            </h3>
            {factorShares(shown.breakdown).map(({ factor, share }) => (
              <div key={factor} className="grid grid-cols-[5rem_1fr] items-center gap-3">
                <span>{t(`problems.how.factors.${factor}`)}</span>
                <span className="h-3 bg-foreground/15" role="meter" aria-label={t(`problems.how.factors.${factor}`)} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)}>
                  <span className="block h-full border-r-2 border-foreground bg-primary" style={{ width: `${share * 100}%` }} />
                </span>
              </div>
            ))}
          </section>
        )}

        <section className="flex flex-col gap-2" aria-labelledby="how-weights">
          <h3 id="how-weights" className="text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground">{t('problems.how.weights')}</h3>
          <p className="text-sm text-muted-foreground">{t('problems.how.weightsHint')}</p>
          {FACTOR_ORDER.map((factor) => (
            <label key={factor} className="grid grid-cols-[5rem_1fr_2rem] items-center gap-3">
              <span>{t(`problems.how.factors.${factor}`)}</span>
              <input
                type="range"
                id={`weight-${factor}`}
                className="cursor-ew-resize accent-primary"
                min={WEIGHT_RANGE.min}
                max={WEIGHT_RANGE.max}
                step={WEIGHT_RANGE.step}
                value={weights[factor]}
                onChange={(event) => onWeight(factor, Number(event.target.value))}
                data-testid={`weight-${factor}`}
              />
              <span className="text-right font-mono tabular-nums">{weights[factor]}</span>
            </label>
          ))}
          <Button variant="outline" size="sm" className="w-fit" onClick={onReset} disabled={!weightsChanged} data-testid="reset-weights">
            {t('problems.how.reset')}
          </Button>
        </section>
      </DialogContent>
    </Dialog>
  )
}
