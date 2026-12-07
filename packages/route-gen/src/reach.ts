import { BODY, FLOOR_Y } from './config/body'
import { distance } from './geometry'
import type { Climber, GenHold } from './types'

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
