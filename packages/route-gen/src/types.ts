import type { BetaStep } from './beta/types'

export type HoldType = 'jug' | 'crimp' | 'sloper' | 'pinch' | 'pocket' | 'volume'

/** [x, y, z] in cm, world space: y up, floor at y = 0 */
export type Vec3 = readonly [number, number, number]

export interface GenHold {
  id: string
  type: HoldType
  sizeCm: number
  position: Vec3
  /** The panel the hold is bolted to: 0 vertical, positive overhang, negative slab */
  panelAngleDeg: number
  /** Set on a hold the generator would add: the free T-nut it goes on (ADR-027) */
  slotId?: string
  /** A measured difficulty, on holdDifficulty's scale, used in place of the estimate from type and size (board data, ADR-028) */
  difficulty?: number
}

/** A free T-nut a new hold could be bolted to (ADR-027) */
export interface GenSlot {
  id: string
  position: Vec3
  panelAngleDeg: number
}

/** What kind of problem to lean toward: which types new holds are, and what the search rewards */
export type Style = 'random' | 'crimps' | 'slopers' | 'dynamic' | 'power' | 'technical'

export interface GenWall {
  holds: GenHold[]
}

export interface Climber {
  heightCm: number
  /** Arm span minus height: 0 for an even ape index */
  apeIndexCm: number
}

/** Weights of the learned move scorer (ADR-031). None ship with the app */
export interface MoveModel {
  layers: { weights: number[][]; bias: number[] }[]
  /** Override LEARNED, to compare settings */
  pickPower?: number
  fitnessWeight?: number
}

export interface GenerateRequest {
  /** Leans the search toward hand moves people set; without it the search is unchanged */
  moveModel?: MoveModel

  wall: GenWall
  climber: Climber
  /** Internal grade: the V-scale value as a float, V0 = 0 */
  targetGrade: number
  seed: number
  /** Free T-nuts the generator may add holds on; none means it uses the wall's holds only */
  slots?: GenSlot[]
  style?: Style
}

export type Role = 'start' | 'hand' | 'foot' | 'top'

export interface ProblemHold {
  holdId: string
  role: Role
  /** Start holds only: how many hands start there */
  hands?: 1 | 2
}

export interface SolvedCandidate {
  holds: ProblemHold[]
  newHolds: GenHold[]
  grade: number
  steps: BetaStep[]
  cruxIndex: number
  short?: true
  offTarget?: true
}

export type DisabledStyleCode = 'no-overhang' | 'no-vertical-or-slab'
export type GenerateSolvedFailureCode = DisabledStyleCode | 'invalid-pool' | 'too-few-holds' | 'no-start' | 'no-line' | 'no-solution' | 'no-style'

export type GenerateSolvedResult =
  | { ok: true; candidates: SolvedCandidate[]; expansions: number }
  | { ok: false; code: GenerateSolvedFailureCode; reason: string; expansions: number }
