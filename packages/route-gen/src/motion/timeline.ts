import { MOTION } from '../config/motion'
import type { BetaStep, Contacts, Limb } from '../beta/types'
import { add, distance, radians } from '../geometry'
import type { Climber, Vec3 } from '../types'
import { ankleHeight, heightOver, isHand, isOnWall, linksOf, rootsOf, sideOf, soleLength, spotOf, wallOut, wallRight, type Plane, type Spot } from './body'
import type { Rest } from './hipPath'
import { byLimb } from './posture'

/** One limb on a spot, on its way to one, or free. A limb on its way from nothing has no `from`. */
export type Phase = { startsAt: number; endsAt: number } & (
  | { kind: 'on'; spot: Spot }
  | { kind: 'moving'; from: Spot | null; to: Spot }
  | { kind: 'free' })
export type Track = Phase[]
export type Spots = Record<Limb, Spot | null>

/** A jump leaves its limbs behind at `release`, and its hands at `handsOff`, which is sooner when the feet still push */
export interface StepTimes { startsAt: number; seconds: number; lift: number; land: number; release: number; handsOff: number }

/** Where every limb is at each rest. A foot on the floor keeps its spot while its leg reaches it, and steps under the hip when it does not. */
export function spotsAt(stances: Contacts[], rests: Rest[], planes: Plane[], climber: Climber): Spots[] {
  const all: Spots[] = []
  stances.forEach((stance, i) => {
    const { body, released } = rests[i], roots = rootsOf(body, climber), before = all[i - 1]
    all.push(byLimb((limb) => {
      const contact = stance[limb]
      if (released.includes(limb) || contact === 'hanging') return null
      if (isOnWall(contact)) return spotOf(limb, contact, sharesHold(stances, i, limb))
      const was = before?.[limb]
      return was?.floor && reachesFloor(was, roots[limb], climber) ? was : floorSpot(limb, roots[limb], planes, climber, radians(body.turnDeg))
    }))
  })
  return all
}

const PARTNER: Record<Limb, Limb> = { LH: 'RH', RH: 'LH', LF: 'RF', RF: 'LF' }

/** Whether the other hand or foot is on the same hold at any time in this limb's stay there. Known from the start, so it never has to shuffle over. */
export function sharesHold(stances: Contacts[], i: number, limb: Limb): boolean {
  const id = contactId(stances[i], limb), [first, last] = stayOf(stances, i, limb)
  return stances.slice(first, last + 1).some(stance => contactId(stance, PARTNER[limb]) === id)
}

const contactId = (stance: Contacts, limb: Limb) => { const contact = stance[limb]; return isOnWall(contact) ? contact.id : contact }

/** The first and last stance of a limb's stay on what it is on now */
export function stayOf(stances: Contacts[], i: number, limb: Limb): [number, number] {
  const id = contactId(stances[i], limb)
  let first = i, last = i
  while (first > 0 && contactId(stances[first - 1], limb) === id) first--
  while (last < stances.length - 1 && contactId(stances[last + 1], limb) === id) last++
  return [first, last]
}

function floorSpot(foot: Limb, hip: Vec3, planes: Plane[], climber: Climber, turn: number): Spot {
  const length = soleLength(climber), [flat] = MOTION.floorHeel
  const back = wallOut(0, turn), beside = add(hip, wallRight(turn), sideOf(foot) * MOTION.sideCm)
  const under = add([beside[0], ankleHeight(climber) - length * Math.sin(flat), beside[2]], back, -length * Math.cos(flat))
  /* A slab leans over the floor behind it: the toes stay in front */
  return { point: add(under, back, Math.max(0, MOTION.toeOutCm - heightOver(planes, under))), angle: 0, turn, type: null, hardness: 0, floor: true }
}

/** On tiptoe at most */
function reachesFloor({ point, turn }: Spot, hip: Vec3, climber: Climber): boolean {
  const length = soleLength(climber), raised = MOTION.floorHeel[1]
  return distance(hip, add(add(point, [0, 1, 0], length * Math.sin(raised)), wallOut(0, turn), length * Math.cos(raised))) <= linksOf('LF', climber).max * MOTION.reachMargin
}

/** When each step starts, and when its limb leaves and lands, on the solver's time grid. `slower` stretches a flight that would be too fast, and `releases` is how far into it the limbs a jump leaves behind come off, unless the jump has its own seconds in the air. */
export function timesOf(steps: BetaStep[], spots: Spots[], cruxIndex: number, slower: number[], releases: number[], airs: (number | null)[]): StepTimes[] {
  const { sampleSeconds: grid, pace, cruxSlowdown } = MOTION
  let at = 0
  return steps.map((step, i) => {
    const { limb, dynamic } = step, from = spots[i], to = spots[i + 1]
    const usual = dynamic ? MOTION.times.jump : isHand(limb) ? MOTION.times.hand : MOTION.times.foot
    const stretch = pace * (i === cruxIndex ? cruxSlowdown : 1), a = from[limb], b = to[limb]
    const far = a && b ? distance(a.point, b.point) : MOTION.times.unknownCm
    const snapped = (seconds: number) => Math.max(1, Math.round(seconds * stretch / grid)) * grid
    const cutsLoose = Boolean(from.LF || from.RF) && !to.LF && !to.RF
    const before = snapped(usual.before), air = airs[i], flight = Math.max(snapped((usual.flight + far * usual.flightPerCm) * slower[i]), air ? air + grid : 0)
    const after = snapped(usual.after + (cutsLoose ? MOTION.times.swing : 0) + (i === steps.length - 1 ? MOTION.times.finish : 0))
    const startsAt = at
    at += before + flight + after
    const lift = startsAt + before, release = lift + (air ? flight - air : Math.max(1, Math.round(flight * releases[i] / grid)) * grid)
    const feetPush = air !== null && (['LF', 'RF'] as const).some(foot => from[foot] && !to[foot])
    return { startsAt, seconds: before + flight + after, lift, land: lift + flight, release, handsOff: feetPush ? Math.max(lift, release - grid) : release }
  })
}

export function tracksOf(steps: BetaStep[], spots: Spots[], times: StepTimes[]): Record<Limb, Track> {
  const seconds = times.length ? times[times.length - 1].startsAt + times[times.length - 1].seconds : 0
  return byLimb((limb) => {
    const first = spots[0][limb], track: Track = [first ? { kind: 'on', spot: first, startsAt: 0, endsAt: seconds } : { kind: 'free', startsAt: 0, endsAt: seconds }]
    const next = (phase: Phase) => { track[track.length - 1].endsAt = phase.startsAt; track.push(phase) }
    times.forEach(({ lift, land, release, handsOff }, i) => {
      const from = spots[i][limb], to = spots[i + 1][limb]
      if (from === to || (from && to && from.point.every((value, axis) => value === to.point[axis]))) return
      if (!to) return next({ kind: 'free', startsAt: steps[i].limb === limb ? lift : isHand(limb) ? handsOff : release, endsAt: seconds })
      next({ kind: 'moving', from, to, startsAt: lift, endsAt: land })
      next({ kind: 'on', spot: to, startsAt: land, endsAt: seconds })
    })
    return track
  })
}

/** The phase a limb is in. At the moment it leaves or lands it is still, or already, on its spot. */
export function phaseAt(track: Track, seconds: number): Phase {
  const near = track.filter(phase => phase.startsAt <= seconds + 1e-6 && phase.endsAt >= seconds - 1e-6)
  return near.find(phase => phase.kind === 'on') ?? near[near.length - 1] ?? track[track.length - 1]
}

