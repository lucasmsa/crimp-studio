import { MOTION } from '../config/motion'
import { LIMBS, type BetaStep, type Contacts, type Limb } from '../beta/types'
import { clamp, ease, mix, sub } from '../geometry'
import type { Climber, GenHold, Vec3 } from '../types'
import { isHand, isHold, planeOf, type Plane } from './body'
import { freePath, type FreePath } from './freeLimbs'
import { bodyAt, limbsAt } from './frameAt'
import { hipPath } from './hipPath'
import { byLimb } from './posture'
import { freshPosture, type Moment } from './residuals'
import { pendulumRate, solvePostures } from './solvePostures'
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
  /** One posture every MOTION.sampleSeconds */
  postures: number[][]
  planes: Plane[]
  /** The paths of the limbs while they are free, in order */
  free: Record<Limb, FreePath[]>
}

/** Turns a solved beta into one continuous climb */
export function planMotion({ start, steps, cruxIndex }: Beta, climber: Climber): Motion {
  const stances = [start, ...steps.map(step => step.stance)]
  const rests = hipPath(stances, [null, ...steps.map(step => step.limb)], climber)
  const planes = [...new Map(stances.flatMap(stance => LIMBS.map(limb => stance[limb])).filter(isHold).map(hold => [hold.id, planeOf(hold)])).values()]
  const spots = spotsAt(stances, rests, planes, climber), times = timesOf(steps, spots, cruxIndex), tracks = tracksOf(steps, spots, times)
  const last = times[times.length - 1], seconds = last.startsAt + last.seconds, dt = MOTION.sampleSeconds

  const stepAt = (now: number) => Math.max(0, times.map(time => time.startsAt <= now + 1e-6).lastIndexOf(true))
  const moments: Moment[] = [], guess: number[][] = []
  for (let k = 0; k <= Math.round(seconds / dt); k++) {
    const now = k * dt, i = stepAt(now), { startsAt, lift } = times[i], phases = byLimb(limb => phaseAt(tracks[limb], now))
    const sinkCm = steps[i].dynamic && now < lift ? MOTION.jumpSinkCm * Math.sin(Math.PI * (now - startsAt) / (lift - startsAt)) : 0
    const dangling = phases.LF.kind === 'free' && phases.RF.kind === 'free'
    moments.push({ phases, seconds: now, planes, sinkCm, dangling, swing: dangling && steps[i].dynamic && now >= times[i].land ? swingAfter(rests[i].body.pelvis, rests[i + 1].body.pelvis, times[i], now, climber) : null })
    const way = ease((now - startsAt) / times[i].seconds), a = rests[i].body, b = rests[i + 1].body
    guess.push(freshPosture(mix(a.pelvis, b.pelvis, way), a.leanDeg + (b.leanDeg - a.leanDeg) * way))
  }
  const jumping = (k: number) => { const i = stepAt(k * dt); return steps[i].dynamic && k * dt < times[i].land + dt / 2 }
  const postures = solvePostures(moments, guess, jumping, climber)

  const on = (i: number) => ({ limbs: byLimb(limb => ({ held: spots[i][limb] !== null })) })
  const motion: Motion = {
    moves: times.map((time, i) => ({ ...time, from: on(i), to: on(i + 1) })),
    handHolds: handHoldsFrom(steps), seconds, climber, tracks, postures, planes, free: { LH: [], RH: [], LF: [], RF: [] },
  }
  for (const limb of LIMBS) motion.free[limb] = freePathsOf(limb, motion)
  return motion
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
    return [freePath(limb, starts, phase.startsAt, until, now => bodyAt(motion, now).trunk, now => phaseAt(motion.tracks[other], now).kind === 'on', motion.planes, motion.climber)]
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
