import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import type { ProblemCardState } from '../config/problemCardConfig'
import type { ShownProblem } from '../hooks/useShownProblem'

interface ProblemCardProps {
  state: ProblemCardState
  shown: ShownProblem | null
  targetLabel: string
  nearest: { grade: number; label: string }[]
  keepRefused: boolean
  onKeep: () => void
  onTryAnother: () => void
  onHow: () => void
  onSetAt: (grade: number) => void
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

function SettingBody() {
  const { t } = useTranslation()
  return <p className="font-poster text-2xl uppercase">{t('problems.set.setting')}</p>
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

function RefusedBody({ targetLabel, nearest, onSetAt }: ProblemCardProps) {
  const { t } = useTranslation()
  return (
    <>
      <p className="text-lg font-semibold">{t('problems.refused.title', { grade: targetLabel })}</p>
      {nearest.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted-foreground">{t('problems.refused.nearest')}</span>
          {nearest.map(({ grade, label }) => (
            <Button key={grade} size="sm" variant="outline" onClick={() => onSetAt(grade)} data-testid={`nearest-${grade}`}>{label}</Button>
          ))}
        </div>
      ) : (
        <p className="text-muted-foreground">{t('problems.refused.none')}</p>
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
