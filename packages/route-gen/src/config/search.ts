/** The genetic search's own settings (ADR-002): sizes, rates, and the penalty scale */
export const SEARCH = {
  population: 60,
  generations: 70,
  tournament: 3,
  mutationRate: 0.6,
  elite: 6,
  candidates: 3,
  /** Two candidates share at most half their holds: Jaccard distance at least this */
  minDistance: 0.5,
  /** Fewest hand holds a problem has: a start, one move, a top */
  minHandHolds: 3,
  /** Most hand holds a random walk takes before it must top out */
  maxHandHolds: 14,
} as const

/** What the fitness function costs, in grades, so it reads against the grade gap */
export const PENALTY = {
  /** A foot hold listed in the problem that no stance uses */
  unusedHold: 1.5,
  /** A crossed hand or a move that goes down */
  awkwardMove: 1,
  /** A move harder than the problem's grade, from high on a steep panel (safe falls) */
  unsafeCrux: 2,
  /** Per metre the top falls short of the highest hold the climber could reach */
  shortTopPerMetre: 1,
  /** At a problem made only of new holds; less the more of your own holds it uses, so those win a tie (ADR-027) */
  newHoldShare: 0.5,
} as const

/** Modelled: a fall from above this hand height on a steep panel needs care (IFSC setting guidelines) */
export const SAFE_FALL = { heightCm: 250, steepDeg: 30 } as const

/** Modelled: a hand crossing more than this far past the other hand counts as crossed */
export const CROSS_TOLERANCE_CM = 15

/** Modelled: a hand move that drops more than this is awkward */
export const DOWN_TOLERANCE_CM = 10
