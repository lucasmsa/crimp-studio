import type { GenHold, Vec3 } from '../types'

export type Limb = 'LH' | 'RH' | 'LF' | 'RF'
export type FootContact = GenHold | 'floor' | 'hanging'
export interface Contacts { LH: GenHold; RH: GenHold; LF: FootContact; RF: FootContact }
export interface Pose {
  pelvis: Vec3
  shoulders: Record<'LH' | 'RH', Vec3>
  hips: Record<'LF' | 'RF', Vec3>
  centreOfMass: Vec3
  extension: number
}
export interface BetaStep { limb: Limb; to: GenHold | FootContact; difficulty: number; dynamic: boolean; stance: Contacts }
export type BetaResult =
  | { ok: true; start: Contacts; steps: BetaStep[]; handOrder: string[]; skippedHoldIds: string[]; grade: number; cruxIndex: number; expansions: number }
  | { ok: false; reason: 'unreachable' | 'budget'; expansions: number }
export const LIMBS: readonly Limb[] = ['LH', 'RH', 'LF', 'RF']
