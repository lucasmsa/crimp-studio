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
  /** A move harder than the problem's estimate, from high on a steep panel (safe falls) */
  unsafeCrux: 2,
  /** Per metre the top falls short of the wall's highest hold: set problems finish on the top rows (ADR-030) */
  shortTopPerMetre: 4,
  /** Per metre the longest hand move runs past LONGEST_MOVE_CM: set problems rarely stretch that far (ADR-030) */
  longMovePerMetre: 6,
  /** Per metre the highest start hold sits outside the START_BAND_CM around START_HEIGHT_RATIO of the climber's height (ADR-030) */
  offStartPerMetre: 6,
  /** A start split over two holds; about 1 in 10 set MoonBoard problems has one (ADR-030) */
  splitStart: 1,
  /** At a problem made only of new holds; less the more of your own holds it uses, so those win a tie (ADR-027) */
  newHoldShare: 0.5,
} as const

/** Longest hand move of a set MoonBoard problem is about 115 cm on average (ADR-030); a little slack above it costs nothing */
export const LONGEST_MOVE_CM = 125

/** Set MoonBoard problems start 83 to 98 cm up for a 175 cm climber, 0.55 of the height, and few start far from it (ADR-030) */
export const START_HEIGHT_RATIO = 0.55
export const START_BAND_CM = 20

/** Modelled: a fall from above this hand height on a steep panel needs care (IFSC setting guidelines) */
export const SAFE_FALL = { heightCm: 250, steepDeg: 30 } as const

/** Modelled: how hard the move scorer pulls the walk's next hold, and what a line's mean fit is worth (ADR-031) */
export const LEARNED = { pickPower: 1, fitnessWeight: 2 } as const
