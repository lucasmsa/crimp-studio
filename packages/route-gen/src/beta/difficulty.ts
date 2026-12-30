import { BETA } from '../config/beta'
import { CRUX_TEMPERATURE } from '../config/grading'
import { acrossAt, clamp, distance } from '../geometry'
import { holdDifficulty } from '../grade'
import type { Climber, GenHold, Vec3 } from '../types'
import { isHold, isOnWall, type BetaStep, type Contacts, type FootContact, type Limb, type Pose } from './types'

const sharesHold = (a: FootContact, b: FootContact) => isHold(a) && isHold(b) && a.id === b.id

/** How much of a foot's usual load it carries: all on the floor, less the smaller the hold, least on the bare wall */
function supportOf(foot: FootContact): number {
  if (foot === 'hanging') return 0
  if (foot === 'floor') return 1
  if (isHold(foot)) return clamp(1 - holdDifficulty(foot) * BETA.footHardnessLoss, 0, 1)
  const { support: [vertical, slab], fullLeanDeg } = BETA.wallSpot
  return vertical + (slab - vertical) * clamp(-foot.panelAngleDeg / fullLeanDeg, 0, 1)
}

/** Two hands or two feet on one hold are harder the smaller it is, and free on a jug. Crossed feet cost the same anywhere. */
function awkwardness({ LH, RH, LF, RF }: Contacts, turnDeg: number): number {
  const match = sharesHold(LH, RH) ? BETA.matchWeight * holdDifficulty(LH) : 0
  if (!isOnWall(LF) || !isOnWall(RF)) return match
  if (isHold(LF) && sharesHold(LF, RF)) return match + BETA.sharedFootWeight * holdDifficulty(LF)
  return match + (acrossAt(LF.position, turnDeg) - acrossAt(RF.position, turnDeg) > BETA.crossedCm ? BETA.crossedFeetDifficulty : 0)
}

/** What the search adds for hands or feet sharing a hold, even a jug, and for crossed hands, the other way out of a match. Never part of the grade. */
export const avoidanceOf = ({ LH, RH, LF, RF }: Contacts, { turnDeg }: Pick<Pose, 'turnDeg'>) =>
  (sharesHold(LH, RH) ? BETA.matchAvoidance : 0) + (sharesHold(LF, RF) ? BETA.sharedFootAvoidance : 0) +
  (acrossAt(LH.position, turnDeg) - acrossAt(RH.position, turnDeg) > BETA.crossedCm ? BETA.crossedHandsAvoidance : 0)

export function stepDifficulty(stance: Contacts, pose: Pose, limb: Limb, dynamic: boolean, climber: Climber): number {
  const hands = [stance.LH, stance.RH], across = (at: Vec3) => acrossAt(at, pose.turnDeg)
  const steep = clamp(Math.max(...hands.map(hold => hold.panelAngleDeg)) / 90, 0, 1)
  const feet = (['LF', 'RF'] as const).filter(foot => foot !== limb).map(foot => stance[foot])
  const support = feet.reduce((sum, foot) => sum + supportOf(foot), 0)
  const load = 1 - support * BETA.footLoad * (1 - steep * BETA.overhangFootLoss)
  const grip = hands.reduce((sum, hold) => sum + holdDifficulty(hold), 0) / hands.length
  const supportX = feet.filter(foot => foot !== 'hanging').map(foot => across(typeof foot === 'string' ? pose.pelvis : foot.position))
  supportX.push(...(['LH', 'RH'] as const).filter(hand => hand !== limb).map(hand => across(stance[hand].position)))
  const x = across(pose.centreOfMass)
  const outside = Math.max(0, Math.min(...supportX) - x, x - Math.max(...supportX)) / climber.heightCm
  return BETA.loadWeight * load * (BETA.gripBase + grip) + awkwardness(stance, pose.turnDeg) +
    BETA.barnDoorWeight * outside + (dynamic ? BETA.jumpDifficulty : BETA.extensionWeight * pose.extension ** BETA.extensionPower)
}

export const stepCost = (difficulty: number, dynamic = false) =>
  BETA.baseCost + (difficulty + (dynamic ? BETA.jumpAvoidance : 0)) ** BETA.costPower

/** The mean of the hand moves in which the hardest count most */
export function cruxMean(scores: number[]): number {
  const top = Math.max(0, ...scores)
  const weights = scores.map(score => Math.exp((score - top) / CRUX_TEMPERATURE))
  const total = weights.reduce((sum, weight) => sum + weight, 0)
  return total ? scores.reduce((sum, score, i) => sum + score * weights[i], 0) / total : 0
}

export const betaGrade = (steps: BetaStep[]) => cruxMean(steps.filter(step => step.limb.endsWith('H')).map(step => step.difficulty))

/** A hand move from geometry alone, on two good feet. It only orders lines for the solver and is never shown. */
export function moveEstimate(from: GenHold, to: GenHold, moveSpanCm: number): number {
  const steep = clamp(Math.max(from.panelAngleDeg, to.panelAngleDeg) / 90, 0, 1)
  const load = 1 - 2 * BETA.footLoad * (1 - steep * BETA.overhangFootLoss)
  const grip = (holdDifficulty(from) + holdDifficulty(to)) / 2
  return BETA.loadWeight * load * (BETA.gripBase + grip) + BETA.extensionWeight * (distance(from.position, to.position) / moveSpanCm) ** BETA.extensionPower
}
