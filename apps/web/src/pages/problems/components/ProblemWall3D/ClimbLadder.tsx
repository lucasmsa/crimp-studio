import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { LADDER_SIDES } from '../../config/climberConfig'
import { useFollowRow } from '../../hooks/useFollowRow'
import { climbRowText } from '../../utils/climbRowText'
import type { ClimbRow } from '../../utils/climbRows'

interface ClimbLadderProps {
  rows: ClimbRow[]
  current: number
  onRow: (row: number) => void
}

/** The beta as a ladder, read from the bottom up like the climb: left hand moves on the left, right hand moves on the right */
export function ClimbLadder({ rows, current, onRow }: ClimbLadderProps) {
  const { t } = useTranslation()
  const list = useFollowRow(current)

  return (
    <nav className="flex max-h-[34svh] shrink-0 flex-col self-start border-2 border-foreground bg-card text-card-foreground max-md:w-full md:max-h-full md:w-48" aria-label={t('problems.moves.title')} data-testid="climb-ladder">
      {/* Reversed on screen only: a screen reader still hears the start first */}
      <ol ref={list} className="flex min-h-0 flex-col-reverse overflow-y-auto">
        {rows.map((row, i) => (
          <li key={i} className="shrink-0 not-first:border-b not-first:border-border">
            <LadderRow row={row} n={i} isCurrent={i === current} onPress={() => onRow(i)} />
          </li>
        ))}
      </ol>
      <div className="grid shrink-0 grid-cols-[1fr_1.75rem_1fr] gap-x-2 border-t-2 border-foreground px-2 py-1.5 text-sm font-bold" aria-hidden>
        <span className="text-right">{t('problems.moves.left')}</span>
        <span className="col-start-3">{t('problems.moves.right')}</span>
      </div>
    </nav>
  )
}

function LadderRow({ row, n, isCurrent, onPress }: { row: ClimbRow; n: number; isCurrent: boolean; onPress: () => void }) {
  const { t } = useTranslation()
  const { word, feet, label } = climbRowText(t, row, n)
  const side = LADDER_SIDES[row.hand ?? 'start']

  return (
    <button
      type="button"
      className={cn(
        'grid min-h-11 w-full cursor-pointer grid-cols-[1fr_1.75rem_1fr] items-center gap-x-2 px-2 py-1.5 text-base leading-tight font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:ring-inset',
        isCurrent ? 'bg-primary text-primary-foreground' : 'hover:bg-accent hover:text-accent-foreground',
      )}
      onClick={onPress}
      aria-label={label}
      aria-current={isCurrent ? 'step' : undefined}
      data-testid={`climb-row-${n}`}
    >
      <span className={cn('row-start-1', side.word)}>{word}</span>
      {row.hand && (
        <span className={cn('col-start-2 row-start-1 grid size-7 place-items-center rounded-full border-2 border-foreground text-sm font-bold text-hand-foreground tabular-nums', side.dot)}>{n}</span>
      )}
      {row.isCrux && (
        <span className={cn('row-start-1 -rotate-2 justify-self-center border border-sand-foreground bg-sand px-1.5 py-0.5 font-poster text-xs text-sand-foreground', side.tape)}>{t('problems.tape.crux')}</span>
      )}
      {feet && <span className="col-span-3 mt-1 text-center text-sm font-normal text-balance">{feet}</span>}
    </button>
  )
}
