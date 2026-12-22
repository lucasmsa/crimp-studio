import { FLOOR_Y } from '../config/body'
import { MOTION } from '../config/motion'
import { SEGMENTS as S } from '../config/skeleton'
import { fitPose } from '../beta/skeleton'
import { LIMBS, type Contacts, type Limb } from '../beta/types'
import { distance } from '../geometry'
import type { Climber, Vec3 } from '../types'
import { ankleHeight, gripPoint, isHand, isHold, linksOf, planeOf, reaches, rootsOf, type Body } from './body'

export interface Rest { body: Body; released: Limb[] }
interface Option { body: Body; cost: number }

const radians = (degrees: number) => degrees * Math.PI / 180

/**
 * The hips for a whole beta, one rest per stance. Every stance has many bodies
 * that fit it; this picks the chain with the least hip travel and best posture
 * overall, where fitting each stance alone makes the hips jump about.
 */
export function hipPath(stances: Contacts[], moved: (Limb | null)[], climber: Climber): Rest[] {
  const layers = stances.map((stance, i) => optionsFor(stance, moved[i], climber))
  let costs = layers[0].options.map(option => option.cost)
  const cameFrom: number[][] = []
  for (let i = 1; i < layers.length; i++) {
    const from: number[] = [], before = layers[i - 1].options
    costs = layers[i].options.map((option, k) => {
      let least = Infinity
      for (let j = 0; j < before.length; j++) {
        const total = costs[j] + travel(before[j].body, option.body)
        if (total < least) { least = total; from[k] = j }
      }
      return least + option.cost
    })
    cameFrom.push(from)
  }
  let at = costs.indexOf(Math.min(...costs))
  const rests: Rest[] = []
  for (let i = layers.length - 1; i >= 0; i--) {
    rests.unshift({ body: layers[i].options[at].body, released: layers[i].released })
    if (i > 0) at = cameFrom[i - 1][at]
  }
  return rests
}

function travel(a: Body, b: Body): number {
  const x = a.pelvis[0] - b.pelvis[0], y = a.pelvis[1] - b.pelvis[1], z = a.pelvis[2] - b.pelvis[2], lean = a.leanDeg - b.leanDeg
  return (x * x + y * y + z * z + lean * lean * MOTION.leanCost) * MOTION.travelCost
}

/** A jump can land where the body no longer reaches everything: the feet cut loose first, then the other hand. */
function optionsFor(stance: Contacts, moved: Limb | null, climber: Climber): { options: Option[]; released: Limb[] } {
  const feet: Limb[] = ['LF', 'RF']
  const other: Limb = moved === 'LH' ? 'RH' : 'LH'
  for (const released of [[], feet, [...feet, other]]) {
    const options = search(stance, released, climber)
    if (options.length) return { options, released }
  }
  const caught = stance[moved === 'RH' ? 'RH' : 'LH'], arm = linksOf('LH', climber).max
  const pelvis: Vec3 = [caught.position[0], caught.position[1] - arm - climber.heightCm * S.hipToShoulder, caught.position[2] + climber.heightCm * MOTION.depthPerHeight[1]]
  return { options: [{ body: { pelvis, leanDeg: 0 }, cost: 0 }], released: [...feet, other] }
}

function search(stance: Contacts, released: Limb[], climber: Climber): Option[] {
  const held = LIMBS.filter(limb => !released.includes(limb) && stance[limb] !== 'hanging')
  const planes = held.map(limb => stance[limb]).filter(isHold).map(planeOf)
  const ends = held.flatMap(limb => { const at = stance[limb]; return isHold(at) ? [[limb, gripPoint(limb, at, climber)] as const] : [] })
  const onFloor = held.filter(limb => stance[limb] === 'floor')
  const hands = [stance.LH, stance.RH].filter((_, i) => held.includes(i ? 'RH' : 'LH')).map(hold => hold.position)
  const middle = hands.reduce((sum, hand) => sum + hand[0], 0) / hands.length, top = Math.max(...hands.map(hand => hand[1]))
  const grid = MOTION.gridCm, h = climber.heightCm
  const options: Option[] = []
  const consider = (body: Body, depth: number) => {
    const roots = rootsOf(body, climber)
    if (onFloor.some(limb => !reaches(limb, body, [roots[limb][0], ankleHeight(climber), roots[limb][2]], climber))) return
    if (ends.every(([limb, end]) => reaches(limb, body, end, climber))) options.push({ body, cost: posture(body, ends, onFloor.length > 0, depth, climber) })
  }
  for (let x = Math.ceil((middle - MOTION.sidewaysCm) / grid) * grid; x <= middle + MOTION.sidewaysCm; x += grid)
    for (let y = Math.max(FLOOR_Y + grid * 3, Math.ceil((top - MOTION.belowTopHandCm) / grid) * grid); y <= top + MOTION.aboveTopHandCm; y += grid)
      for (const leanDeg of MOTION.leanDeg) for (const depth of MOTION.depthPerHeight) {
        const dy = h * S.hipToShoulder * Math.cos(radians(leanDeg)), dz = h * S.hipToShoulder * Math.sin(radians(leanDeg))
        const z = Math.max(...planes.map(({ point, normal }) => {
          const rise = -normal[1] / normal[2]
          return point[2] + (y - point[1]) * rise + h * depth / normal[2] + Math.max(0, dy * rise - dz)
        }))
        consider({ pelvis: [x, y, z], leanDeg }, depth)
      }
  const fitted = released.length ? null : fitPose(stance, climber)
  if (fitted) {
    const leanDeg = Math.atan2(fitted.shoulders.LH[2] - fitted.pelvis[2], fitted.shoulders.LH[1] - fitted.pelvis[1]) * 180 / Math.PI
    const body = { pelvis: fitted.pelvis, leanDeg }
    options.push({ body, cost: posture(body, ends, onFloor.length > 0, MOTION.depthPerHeight[0], climber) })
  }
  return options
}

/** Long arms, hips in and above the feet, open knees, and weight over a lone foot */
function posture(body: Body, ends: (readonly [Limb, Vec3])[], onFloor: boolean, depth: number, climber: Climber): number {
  const roots = rootsOf(body, climber), feet = ends.filter(([limb]) => !isHand(limb))
  let cost = body.leanDeg ** 2 * MOTION.leanCost * .2 + (climber.heightCm * (depth - MOTION.depthPerHeight[0])) ** 2 * MOTION.depthCost
  for (const [limb, end] of ends) {
    const { upper, lower } = linksOf(limb, climber), extension = distance(roots[limb], end) / (upper + lower)
    cost += isHand(limb) ? MOTION.bentArmCost * Math.max(0, MOTION.straightArm - extension) ** 2 : MOTION.crouchedLegCost * Math.max(0, MOTION.openLeg - extension) ** 2
    if (!isHand(limb)) cost += MOTION.highFootCost * Math.max(0, end[1] - roots[limb][1] + MOTION.footBelowHipCm) ** 2
  }
  const support = ends.reduce((sum, [, end]) => sum + end[0], 0) / ends.length
  cost += (body.pelvis[0] - support) ** 2 * MOTION.offBalanceCost
  if (feet.length === 1 && !onFloor) cost += (body.pelvis[0] - feet[0][1][0]) ** 2 * MOTION.overFootCost
  return cost
}
