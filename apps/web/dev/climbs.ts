/* Climbs the dev pages draw, on walls the app has no problem saved for */
import { generateSolved, type Beta, type BetaStep, type Contacts, type GenHold } from '@crimp-studio/route-gen'

export const CLIMBER = { heightCm: 175, apeIndexCm: 0 }
const TYPES = ['jug', 'crimp', 'sloper', 'pinch', 'pocket'] as const

export interface ClimbRequest { angle: number; grade: number; seed: number; /** What the close-up shows */ type?: GenHold['type'] }

const onWall = (angle: number) => (id: string, x: number, up: number, type: GenHold['type'] = 'crimp'): GenHold => {
  const a = angle * Math.PI / 180
  return { id, type, sizeCm: 8, panelAngleDeg: angle, position: [x, 30 + up * Math.cos(a), up * Math.sin(a)] }
}

/** Every 20 cm a hold, types in turn, like the test walls */
function gridBeta({ angle, grade, seed }: ClimbRequest): Beta {
  const at = onWall(angle), holds: GenHold[] = []
  for (let row = 0; row < 18; row++) for (let column = 0; column < 10; column++) holds.push(at(`${row}-${column}`, column * 22 + (row % 2) * 11 - 100, row * 20, TYPES[(row * 3 + column) % 5]))
  const result = generateSolved({ wall: { holds }, climber: CLIMBER, targetGrade: grade, seed })
  if (!result.ok) throw new Error(result.reason)
  return result.candidates[0]
}

/** A low steep start, a jump that cuts the feet, a foot back on, and a finish: the moves of the video ADR-033 aims at */
function cutLooseBeta({ angle }: ClimbRequest): Beta {
  const at = onWall(angle)
  const start: Contacts = { LH: at('a', -28, 95), RH: at('b', 25, 108, 'pinch'), LF: at('c', -22, 12, 'jug'), RF: at('d', 42, 30, 'jug') }
  const steps: BetaStep[] = []
  let stance = start
  const step = (limb: BetaStep['limb'], to: BetaStep['to'], dynamic = false) => {
    stance = { ...stance, [limb]: to } as Contacts
    steps.push({ limb, to, dynamic, difficulty: dynamic ? 5 : 3, stance })
  }
  step('LH', at('e', 0, 160))
  step('RH', at('e2', 14, 156))
  step('LF', at('f', -8, 40))
  step('RH', at('g', 20, 262, 'jug'), true)
  step('LH', at('g2', 2, 262, 'jug'))
  step('RF', at('h', 48, 150))
  step('LF', at('i', 0, 128))
  step('RH', at('j', 40, 312, 'sloper'))
  return { start, steps, cruxIndex: 3 }
}

/** One hand on each type of hold in turn, spaced so no hold covers another */
function gripsBeta({ angle }: ClimbRequest): Beta {
  const at = onWall(angle)
  const start: Contacts = { LH: at('low', -34, 128, 'jug'), RH: at('jug', 14, 112, 'jug'), LF: at('c', -22, 12, 'jug'), RF: at('d', 24, 12, 'jug') }
  const places = { crimp: [44, 130], sloper: [12, 143], pinch: [46, 160], pocket: [14, 174], volume: [66, 206] } as const
  let stance = start
  const steps = (['crimp', 'sloper', 'pinch', 'pocket', 'volume'] as const).map((type): BetaStep => {
    const [x, up] = places[type], to = at(type, x, up, type)
    stance = { ...stance, RH: to }
    return { limb: 'RH', to, dynamic: false, difficulty: 1, stance }
  })
  return { start, steps, cruxIndex: -1 }
}

/** The right hand and then the right foot on one type of hold, to look at closely */
function closeBeta({ angle, type }: ClimbRequest): Beta {
  const at = onWall(angle), shown = type ?? 'jug'
  const start: Contacts = { LH: at('low', -32, 140, 'jug'), RH: at('from', 34, 112, 'jug'), LF: at('c', -24, 12, 'jug'), RF: at('d', 24, 12, 'jug') }
  const hand = at('hand', 22, 158, shown), foot = at('foot', 34, 52, shown), handed = { ...start, RH: hand }
  return { start, steps: [
    { limb: 'RH', to: hand, dynamic: false, difficulty: 1, stance: handed },
    { limb: 'RF', to: foot, dynamic: false, difficulty: 1, stance: { ...handed, RF: foot } },
  ], cruxIndex: -1 }
}

export const CLIMBS = { cut: cutLooseBeta, grips: gripsBeta, grid: gridBeta, close: closeBeta }
export type ClimbName = keyof typeof CLIMBS

/** The holds a climb touches */
export const holdsOf = (beta: Beta) => [...new Map([beta.start, ...beta.steps.map((step) => step.stance)].flatMap((stance) => Object.values(stance)).filter((hold): hold is GenHold => typeof hold !== 'string').map((hold) => [hold.id, hold])).values()]
