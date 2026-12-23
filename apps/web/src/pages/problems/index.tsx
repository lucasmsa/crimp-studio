import { Suspense, lazy } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { AppHeader } from '@/components/AppHeader'
import { Button } from '@/components/ui/button'
import { problemCardState } from './config/problemCardConfig'
import { useProblems } from './hooks/useProblems'
import { useProblemsDialogs } from './hooks/useProblemsDialogs'
import { SetProblemPanel } from './components/SetProblemPanel'
import { ProblemCard } from './components/ProblemCard'
import { YourProblemsDialog } from './components/YourProblemsDialog'
import { GradeHowDialog } from './components/GradeHowDialog'

const ProblemWall3D = lazy(() => import('./components/ProblemWall3D'))

/**
 * Set problems on the wall you have, one at a time: pick a grade, see it lit and
 * taped on the wall with its crux marked, keep it or try another (ADR-026).
 */
export function ProblemsPage() {
  const { t } = useTranslation()
  const problems = useProblems()
  const dialogs = useProblemsDialogs(problems.showKept)

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground md:h-dvh">
      <AppHeader />
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b-2 border-foreground px-3 py-2 md:px-6">
        <h1 className="font-poster text-lg uppercase tracking-wide md:text-2xl">{t('problems.title')}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={dialogs.openMine} data-testid="open-mine">
            {t('problems.mine.open')}
            <span className="font-mono tabular-nums">{problems.kept.length}</span>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link to="/editor">{t('problems.editWall')}</Link>
          </Button>
        </div>
      </div>

      <main className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] gap-4 p-3 md:grid-cols-[minmax(0,1fr)_26rem] md:p-4" aria-label={t('problems.title')}>
        {/* Absolute inside on a desktop: the canvas needs a height a percentage can resolve against. On a phone it has its own, with the moves below. */}
        <div className="relative min-h-[60svh] md:min-h-0">
          <div className="md:absolute md:inset-0">
            <Suspense fallback={null}>
              <ProblemWall3D shown={problems.shown} />
            </Suspense>
          </div>
        </div>
        <aside className="flex flex-col gap-4 md:overflow-y-auto md:pb-2 md:pr-2">
          <SetProblemPanel
            targetLabel={problems.targetLabel}
            canEasier={problems.canEasier}
            canHarder={problems.canHarder}
            isBusy={problems.busy}
            isSetting={problems.status === 'setting'}
            style={problems.style}
            disabledStyles={problems.disabledStyles}
            onStyle={problems.setStyle}
            onStep={problems.stepTarget}
            onSet={problems.setProblem}
          />
          <ProblemCard
            state={problemCardState(problems.status, problems.shown)}
            shown={problems.shown}
            targetLabel={problems.targetLabel}
            failure={problems.failure}
            progress={problems.progress}
            keepRefused={problems.keepRefused}
            onKeep={problems.keep}
            onTryAnother={problems.tryAnother}
            onHow={dialogs.openHow}
            onCancel={problems.cancel}
            onRandom={problems.setRandom}
          />
        </aside>
      </main>

      <YourProblemsDialog
        open={dialogs.mineOpen}
        problems={problems.kept}
        onClose={dialogs.close}
        onShow={dialogs.showKeptAndClose}
        onRemove={problems.removeKept}
      />
      <GradeHowDialog
        open={dialogs.howOpen}
        onClose={dialogs.close}
      />
    </div>
  )
}
