import { isWallSpot, type Beta, type HoldType, type Motion, type ProblemHold } from '@crimp-studio/route-gen'
import { hardestHandStep, isHandStep } from './hardestHandStep'

export type Foot = 'LF' | 'RF'
export type FootPlace =
  | { at: 'hold'; hold: HoldType; id: string }
  | { at: 'wall'; id: string }
  | { at: 'start' | 'floor' | 'flag' | 'off' | 'stillOff' }

/** One hand move, with the foot moves that set it up */
export interface ClimbRow {
  /** Null on the first row, where the climber waits on the start holds */
  hand: 'LH' | 'RH' | null
  hold: HoldType
  /** The hand joins the other one on its hold */
  isMatch: boolean
  isTop: boolean
  isJump: boolean
  isCrux: boolean
  /** The feet worth naming; null when they stay where they were */
  feet: Partial<Record<Foot, FootPlace>> | null
  /** When the row plays, in seconds into the climb */
  startsAt: number
  endsAt: number
}

type Feet = Record<Foot, FootPlace>
type Rest = Motion['moves'][number]['to']

export function climbRows({ start, steps }: Beta, motion: Motion, holds: ProblemHold[]): ClimbRow[] {
  const withRole = (role: ProblemHold['role']) => new Set(holds.filter((hold) => hold.role === role).map((hold) => hold.holdId))
  const starts = withRole('start'), tops = withRole('top')
  const crux = hardestHandStep(steps)
  let feet = feetIn(start, motion.moves[0].from, starts)
  const rows: ClimbRow[] = [{ hand: null, hold: start.LH.type, isMatch: false, isTop: false, isJump: false, isCrux: false, feet, startsAt: 0, endsAt: 0 }]

  steps.forEach((step, i) => {
    if (!isHandStep(step)) return
    const { limb, to, dynamic, stance } = step
    const now = feetIn(stance, motion.moves[i].to, starts)
    const { startsAt, seconds } = motion.moves[i]
    rows.push({
      hand: limb,
      hold: to.type,
      isMatch: stance[limb === 'LH' ? 'RH' : 'LH'].id === to.id,
      isTop: tops.has(to.id),
      isJump: dynamic,
      isCrux: i === crux,
      feet: feetToName(feet, now),
      startsAt: rows[rows.length - 1].endsAt,
      endsAt: startsAt + seconds,
    })
    feet = now
  })
  rows[rows.length - 1].endsAt = motion.seconds
  return rows
}

/** Where the feet are drawn: the figure can cut loose on a jump while the solver's stance keeps them on */
function feetIn(stance: Beta['start'], rest: Rest, starts: Set<string>): Feet {
  const placeOf = (foot: Foot, other: Foot): FootPlace => {
    if (!rest.limbs[foot].held) return { at: rest.limbs[other].held ? 'flag' : 'off' }
    const on = stance[foot]
    if (typeof on === 'string') return { at: 'floor' }
    if (isWallSpot(on)) return { at: 'wall', id: on.id }
    return starts.has(on.id) ? { at: 'start' } : { at: 'hold', hold: on.type, id: on.id }
  }
  return { LF: placeOf('LF', 'RF'), RF: placeOf('RF', 'LF') }
}

const idOf = (place: FootPlace) => ('id' in place ? place.id : null)
const isSame = (a: FootPlace, b: FootPlace) => a.at === b.at && idOf(a) === idOf(b)

/** The feet that moved, and a flag beside them, since it is part of how the move balances */
function feetToName(before: Feet, now: Feet): ClimbRow['feet'] {
  if (now.LF.at === 'off' && before.LF.at === 'off') return { LF: { at: 'stillOff' }, RF: { at: 'stillOff' } }
  const moved = (['LF', 'RF'] as const).filter((foot) => !isSame(before[foot], now[foot]))
  if (moved.length === 0) return null
  const named = (['LF', 'RF'] as const).filter((foot) => moved.includes(foot) || now[foot].at === 'flag')
  return Object.fromEntries(named.map((foot) => [foot, now[foot]]))
}

/** The row the climb is on at a moment. The end of a move still belongs to it, so a climb that stops there stays on its row. */
export function rowAt(rows: readonly Pick<ClimbRow, 'startsAt'>[], seconds: number): number {
  return rows.filter((row, i) => i > 0 && row.startsAt < seconds).length
}
