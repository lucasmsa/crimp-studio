import type { Climber, GenWall } from '../types'
import { stepDifficulty } from './difficulty'
import { isWallSpot, type BetaStep, type Contacts, type Limb, type Pose, type WallSpot } from './types'
import { wallSpots } from './wallSpots'

type Foot = 'LF' | 'RF'
const FEET: readonly Foot[] = ['LF', 'RF']
const isHand = (limb: Limb) => limb === 'LH' || limb === 'RH'
/** The body in a stance, or in the air when the limb jumps; null when no body fits */
export type PoseOf = (stance: Contacts, jumping: Limb | null) => Pose | null

/**
 * Presses the feet a solved beta leaves on nothing onto the bare wall, where it is vertical or slab (ADR-029, amended
 * 2026-12-29). It runs after the search: a spot under every hip in the search multiplies the stances until lines no
 * longer solve in the budget. A foot takes the spot that serves the most moves to come and keeps it until it must move.
 */
export function pressFeet(start: Contacts, planned: BetaStep[], wall: GenWall, inProblem: ReadonlySet<string>, climber: Climber, poseOf: PoseOf): BetaStep[] {
  if (!wall.panels?.length) return planned
  const spotsFor = wallSpots(wall, inProblem, climber)
  const steps: BetaStep[] = []
  let stance = start

  const take = (limb: Limb, to: BetaStep['to'], dynamic = false) => {
    stance = { ...stance, [limb]: to } as Contacts
    const pose = poseOf(stance, dynamic ? limb : null)!
    steps.push({ limb, to, dynamic, stance, difficulty: stepDifficulty(stance, pose, limb, dynamic, climber) })
  }
  /** How many of the hand moves from step i on a foot could stay on a spot for, the other foot where the plan has it. A jump counts only with the step after it. */
  const servesFrom = (i: number, foot: Foot, spot: WallSpot) => {
    let served = 0, jumped = 0
    for (const { limb, stance: next, dynamic } of planned.slice(i)) {
      if (limb === foot) return served
      if (!poseOf({ ...next, [foot]: spot }, dynamic ? limb : null)) return served - jumped
      served += Number(isHand(limb))
      jumped = dynamic ? jumped + 1 : 0
    }
    return served
  }
  /** The best spot for a foot now, under the hip as it is or as it will be after step i, if it can stay there for the next hand move at least */
  const spotFor = (i: number, foot: Foot): WallSpot | null => {
    if (i >= planned.length) return null
    const after = planned[i], hips = [poseOf({ ...stance, [foot]: 'hanging' }, null), poseOf({ ...after.stance, [foot]: 'hanging' }, after.dynamic ? after.limb : null)]
    const until = planned.findIndex((step, k) => k >= i && step.limb === foot), ahead = planned.slice(i, until < 0 ? undefined : until).filter(step => isHand(step.limb)).length
    let best: WallSpot | null = null, most = 0
    if (ahead) for (const spot of hips.flatMap(pose => pose ? spotsFor(foot, pose.pelvis, stance[other(foot)]) : [])) {
      if (!poseOf({ ...stance, [foot]: spot }, null)) continue
      const served = servesFrom(i, foot, spot)
      if (served > most) { best = spot; most = served }
      if (most === ahead) break
    }
    return best
  }
  const pressLoose = (i: number) => {
    for (const foot of FEET) {
      const spot = stance[foot] === 'hanging' && spotFor(i, foot)
      if (spot) take(foot, spot)
    }
  }

  /** Whether the feet can stay as they are through step i. Nothing holds a body still where a jump lands, so they must also fit the step after it. */
  const staysThrough = (i: number, from: Contacts): boolean => {
    const { limb, to, dynamic } = planned[i], next = { ...from, [limb]: to } as Contacts
    return poseOf(next, dynamic ? limb : null) !== null && (!dynamic || i === planned.length - 1 || staysThrough(i + 1, next))
  }

  planned.forEach(({ limb, to, dynamic }, i) => {
    for (const foot of FEET) {
      const alone = { ...stance, [other(foot)]: isWallSpot(stance[other(foot)]) ? 'hanging' : stance[other(foot)] }
      if (foot !== limb && isWallSpot(stance[foot]) && !staysThrough(i, alone)) take(foot, spotFor(i, foot) ?? 'hanging')
    }
    /* Each foot reaches on its own, but not both at once */
    for (const foot of FEET) if (foot !== limb && isWallSpot(stance[foot]) && !staysThrough(i, stance)) take(foot, 'hanging')

    if (to === 'hanging') take(limb, spotFor(i + 1, limb as Foot) ?? to)
    else take(limb, to, dynamic)
    pressLoose(i + 1)
  })
  return steps
}

const other = (foot: Foot): Foot => foot === 'LF' ? 'RF' : 'LF'
