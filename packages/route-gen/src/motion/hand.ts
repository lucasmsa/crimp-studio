import { GRIPS, HAND, LOADED, REACHING, type Grip } from '../config/grips'
import { MOTION } from '../config/motion'
import { add, clamp, cross, dot, ease, mix, radians, sub, unit } from '../geometry'
import type { Climber, HoldType, Vec3 } from '../types'
import { sideOf, wallOut, wallRight, wallUp, type Spot } from './body'

export type Hand = 'LH' | 'RH'
/** A hand's axes and its grip. `up` runs from the wrist to the knuckles and `back` is the back of the hand. */
export interface HandPose { right: Vec3; up: Vec3; back: Vec3; grip: Grip }
/** One bone of a finger, from a joint toward the next. `back` is the side its knuckle shows. */
export interface FingerBone { part: string; at: Vec3; along: Vec3; back: Vec3 }

/** In the hand's own axes: toward the thumb, up the hand, out of its back */
export interface Placed { at: Vec3; along: Vec3; back: Vec3; tip: Vec3 }

/** A chain of bones bending toward the palm, starting along `first` */
function chain(at: Vec3, first: Vec3, back: Vec3, bends: readonly number[], bones: readonly number[]): Placed[] {
  let from = at, angle = 0
  return bones.map((length, i) => {
    angle += radians(bends[i])
    const along = add(add([0, 0, 0], first, Math.cos(angle)), back, -Math.sin(angle)), out = add(add([0, 0, 0], back, Math.cos(angle)), first, Math.sin(angle))
    const tip = add(from, along, length), bone = { at: from, along, back: out, tip }
    from = tip
    return bone
  })
}

export const fingerIn = (grip: Grip, finger: number) => chain([HAND.knuckles[finger].across, HAND.knuckles[finger].along, 0], [0, 1, 0], [0, 0, 1], grip.fingers[finger], HAND.fingers[finger])

export function thumbIn({ thumb: [out, ...bends] }: Grip): Placed[] {
  const { across, along, bones } = HAND.thumb, first: Vec3 = [Math.sin(radians(out)), Math.cos(radians(out)), 0]
  /* A thumb bends across the palm as much as toward it */
  return chain([across, along, -.004], first, unit([Math.cos(radians(out)) * .5, -Math.sin(radians(out)) * .5, 1]), bends, bones)
}

/** Where the loaded fingertips sit from the wrist, in the hand's own axes and as a share of height. A closed grip is asked for thousands of times while planning. */
function tipsOf(grip: Grip, type: HoldType | null): Vec3 {
  if (type === null || grip !== gripOn(type)) return tipsIn(grip, type)
  return closedTips[type] ??= tipsIn(grip, type)
}
const closedTips: Partial<Record<HoldType, Vec3>> = {}

function tipsIn(grip: Grip, type: HoldType | null): Vec3 {
  const loaded = (type && LOADED[type]) ?? [0, 1, 2, 3]
  return loaded.reduce<Vec3>((sum, finger) => add(sum, fingerIn(grip, finger)[2].tip, 1 / loaded.length), [0, 0, 0])
}

export const inWorld = (hand: Hand, { right, up, back }: HandPose, [thumbward, along, out]: Vec3): Vec3 =>
  add(add(add([0, 0, 0], right, -sideOf(hand) * thumbward), up, along), back, out)

export function wristFor(hand: Hand, pose: HandPose, type: HoldType | null, tips: Vec3, climber: Climber): Vec3 {
  return add(tips, inWorld(hand, pose, tipsOf(pose.grip, type)), -climber.heightCm)
}

export function fingertipsAt(hand: Hand, pose: HandPose, type: HoldType | null, wrist: Vec3, climber: Climber): Vec3 {
  return add(wrist, inWorld(hand, pose, tipsOf(pose.grip, type)), climber.heightCm)
}

/**
 * How a hand lies on a hold: palm to the wall and fingers along the pull. Over a
 * low hold the fingers point into the wall instead, with the palm down.
 */
export function handOn({ point, angle, turn }: Pick<Spot, 'point' | 'angle' | 'turn'>, shoulder: Vec3, grip: Grip): HandPose {
  const pull = unit(sub(point, shoulder)), upWall = wallUp(angle, turn), out = wallOut(angle, turn), right = wallRight(turn)
  const rise = dot(pull, upWall), least = MOTION.handRisesAtLeast
  /* Meets its floor smoothly, so the hand does not jerk as the body passes the hold */
  const risen = least + .5 * (rise - least + Math.hypot(rise - least, .2))
  return facing(add(add(add([0, 0, 0], right, dot(pull, right) * MOTION.handAcross), upWall, risen), out, dot(pull, out) * MOTION.handIntoWall), out, grip)
}

export function facing(along: Vec3, out: Vec3, grip: Grip): HandPose {
  const up = unit(along), back = unit(add(out, up, -dot(out, up)))
  return { up, back, right: cross(up, back), grip }
}

export const mixHand = (a: HandPose, b: HandPose, share: number, grip: Grip): HandPose => facing(mix(a.up, b.up, share), mix(a.back, b.back, share), grip)

export const gripOn = (type: HoldType | null): Grip => type ? GRIPS[type] : REACHING

export function mixGrip(a: Grip, b: Grip, t: number): Grip {
  const each = (p: number, q: number) => p + (q - p) * t
  return {
    fingers: a.fingers.map((finger, i) => [each(finger[0], b.fingers[i][0]), each(finger[1], b.fingers[i][1]), each(finger[2], b.fingers[i][2])] as const),
    thumb: [each(a.thumb[0], b.thumb[0]), each(a.thumb[1], b.thumb[1]), each(a.thumb[2], b.thumb[2])],
  }
}

/** Lets go early, stays open across, and closes on the hold as it lands */
export function gripOnTheWay(from: Grip, to: Grip, way: number): Grip {
  const [opened, closing] = MOTION.gripOpens
  return way < .5 ? mixGrip(from, REACHING, ease(clamp(way / opened, 0, 1))) : mixGrip(REACHING, to, ease(clamp((way - closing) / (1 - closing), 0, 1)))
}

/** Every finger bone of a hand in the wall's cm, named as in climber.glb without its side */
export function fingerBones(hand: Hand, pose: HandPose, wrist: Vec3, climber: Climber): FingerBone[] {
  const placed = (name: string, bones: Placed[]) => bones.map(({ at, along, back }, i): FingerBone =>
    ({ part: `${name}_${i}`, at: add(wrist, inWorld(hand, pose, at), climber.heightCm), along: inWorld(hand, pose, along), back: inWorld(hand, pose, back) }))
  return [...[0, 1, 2, 3].flatMap(finger => placed(`finger${finger}`, fingerIn(pose.grip, finger))), ...placed('thumb', thumbIn(pose.grip))]
}
