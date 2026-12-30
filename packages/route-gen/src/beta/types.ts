import type { GenHold, Vec3 } from '../types'

export type Limb = 'LH' | 'RH' | 'LF' | 'RF'
/** A place on the wall itself that a foot presses on */
export interface WallSpot { kind: 'wall'; id: string; position: Vec3; panelAngleDeg: number; panelTurnDeg?: number }
export type FootContact = GenHold | WallSpot | 'floor' | 'hanging'
export interface Contacts { LH: GenHold; RH: GenHold; LF: FootContact; RF: FootContact }
export interface Pose {
  pelvis: Vec3
  shoulders: Record<'LH' | 'RH', Vec3>
  hips: Record<'LF' | 'RF', Vec3>
  centreOfMass: Vec3
  extension: number
  /** Which way the climber faces: 0 straight at the wall, positive as for a panel turned to the right */
  turnDeg: number
}
export interface BetaStep { limb: Limb; to: GenHold | FootContact; difficulty: number; dynamic: boolean; stance: Contacts }
export type BetaResult =
  | { ok: true; start: Contacts; steps: BetaStep[]; handOrder: string[]; skippedHoldIds: string[]; grade: number; cruxIndex: number; expansions: number }
  | { ok: false; reason: 'unreachable' | 'budget'; expansions: number }
/** On the wall, whether on a hold or not */
export const isOnWall = (contact: FootContact): contact is GenHold | WallSpot => typeof contact !== 'string'
export const isWallSpot = (contact: FootContact): contact is WallSpot => isOnWall(contact) && 'kind' in contact
export const isHold = (contact: FootContact): contact is GenHold => isOnWall(contact) && !isWallSpot(contact)
export const LIMBS: readonly Limb[] = ['LH', 'RH', 'LF', 'RF']
