import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import type { ProblemCardState } from '../config/problemCardConfig'
import type { RunFailure } from '../hooks/useProblemRun'
import type { ShownProblem } from '../hooks/useShownProblem'

interface ProblemCardProps {
  state: ProblemCardState
  shown: ShownProblem | null
  targetLabel: string
  failure: RunFailure | null
  progress: number
  keepRefused: boolean
  onKeep: () => void
  onTryAnother: () => void
  onHow: () => void
  onCancel: () => void
  onRandom: () => void
}

const CARD = 'flex flex-col gap-4 border-2 border-foreground bg-card p-4 shadow-[4px_4px_0_0_var(--color-foreground)]'

export function ProblemCard(props: ProblemCardProps) {
  const Body = BODIES[props.state]
  return (
    <section className={CARD} aria-live="polite" data-testid="problem-card" data-state={props.state}>
      <Body {...props} />
    </section>
  )
}

function EmptyBody() {
  const { t } = useTranslation()
  return <p className="text-base text-muted-foreground">{t('problems.card.empty')}</p>
}

function SettingBody({ progress, onCancel }: ProblemCardProps) {
  const { t } = useTranslation()
  const percent = Math.round(progress * 100)
  return (
    <>
      <p className="font-poster text-2xl uppercase">{t('problems.set.setting')}</p>
      <span className="h-3 border-2 border-foreground" role="progressbar" aria-label={t('problems.set.setting')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
        <span className="block h-full bg-primary" style={{ width: `${percent}%` }} />
      </span>
      <Button variant="outline" className="w-fit" onClick={onCancel} data-testid="cancel-run">{t('problems.set.cancel')}</Button>
    </>
  )
}

function ShownBody({ shown, keepRefused, onKeep, onTryAnother, onHow }: ProblemCardProps) {
  const { t } = useTranslation()
  if (!shown) return null
  const isKept = shown.id !== null

  return (
    <>
      <header className="flex items-center gap-3">
        <span className="size-5 shrink-0 rounded-full border-2 border-foreground" style={{ backgroundColor: shown.color }} aria-hidden />
        <h2 className="min-w-0 truncate font-heading text-2xl font-semibold" data-testid="problem-name">{shown.name}</h2>
        <span className="ml-auto font-poster text-5xl leading-none" data-testid="problem-grade">{shown.gradeLabel}</span>
      </header>
      {shown.offTargetAsked && (
        <p className="font-semibold" data-testid="problem-off-target">{t('problems.card.offTarget', { asked: shown.offTargetAsked, grade: shown.gradeLabel })}</p>
      )}
      {shown.isShort && <p className="text-sm text-muted-foreground" data-testid="problem-short">{t('problems.card.short')}</p>}
      {shown.cruxText && (
        <p className="text-lg leading-snug" data-testid="problem-crux">
          {shown.cruxText} {t('problems.crux.onWall')}
        </p>
      )}
      {shown.ghosts.length > 0 && (
        <p className="text-sm text-muted-foreground" data-testid="problem-new-holds">{t('problems.card.newHolds', { count: shown.ghosts.length })}</p>
      )}
      <button type="button" className="w-fit cursor-pointer text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground" onClick={onHow} data-testid="open-how">
        {t('problems.card.how')}
      </button>
      <div className="grid grid-cols-2 gap-3">
        <Button size="lg" onClick={onKeep} disabled={isKept} data-testid="keep-problem">
          {isKept ? t('problems.card.kept') : t('problems.card.keep')}
        </Button>
        <Button size="lg" variant="outline" onClick={onTryAnother} data-testid="try-another">
          {t('problems.card.another')}
        </Button>
      </div>
      {keepRefused && <p className="font-semibold text-destructive" role="alert" data-testid="keep-refused">{t('problems.card.keepRefused')}</p>}
    </>
  )
}

function RefusedBody({ targetLabel, failure, onRandom }: ProblemCardProps) {
  const { t } = useTranslation()
  return (
    <>
      <p className="text-lg font-semibold">{t('problems.refused.title', { grade: targetLabel })}</p>
      <p className="text-muted-foreground" data-testid="refused-reason">{t(`problems.refused.codes.${failure}`)}</p>
      {failure === 'no-style' && (
        <Button variant="outline" className="w-fit" onClick={onRandom} data-testid="try-random">{t('problems.refused.tryRandom')}</Button>
      )}
    </>
  )
}

const BODIES: Record<ProblemCardState, (props: ProblemCardProps) => React.ReactNode> = {
  empty: EmptyBody,
  setting: SettingBody,
  shown: ShownBody,
  refused: RefusedBody,
}
