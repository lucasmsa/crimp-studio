import { BODY, FLOOR_Y } from './config/body'
import { acrossAt, distance } from './geometry'
import type { Climber, GenHold, ProblemHold } from './types'

/** Where the climber is before a move: the hand that stays, and the feet in use */
export interface Stance {
  /** The hold the other hand keeps; null before the start, standing on the floor */
  hand: GenHold | null
  /** Foot holds in use; none after the start means the move is campused */
  feet: GenHold[]
}

/**
 * Whether a body can take a hold from a stance. One interface so a motion model
 * can replace the geometric check later (ADR-026).
 */
export interface ReachModel {
  canReach(stance: Stance, hold: GenHold): boolean
  /** The longest hand-to-hand move, in cm */
  moveSpanCm: number
  /** Fingertip height above the feet, standing, in cm */
  standingReachCm: number
  /** The highest a start hold sits, in cm above the floor */
  startReachCm: number
  climber: Climber
}

/** Reach as geometry: arm span from height and ape index, overhead reach from height */
export function geometricReach(climber: Climber): ReachModel {
  const armSpanCm = climber.heightCm + climber.apeIndexCm
  const moveSpanCm = armSpanCm * BODY.moveSpanPerArmSpan
  const standingReachCm = climber.heightCm * BODY.standingReachPerHeight + climber.apeIndexCm * BODY.apeIndexPerArm
  const startReachCm = climber.heightCm * BODY.startReachPerHeight

  const withinStandingReach = (feet: GenHold[], hold: GenHold) => {
    const footY = feet.length ? Math.max(...feet.map((foot) => foot.position[1])) : FLOOR_Y
    return hold.position[1] - footY <= standingReachCm
  }

  return {
    moveSpanCm,
    standingReachCm,
    startReachCm,
    climber,
    canReach({ hand, feet }, hold) {
      if (!hand) return hold.position[1] - FLOOR_Y <= startReachCm && withinStandingReach(feet, hold)
      if (distance(hand.position, hold.position) > moveSpanCm) return false
      return feet.length === 0 || withinStandingReach(feet, hold)
    },
  }
}

/** A hand hold in climbing order: where the other hand stays and the feet in use */
export interface Move {
  to: GenHold
  stance: Stance
}

const byHeight = (a: GenHold, b: GenHold) => a.position[1] - b.position[1] || a.position[0] - b.position[0]

/** A problem's moves: each start from the floor, then each hand hold and the top from the one before */
export function problemMoves(problem: ProblemHold[], byId: Map<string, GenHold>, climber: Climber): Move[] {
  const pick = (role: ProblemHold['role']) => problem.filter((hold) => hold.role === role).map((hold) => byId.get(hold.holdId)!)
  const starts = pick('start').sort(byHeight)
  const feet = pick('foot')
  let from = starts.at(-1)!

  return [
    ...starts.map((to): Move => ({ to, stance: { hand: null, feet: [] } })),
    ...[...pick('hand'), ...pick('top')].map((to): Move => {
      const move = { to, stance: { hand: from, feet: feetUnder(from, feet, climber) } }
      from = to
      return move
    }),
  ]
}

/** The problem's two highest foot holds a climber could stand on under this hand (modelled) */
export function feetUnder(hand: GenHold, feet: GenHold[], climber: Climber): GenHold[] {
  return footCandidates(hand, feet, climber)
    .sort((a, b) => b.position[1] - a.position[1] || a.id.localeCompare(b.id))
    .slice(0, 2)
}

/** Holds low enough and close enough under a hand to stand on (modelled, see BODY) */
export function footCandidates(hand: GenHold, holds: GenHold[], climber: Climber): GenHold[] {
  const y = hand.position[1], turnDeg = hand.panelTurnDeg ?? 0, x = acrossAt(hand.position, turnDeg)
  return holds.filter((foot) => {
    const below = y - foot.position[1]
    return below >= BODY.footMinBelowHandCm &&
      below <= climber.heightCm * BODY.footBelowHandPerHeight &&
      Math.abs(acrossAt(foot.position, turnDeg) - x) <= climber.heightCm * BODY.footSidewaysPerHeight
  })
}
