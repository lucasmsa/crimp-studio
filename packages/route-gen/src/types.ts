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

export interface GradeWeights {
  /** V grades added by a move that uses the climber's whole span */
  reach: number
  /** V grades added by the hardest hold (a small crimp) over a big jug */
  hold: number
  /** V grades added by a 90 degree roof over a vertical panel */
  angle: number
  /** V grades added when the feet give no support at all */
  feet: number
}

export interface GenerateRequest {
  wall: GenWall
  climber: Climber
  /** Internal grade: the V-scale value as a float, V0 = 0 */
  targetGrade: number
  seed: number
  weights?: Partial<GradeWeights>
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

export type GradeFactor = keyof GradeWeights

export interface MoveBreakdown {
  fromHoldId: string
  toHoldId: string
  /** V grades this move scores, per factor */
  contributions: Record<GradeFactor, number>
  /** How much this move counts toward the grade; the weights of all moves sum to 1 */
  weight: number
}

export interface GradeBreakdown {
  grade: number
  /** Each factor's share of the grade; the four sum to `grade` */
  factors: Record<GradeFactor, number>
  moves: MoveBreakdown[]
  weights: GradeWeights
  climber: Climber
}

export interface Candidate {
  holds: ProblemHold[]
  /** Holds the problem adds on free T-nuts; the problem's holds refer to them by id */
  newHolds: GenHold[]
  grade: number
  breakdown: GradeBreakdown
}

export type GenerateResult =
  | { ok: true; candidates: Candidate[] }
  | { ok: false; nearest: number[]; reason: string }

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
