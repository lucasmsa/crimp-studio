import { MOTION } from '../config/motion'
import { viewsOf } from '../beta/facing'
import { LIMBS, type BetaStep, type Contacts, type Limb } from '../beta/types'
import { clamp, distance, ease, mix, radians, sub } from '../geometry'
import type { HoldShapes } from '../grasp/holdShape'
import type { Climber, GenHold, GenPanel, Vec3 } from '../types'
import { isHand, isHold, isOnWall, planeOf, sheetOf, type Plane, type Spot } from './body'
import { clearingOf } from './clearJoints'
import { asideOf, GIVES_WAY } from './limbAside'
import { freePath, type FreePath } from './freeLimbs'
import { bodyAt, limbsAt, outOfReach, postureAt, rawJoint } from './frameAt'
import { fallsAfter, pushAt } from './gravity'
import { throwOf, thrownPast, type Throw } from './throwOf'
import { hipPath, type Rest } from './hipPath'
import { byLimb, DOFS } from './posture'
import { freshPosture, type Moment } from './residuals'
import { settleOnShapes } from './settleOnShapes'
import { pendulumRate, solvePostures } from './solvePostures'
import { supportsAt, weightSense } from './weightSense'
import { phaseAt, spotsAt, timesOf, tracksOf, type StepTimes, type Track } from './timeline'

export interface Beta { start: Contacts; steps: BetaStep[]; cruxIndex: number }

/** One move per beta step, in order, with which limbs are on something at its two ends */
export interface Move extends StepTimes {
  from: { limbs: Record<Limb, { held: boolean }> }
  to: { limbs: Record<Limb, { held: boolean }> }
}

/** A whole climb, planned: read any moment of it with frameAt */
export interface Motion {
  moves: Move[]
  /** For each move, the hold a hand goes to next: its own, or for a foot move the one after it */
  handHolds: GenHold[]
  seconds: number
  climber: Climber
  tracks: Record<Limb, Track>
  /** One posture every MOTION.sampleSeconds, each with the way the climber faces after it */
  postures: number[][]
  /** For each posture, whether nothing is held from there to the next */
  falls: boolean[]
  planes: Plane[]
  /** The paths of the limbs while they are free, in order */
  free: Record<Limb, FreePath[]>
  /** How far each knee and elbow swivels to stay out of the wall, over time */
  clearing: Record<Limb, number[]>
  /** How far each limb in the air moves aside for the rest of the body, over time */
  aside: Record<Limb, Vec3[]>
}

/** Turns a solved beta into one continuous climb. A move that would need a joint to go too fast is given longer, and the climb planned again, but not a jump that holds nothing on its way: gravity sets its pace. Hands and feet land on the holds' real shapes where those are given, and the body keeps off the panels where those are. `strength` is how much of the legs' push shows. */
export function planMotion(beta: Beta, climber: Climber, shapes: HoldShapes = {}, panels: GenPanel[] = [], strength = 1): Motion {
  const roughly = routeOf(beta, climber, panels, strength), slower = beta.steps.map(() => 1)
  const releases = beta.steps.map(() => MOTION.releaseShare)
  let motion = planAt(roughly, slower, releases, null), route = roughly
  for (let round = 0; round < MOTION.releaseRounds && releaseSooner(motion, beta, releases); round++) motion = planAt(roughly, slower, releases, null)
  const throws = throwsOf(motion, beta, roughly.spots)
  if (throws.some(Boolean)) motion = planAt(route = { ...roughly, throws }, slower, releases, motion)
  if (Object.keys(shapes).length) {
    route = { ...route, spots: settleOnShapes(roughly.spots, stancesOf(beta), shapes, motion) }
    motion = planAt(route, slower, releases, motion)
  }
  for (let round = 0; round < MOTION.slowerRounds; round++) {
    const over = motion.moves.map((move, i) => throws[i] ? 0 : topSpeed(motion, move) / MOTION.fastestCmPerSecond)
    if (over.every(ratio => ratio <= 1)) break
    over.forEach((ratio, i) => { if (ratio > 1) slower[i] *= Math.min(MOTION.slowerMost, ratio * 1.2) })
    motion = planAt(route, slower, releases, motion)
  }
  return motion
}

/** What does not change with the timing: the spots, a first guess at each rest, and the wall */
interface Route { beta: Beta; rests: Rest[]; spots: Record<Limb, Spot | null>[]; planes: Plane[]; climber: Climber; strength: number; throws: (Throw | null)[] }

const stancesOf = ({ start, steps }: Beta): Contacts[] => [start, ...steps.map(step => step.stance)]

function routeOf(beta: Beta, climber: Climber, panels: GenPanel[], strength: number): Route {
  const stances = stancesOf(beta), rests = hipPath(stances, [null, ...beta.steps.map(step => step.limb)], climber, viewsOf(panels))
  const planes = panels.length ? panels.map(sheetOf) : [...new Map(stances.flatMap(stance => LIMBS.map(limb => stance[limb])).filter(isOnWall).map(hold => [hold.id, planeOf(hold)])).values()]
  return { beta, rests, planes, climber, strength, throws: beta.steps.map(() => null), spots: spotsAt(stances, rests, planes, climber) }
}

const leftBehind = ({ from, to }: Move, step: BetaStep) => LIMBS.filter(limb => limb !== step.limb && from.limbs[limb].held && !to.limbs[limb].held)

/** The jumps that hold nothing on their way, as the climb was planned without gravity */
function throwsOf(motion: Motion, { steps }: Beta, spots: Record<Limb, Spot | null>[]): (Throw | null)[] {
  return motion.moves.map((move, i) => {
    const left = leftBehind(move, steps[i]), stays = LIMBS.some(limb => limb !== steps[i].limb && move.to.limbs[limb].held)
    if (!steps[i].dynamic || !left.length || stays) return null
    const hipsAt = (at: number) => bodyAt(motion, at).trunk.pelvis.at
    return throwOf(spots[i], left, [hipsAt(move.startsAt), hipsAt(move.release), hipsAt(move.land)], motion.climber)
  })
}

/** Brings forward the moment a jump lets go to where a limb it leaves behind first runs out of reach. Whether any had to. */
function releaseSooner(motion: Motion, { steps }: Beta, releases: number[]): boolean {
  let any = false
  motion.moves.forEach((move, i) => {
    const { lift, land, release } = move, left = steps[i].dynamic ? leftBehind(move, steps[i]) : []
    const grid = MOTION.sampleSeconds, first = Array.from({ length: Math.round((release - lift) / grid) }, (_, k) => lift + k * grid).find(at => left.some(limb => outOfReach(motion, limb, at) > MOTION.outOfReachCm))
    if (first === undefined) return
    const share = Math.max(grid, first - lift) / (land - lift)
    if (share > releases[i] - 1e-6) return
    releases[i] = share
    any = true
  })
  return any
}

/** The fastest any joint goes while a limb is off, in cm a second */
function topSpeed(motion: Motion, { lift, land }: StepTimes): number {
  const dt = 1 / 60
  let top = 0, before = limbsAt(motion, lift)
  for (let now = lift + dt; now <= land + dt; now += dt) {
    const limbs = limbsAt(motion, now)
    for (const limb of LIMBS) top = Math.max(top, distance(before[limb].joint, limbs[limb].joint) / dt, distance(before[limb].end, limbs[limb].end) / dt)
    before = limbs
  }
  return top
}

/** `before` is the same climb at an earlier timing, to start the solver from */
function planAt({ beta: { steps, cruxIndex }, rests, spots, planes, climber, strength, throws }: Route, slower: number[], releases: number[], before: Motion | null): Motion {
  const times = timesOf(steps, spots, cruxIndex, slower, releases, throws.map(thrown => thrown && thrown.airSeconds)), tracks = tracksOf(steps, spots, times)
  const last = times[times.length - 1], seconds = last.startsAt + last.seconds, dt = MOTION.sampleSeconds

  const stepAt = (now: number) => Math.max(0, times.map(time => time.startsAt <= now + 1e-6).lastIndexOf(true))
  const moments: Moment[] = [], guess: number[][] = []
  const easedAt = (now: number, i: number) => ease((now - times[i].startsAt) / times[i].seconds)
  const facingAt = (now: number, i: number) => { const a = rests[i].body.turnDeg, b = rests[i + 1].body.turnDeg; return radians(a + (b - a) * easedAt(now, i)) }
  for (let k = 0; k <= Math.round(seconds / dt); k++) {
    const now = k * dt, i = stepAt(now), { startsAt, lift } = times[i], phases = byLimb(limb => phaseAt(tracks[limb], now))
    const thrown = throws[i] && now <= times[i].land + 1e-6 ? thrownPast(throws[i], times[i], now) : null
    const dangling = phases.LF.kind === 'free' && phases.RF.kind === 'free'
    const flying = steps[i].dynamic && now > lift && now < times[i].land, stands = phases.LF.kind === 'on' || phases.RF.kind === 'on'
    moments.push({ weight: stands && !flying ? weightSense(supportsAt(tracks, now)) : null, phases, seconds: now, planes, facing: facingAt(now, i), pushCm: pushAt(steps, spots, times, strength, now), thrownCm: thrown && thrown[1], dangling, swing: dangling && steps[i].dynamic && now >= times[i].land ? swingAfter(rests[i].body.pelvis, rests[i + 1].body.pelvis, times[i], now, climber) : null })
    if (before) {
      const posture = postureAt(before, before.moves[i].startsAt + (now - startsAt) / times[i].seconds * before.moves[i].seconds).slice(0, DOFS)
      guess.push(thrown ? [...thrown, ...posture.slice(3)] : posture)
      continue
    }
    const way = easedAt(now, i), a = rests[i].body, b = rests[i + 1].body
    guess.push(freshPosture(mix(a.pelvis, b.pelvis, way), a.leanDeg + (b.leanDeg - a.leanDeg) * way))
  }
  const jumping = (k: number) => { const i = stepAt(k * dt); return steps[i].dynamic && k * dt < times[i].land + dt / 2 }
  const falls = fallsAfter(tracks, moments.length).map((falling, k) => falling && throws[stepAt(k * dt)] !== null)
  const postures = solvePostures(moments, guess, jumping, falls, climber).map((posture, k) => [...posture, moments[k].facing])

  const on = (i: number) => ({ limbs: byLimb(limb => ({ held: spots[i][limb] !== null })) })
  const motion: Motion = {
    moves: times.map((time, i) => ({ ...time, from: on(i), to: on(i + 1) })),
    handHolds: handHoldsFrom(steps), seconds, climber, tracks, postures, falls, planes, free: { LH: [], RH: [], LF: [], RF: [] }, clearing: { LH: [], RH: [], LF: [], RF: [] }, aside: { LH: [], RH: [], LF: [], RF: [] },
  }
  for (const limb of LIMBS) motion.free[limb] = freePathsOf(limb, motion)
  for (const limb of GIVES_WAY) motion.aside[limb] = asideOf(limb, seconds, now => limbsAt(motion, now), climber)
  return { ...motion, clearing: byLimb(limb => clearingOf(limb, seconds, now => limbsAt(motion, now)[limb], planes)) }
}

/** How far the hips are thrown past hanging still. They fall through the bottom of the swing as fast as they started far from it, and it dies away. */
function swingAfter(from: Vec3, to: Vec3, { land }: StepTimes, now: number, climber: Climber): Vec3 {
  const { damping, carried, mostCmPerSecond } = MOTION.dangle, rate = pendulumRate(climber), since = now - land
  const speed = sub(to, from).map(way => clamp(way * rate * carried, -mostCmPerSecond, mostCmPerSecond))
  const share = Math.exp(-damping * rate * since) * Math.sin(rate * since) / rate
  return [speed[0] * share, 0, speed[2] * share]
}

/** Free paths run on through the reach that ends them, which blends out of them */
function freePathsOf(limb: Limb, motion: Motion): FreePath[] {
  const track = motion.tracks[limb]
  return track.flatMap((phase, i) => {
    if (phase.kind !== 'free') return []
    const until = track[i + 1]?.endsAt ?? phase.endsAt, before = track[i - 1]
    const starts = before ? limbsAt(motion, phase.startsAt)[limb].end : null
    const other = limb === 'LF' ? 'RF' : 'LF'
    return [freePath(limb, starts, phase.startsAt, until, now => bodyAt(motion, now).trunk, (end, now) => rawJoint(motion, limb, end, now), now => phaseAt(motion.tracks[other], now).kind === 'on', motion.planes, motion.climber)]
  })
}

function handHoldsFrom(steps: BetaStep[]): GenHold[] {
  const holds: GenHold[] = []
  let next = steps[steps.length - 1].stance.LH
  for (let i = steps.length - 1; i >= 0; i--) {
    const { limb, to } = steps[i]
    if (isHand(limb) && isHold(to)) next = to
    holds.unshift(next)
  }
  return holds
}
