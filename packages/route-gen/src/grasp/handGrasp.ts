import { GRASP, TYPICAL_CM } from '../config/grasp'
import { HAND, LOADED, REACHING, type Grip } from '../config/grips'
import { MOTION } from '../config/motion'
import { add, clamp, cross, distance, dot, radians, sub, unit } from '../geometry'
import { linksOf, sideOf } from '../motion/body'
import { bend } from '../motion/posture'
import { facing, fingerIn, gripOn, inWorld, mixGrip, thumbIn, type Hand, type HandPose, type Placed } from '../motion/hand'
import type { Climber, HoldType, Vec3 } from '../types'
import type { DistanceField } from './distanceField'
import { surfacePoints } from './surfacePoints'

/** A shoulder, and the way its elbow points off the line to the hand */
export interface Arm { shoulder: Vec3; pole: Vec3 }

export interface HandAsk {
  hand: Hand
  type: HoldType
  /** Where the arm is at a few moments while the hand is on, in the hold's frame */
  arms: Arm[]
  /** How far aside of the middle to stay, since the other hand has the other half; 0 for the whole hold */
  aside: number
  climber: Climber
}
/** A hand placed on a hold, in the hold's frame. `tips` is the middle of the fingertips that carry it, and `clear` the way off the hold. */
export interface HandGrasp { pose: HandPose; wrist: Vec3; tips: Vec3; clear: Vec3 }

type Bends = [number, number, number]
interface Tried { palm: Vec3; pose: HandPose; cost: number }

const W = GRASP.weigh
const ALL = [0, 1, 2, 3]

/** The hand's place and every finger's bend that hold this hold best against the pull */
export function graspHand(field: DistanceField, ask: HandAsk): HandGrasp {
  const { hand, type, arms, climber } = ask, height = climber.heightCm, thick = height / TYPICAL_CM, usual = gripOn(type)
  const loaded = LOADED[type] ?? ALL, side = sideOf(hand), { upper, lower, max } = linksOf(hand, climber)
  const shoulder = arms.reduce<Vec3>((sum, arm) => add(sum, arm.shoulder, 1 / arms.length), [0, 0, 0])

  const settled = placesToTry()
    .sort((a, b) => a.cost - b.cost).slice(0, GRASP.refined)
    .map(tried => close(tried.palm, tried.pose))
    .sort((a, b) => a.cost - b.cost).slice(0, GRASP.polished)
    .map(polish)
    .reduce((best, tried) => tried.cost < best.cost ? tried : best)
  const tips = loaded.reduce<Vec3>((sum, finger) => add(sum, tipOf(settled, finger), 1 / loaded.length), [0, 0, 0])
  return { pose: settled.pose, wrist: settled.palm, tips, clear: wayOff(settled) }

  /** The way off the hold that drags the fingers through it least, as they open */
  function wayOff({ palm, pose }: Tried): Vec3 {
    const ways = GRASP.handClears.map(([x, y, z]) => {
      const way = add([0, 0, 0], unit([side * x, y, z]), GRASP.clearsBy * thick)
      const cut = GRASP.clearShares.reduce((sum, share) => {
        const at = add(palm, way, share), grip = mixGrip(pose.grip, REACHING, share)
        return sum + ALL.reduce((most, finger) => most + fingerIn(grip, finger).reduce((deep, { tip }, k) => deep + insideAt(add(at, inWorld(hand, pose, tip), height), GRASP.fingerRadii[k + 1]), 0), 0)
      }, 0)
      return { way, cut }
    })
    return ways.reduce((best, tried) => tried.cut < best.cut - .05 ? tried : best).way
  }

  function tipOf({ palm, pose }: Tried, finger: number): Vec3 {
    return add(palm, inWorld(hand, pose, fingerIn(pose.grip, finger)[2].tip), height)
  }

  /** The usual grip laid on many places of the hold at many turns, judged without bending a finger */
  function placesToTry(): Tried[] {
    const poses = GRASP.rolls.flatMap(roll => GRASP.intoSurface.flatMap(into => GRASP.twists.map(twist => turned(roll, into, twist))))
    const middle = (pose: HandPose) => loaded.reduce<Vec3>((sum, finger) => add(sum, inWorld(hand, pose, fingerIn(usual, finger)[2].tip), height / loaded.length), [0, 0, 0])
    const offsets = poses.map(middle)
    return surfacePoints(field, GRASP.seeds, point => slip(point.at, point.normal) + placedCost(point.at) + enclosedCost(point.at)).flatMap(({ at, normal }) => {
      const tips = add(at, normal, GRASP.fingerRadii[3] * thick)
      return poses.map((pose, i): Tried => {
        const palm = sub(tips, offsets[i])
        let cost = placeCost(palm, pose, tips)
        for (const finger of loaded) cost += Math.min(4, Math.abs(gapAt(add(palm, inWorld(hand, pose, fingerIn(usual, finger)[2].tip), height), GRASP.fingerRadii[3])))
        return { palm, pose, cost }
      })
    })
  }

  /** The hand's axes from three turns, starting from the fingers pointing straight up the surface */
  function turned(roll: number, into: number, twist: number): HandPose {
    const a = radians(roll), b = radians(into), c = radians(twist)
    const up: Vec3 = [Math.sin(a) * Math.cos(b), Math.cos(a) * Math.cos(b), -Math.sin(b)], level = facing(up, [0, 0, 1], usual)
    return facing(up, add(add([0, 0, 0], level.back, Math.cos(c)), level.right, Math.sin(c)), usual)
  }

  function gapAt([x, y, z]: Vec3, radius: number): number {
    return field.at(x, y, z) - radius * thick
  }
  function insideAt(point: Vec3, radius: number): number {
    return Math.max(0, -GRASP.skinCm - gapAt(point, radius))
  }

  /** What the place costs before the fingers: palm and forearm in the clear, wrist near straight, tips where the hold is grabbed */
  function placeCost(palm: Vec3, pose: HandPose, tips: Vec3): number {
    let cost = 0
    for (const [thumbward, along, out, radius] of GRASP.palm) {
      const at = add(palm, inWorld(hand, pose, [thumbward, along, out]), thick)
      cost += W.palmInside * insideAt(at, radius) ** 2
      if (ask.aside) cost += W.crowds * Math.max(0, radius * thick - side * at[0]) ** 2
    }
    for (const arm of arms) {
      const down = unit(sub(bend(arm.shoulder, palm, upper, lower, arm.pole), palm)), bent = Math.acos(clamp(-dot(down, pose.up), -1, 1)) - radians(GRASP.easyWrist)
      cost += (W.wrist * Math.max(0, bent) ** 2 + W.outOfReach * Math.max(0, distance(arm.shoulder, palm) - max * MOTION.reachMargin) ** 2) / arms.length
      for (const [far, radius] of GRASP.forearm) cost += W.forearmInside * insideAt(add(palm, down, far * thick), radius) ** 2 / arms.length
    }
    return cost + placedCost(tips)
  }

  function placedCost([x, y]: Vec3): number {
    return W.aside * (x - side * ask.aside) ** 2 + W.far * Math.max(0, Math.abs(y) - GRASP.nearCm) ** 2
  }

  /** A pocket is held from inside it, so something of the hold is above the fingers */
  function enclosedCost([x, y, z]: Vec3): number {
    if (type !== 'pocket') return 0
    for (let up = 1.5; up < 12 * thick; up += .7) if (field.at(x, y + up, z) < 0) return 0
    return W.enclosed
  }

  /** A surface holds when it faces away from the shoulder. Even below the shoulder a hand bears down on a hold, so the pull never turns it into an undercling. */
  function slip(at: Vec3, normal: Vec3): number {
    const [x, y, z] = unit(sub(at, shoulder)), holds = unit([x, Math.max(GRASP.bearsDown, y), z])
    return W.slips * Math.max(0, GRASP.holdsFrom - dot(normal, holds)) ** 2
  }

  /** Bends every finger and the thumb until it meets the hold */
  function close(palm: Vec3, pose: HandPose): Tried {
    let cost = 0
    const fingers: Bends[] = [], tips: Vec3[] = []
    for (const finger of ALL) {
      const carries = loaded.includes(finger)
      const bonesOf = (bends: Bends) => fingerIn({ ...usual, fingers: ALL.map(() => bends) }, finger)
      const { bends, bones, miss } = bent(palm, pose, [...usual.fingers[finger]], bonesOf, GRASP.fingerRange, GRASP.fingerRadii, carries ? W.tip : 0)
      fingers.push(bends)
      cost += miss
      if (!carries) continue
      const tip = add(palm, inWorld(hand, pose, bones[2].tip), height)
      tips.push(tip)
      cost += (slip(tip, field.normal(tip)) + enclosedCost(tip)) / loaded.length
    }
    const thumb = bent(palm, pose, [...usual.thumb], bends => thumbIn({ ...usual, thumb: bends }), GRASP.thumbRange, GRASP.thumbRadii, GRASP.thumbPresses.includes(type) ? W.thumb : 0)
    const grip: Grip = { fingers, thumb: thumb.bends }, middle = tips.reduce((sum, tip) => add(sum, tip, 1 / tips.length), [0, 0, 0] as Vec3)
    return { palm, pose: { ...pose, grip }, cost: cost + thumb.miss + placeCost(palm, pose, middle) }
  }

  function bent(palm: Vec3, pose: HandPose, from: Bends, bonesOf: (bends: Bends) => Placed[], range: readonly (readonly number[])[], radii: readonly number[], touch: number) {
    const missOf = (bends: Bends, bones: Placed[]) => {
      let miss = 0
      for (let i = 0; i < 3; i++) miss += W.bend * (bends[i] - from[i]) ** 2
      bones.forEach(({ at, tip }, k) => {
        const a = add(palm, inWorld(hand, pose, at), height), b = add(palm, inWorld(hand, pose, tip), height), half: Vec3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]
        miss += W.inside * (insideAt(half, (radii[k] + radii[k + 1]) / 2) ** 2 + insideAt(b, radii[k + 1]) ** 2)
        if (touch && k === bones.length - 1) miss += touch * Math.min(9, gapAt(b, radii[k + 1]) ** 2)
      })
      return miss
    }
    const clamped = (bends: Bends) => bends.map((bend, i) => clamp(bend, range[i][0], range[i][1])) as Bends
    let best = { bends: from, bones: bonesOf(from), miss: Infinity }
    best.miss = missOf(best.bends, best.bones)
    const attempt = (bends: Bends) => {
      const bones = bonesOf(bends), miss = missOf(bends, bones)
      if (miss >= best.miss - 1e-6) return false
      best = { bends, bones, miss }
      return true
    }
    /* More open and more closed first, since a finger can meet the hold on either side of its usual bend */
    for (const share of [-.6, -.3, .3]) attempt(clamped(from.map(bend => bend + share * 60) as Bends))
    for (const step of [16, 8, 4, 2, 1]) for (let round = 0, moved = true; moved && round < 6; round++) {
      moved = false
      for (let i = 0; i < 3; i++) for (const way of [step, -step]) {
        const next: Bends = [...best.bends]
        next[i] += way
        if (attempt(clamped(next))) { moved = true; break }
      }
    }
    return best
  }

  /** Small moves and turns of the whole hand, the fingers closing again after each */
  function polish(start: Tried): Tried {
    let best = start
    for (const [cm, degrees] of GRASP.steps) for (let round = 0, moved = true; moved && round < 5; round++) {
      moved = false
      const { right, up, back } = best.pose
      const moves: [Vec3, Vec3, Vec3][] = [right, up, back].flatMap(axis => [1, -1].map((way): [Vec3, Vec3, Vec3] => [add(best.palm, axis, way * cm), up, back]))
      const pivot = middleTip(best)
      for (const axis of [right, up, back]) for (const way of [1, -1]) {
        const angle = radians(degrees) * way, spin = (v: Vec3) => spun(v, axis, angle)
        moves.push([add(pivot, spin(sub(best.palm, pivot))), spin(up), spin(back)])
      }
      for (const [palm, along, out] of moves) {
        const tried = close(palm, facing(along, out, usual))
        if (tried.cost < best.cost - 1e-4) { best = tried; moved = true }
      }
    }
    return best
  }

  function middleTip(tried: Tried): Vec3 {
    return loaded.reduce<Vec3>((sum, finger) => add(sum, tipOf(tried, finger), 1 / loaded.length), [0, 0, 0])
  }
}

function spun(v: Vec3, axis: Vec3, angle: number): Vec3 {
  return add(add(add([0, 0, 0], v, Math.cos(angle)), cross(axis, v), Math.sin(angle)), axis, dot(axis, v) * (1 - Math.cos(angle)))
}

/** Where the fingertips are, index first, for checks and close-ups */
export const fingertipsOf = (hand: Hand, { pose, wrist }: Pick<HandGrasp, 'pose' | 'wrist'>, { heightCm }: Climber): Vec3[] =>
  HAND.fingers.map((_, finger) => add(wrist, inWorld(hand, pose, fingerIn(pose.grip, finger)[2].tip), heightCm))
