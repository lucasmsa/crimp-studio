import { DEFAULT_WEIGHTS, type Climber, type GradeScale, type GradeWeights, type Style } from '@crimp-studio/route-gen'
import { HOLD_SWATCHES, type HoldSwatch } from '@/pages/editor/config/holdSwatches'

/** The body every grade is set for until the climber controls land (PRD, Model) */
export const DEFAULT_CLIMBER: Climber = { heightCm: 175, apeIndexCm: 0 }

/** One scale at a time; the settings control for Font is a follow-up */
export const GRADE_SCALE: GradeScale = 'V'

/** A run that answers sooner than this never shows Setting, so a quick answer does not flash the card */
export const SETTING_DELAY_MS = 300

/** The styles offered beside the grade, in the order they show (ADR-027) */
export const STYLES: Style[] = ['random', 'crimps', 'slopers', 'dynamic']

export const GRADE_RANGE = { min: 0, max: 10, start: 4 } as const

export const STARTING_WEIGHTS: GradeWeights = DEFAULT_WEIGHTS

/** The weight sliders' travel, in V grades a factor can add */
export const WEIGHT_RANGE = { min: 0, max: 10, step: 1 } as const

/* Grey reads as dimmed and black and white barely light, so a problem never wears them */
const NOT_A_PROBLEM_COLOUR = new Set(['grey', 'black', 'white'])

export const PROBLEM_SWATCHES: HoldSwatch[] = HOLD_SWATCHES.filter((swatch) => !NOT_A_PROBLEM_COLOUR.has(swatch.key))
