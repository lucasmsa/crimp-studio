export const CLIMBER_FIGURE = {
  path: '/models/climber.glb',
  /** The parts are built at this height and scaled to the climber's */
  builtForCm: 175,
  /** Fingers are thin, so their ink is too */
  outlineCm: 1.1, fingerOutlineCm: 0.4,
  /** Drawn after the wall, its tape and any see-through new holds. Solid parts go first, so hands and feet show through the body. */
  order: { solid: 100, seeThrough: 110 },
} as const

/** Who can climb the wall. The mannequin is see-through, so it shows the holds a dressed body covers. */
export const CLIMBER_LOOKS = ['man', 'woman', 'mannequin'] as const
export type ClimberLook = (typeof CLIMBER_LOOKS)[number]
/** The two bodies wear the mannequin's shoes, so they need its file too */
export const CLIMBER_BODIES = { man: '/models/climbers/man.glb', woman: '/models/climbers/woman.glb' } as const satisfies Partial<Record<ClimberLook, string>>

/** The ring round the next hold, in cm */
export const NEXT_HOLD_RING = { radius: 15, tube: 1.5, inkTube: 2.4, outCm: 3 } as const

export type ClimbPhase = 'waiting' | 'climbing' | 'paused' | 'done'
export type ClimbAction = 'play' | 'pause' | 'replay'

/** The buttons on the wall in each phase, main one first */
export const CLIMB_ACTIONS: Record<ClimbPhase, ClimbAction[]> = {
  waiting: ['play'],
  climbing: ['pause'],
  paused: ['play', 'replay'],
  done: ['replay'],
}

/** The longest a single frame may move the climb on: the first frame after a still wall reports all the time it stood still */
export const LONGEST_FRAME_S = 0.1

/** Where a row of the ladder puts its word, its numbered dot and the CRUX tape, by the hand that moves */
export const LADDER_SIDES = {
  LH: { word: 'col-start-1 text-right', dot: 'bg-hand-left', tape: 'col-start-3' },
  RH: { word: 'col-start-3 text-left', dot: 'bg-hand-right', tape: 'col-start-1' },
  start: { word: 'col-span-3 text-center', dot: '', tape: '' },
} as const
