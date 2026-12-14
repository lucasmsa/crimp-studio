import { BETA } from '../config/beta'
import { CRUX_TEMPERATURE } from '../config/grading'
import { clamp } from '../geometry'
import { holdDifficulty } from '../grade'
import type { Climber } from '../types'
import type { BetaStep, Contacts, Limb, Pose } from './types'

export function stepDifficulty(stance: Contacts, pose: Pose, limb: Limb, dynamic: boolean, climber: Climber): number {
  const hands = [stance.LH, stance.RH]
  const steep = clamp(Math.max(...hands.map(hold => hold.panelAngleDeg)) / 90, 0, 1)
  const feet = (['LF', 'RF'] as const).filter(foot => foot !== limb).map(foot => stance[foot])
  const support = feet.reduce((sum, foot) => sum + (foot === 'hanging' ? 0 : foot === 'floor' ? 1 :
    clamp(1 - holdDifficulty(foot) * BETA.footHardnessLoss, 0, 1)), 0)
  const load = 1 - support * BETA.footLoad * (1 - steep * BETA.overhangFootLoss)
  const grip = hands.reduce((sum, hold) => sum + holdDifficulty(hold), 0) / hands.length
  const supportX = feet.filter(foot => foot !== 'hanging').map(foot => typeof foot === 'string' ? pose.pelvis[0] : foot.position[0])
  supportX.push(...(['LH', 'RH'] as const).filter(hand => hand !== limb).map(hand => stance[hand].position[0]))
  const x = pose.centreOfMass[0]
  const outside = Math.max(0, Math.min(...supportX) - x, x - Math.max(...supportX)) / climber.heightCm
  return BETA.loadWeight * load * (BETA.gripBase + grip) + 
    BETA.barnDoorWeight * outside + (dynamic ? BETA.jumpDifficulty : BETA.extensionWeight * pose.extension ** BETA.extensionPower)
}

export const stepCost = (difficulty: number, dynamic = false) =>
  BETA.baseCost + (difficulty + (dynamic ? BETA.jumpAvoidance : 0)) ** BETA.costPower

export function betaGrade(steps: BetaStep[]): number {
  const scores = steps.filter(step => step.limb.endsWith('H')).map(step => step.difficulty)
  const top = Math.max(0, ...scores)
  const weights = scores.map(score => Math.exp((score - top) / CRUX_TEMPERATURE))
  const total = weights.reduce((sum, weight) => sum + weight, 0)
  return total ? scores.reduce((sum, score, i) => sum + score * weights[i], 0) / total : 0
}
