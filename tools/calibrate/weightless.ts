/**
 * What makes the climber look weightless (ADR-034, ADR-035): hips above the lower hand that holds, jumps that do not fall as gravity has it or whose hips leave slower
 * than a body thrown that high would have to, and hips that glide like an elevator: how hard they speed up or slow down as a share
 * of gravity, how far they sink after a catch, and how much of a rise is done before the limb lifts,
 * and what a hand still carries as it lifts.
 * The speed needed is for a free rise, so it is an upper bound: a hand can still pull.
 *
 * Data: real-wall.json. Run: tools/calibrate/run.sh weightless    (TURNS=0,35,-35 GRADES=3,4,5 SEEDS=1,2,3,4 BETAS=betas.json)
 */
import { frameAt } from '../../packages/route-gen/src/index'
import { BALANCE } from '../../packages/route-gen/src/config/balance'
import { MOTION } from '../../packages/route-gen/src/config/motion'
import { add, distance, mix } from '../../packages/route-gen/src/geometry'
import { heightOver, linksOf } from '../../packages/route-gen/src/motion/body'
import { balanceOf, supportOf, weightOf } from '../../packages/route-gen/src/motion/balance'
import { bodyAt } from '../../packages/route-gen/src/motion/frameAt'
import { phaseAt } from '../../packages/route-gen/src/motion/timeline'
import { LIMBS, type Limb } from '../../packages/route-gen/src/beta/types'
import type { Motion, Vec3 } from '../../packages/route-gen/src/index'
import { median, numbers, realClimbs } from './realClimbs'

/** Places around where the weight is, in cm, to tell whether the body could have been held without a hand */
const NEARBY = [-30, -20, -10, 0, 10, 20, 30].flatMap(x => [-30, -20, -10, 0, 10, 20, 30].flatMap(y => [-20, -10, 0, 10].map(z => [x, y, z] as const)))
const HELD_CM = 1
/** How tiring the leaving hand is: a tenth of the body on it is as bad as being a centimetre off balance */
const SPARED = 100

/** The least a hand has to carry as it lifts, how far off balance the body is without it, and whether it could be held without it from somewhere near */
function leaving(motion: Motion, hand: Limb, at: number): { load: number; missCm: number; canLeave: boolean } {
  const on = LIMBS.flatMap((limb) => { const phase = phaseAt(motion.tracks[limb], at); return phase.kind === 'on' ? [{ limb, support: supportOf(limb, phase.spot) }] : [] })
  const weightAt = weightOf(bodyAt(motion, at).trunk), twist = BALANCE.twist.mostCm
  const { forces } = balanceOf(on.map(({ limb, support }) => limb === hand ? { ...support, effort: SPARED } : support), weightAt, twist)
  const others = on.filter(({ limb }) => limb !== hand).map(({ support }) => support), missCm = balanceOf(others, weightAt, twist).missCm
  /* A body moved over still has to reach every hold it is on, and stay out of the wall */
  const { trunk, limbs } = { trunk: bodyAt(motion, at).trunk, limbs: frameAt(motion, at).limbs }
  const fits = (off: Vec3) => on.every(({ limb }) => distance(add(trunk.roots[limb], off), limbs[limb].end) <= linksOf(limb, motion.climber).max) &&
    heightOver(motion.planes, add(trunk.pelvis.at, off)) >= MOTION.clear.pelvis && heightOver(motion.planes, add(mix(trunk.roots.LH, trunk.roots.RH, .5), off)) >= MOTION.clear.chest
  const canLeave = missCm < HELD_CM || NEARBY.some(off => fits(off) && balanceOf(others, add(weightAt, off), twist).missCm < HELD_CM)
  return { load: Math.hypot(...forces[on.findIndex(({ limb }) => limb === hand)]), missCm, canLeave }
}

const FPS = 20, GRAVITY = 981, STEP = .05, FALL_STEP = .02
/** Rises smaller than this say little about how a body goes up */
const A_RISE_CM = 8

for (const [turn, climbs] of realClimbs(numbers('GRADES', '3,4,5'), numbers('SEEDS', '1,2,3,4'), numbers('TURNS', '0,35,-35'))) {
  const jumps: { rise: number; flight: number; speed: number; needed: number }[] = []
  const strongest = { moves: [] as number[], jumps: [] as number[] }, sinks: number[] = [], falls: number[] = [], doneBeforeLift: number[] = [], lifts: (ReturnType<typeof leaving> & { name: string })[] = []
  let frames = 0, above = 0, highest = 0, steps = 0, seconds = 0
  for (const { name, solved, motion } of climbs) {
    steps += solved.steps.length
    seconds += motion.seconds
    for (let k = 0; k / FPS < motion.seconds; k++) {
      const { limbs, pelvis } = frameAt(motion, k / FPS), holding = [limbs.LH, limbs.RH].filter(({ state }) => state === 'on').map(({ end }) => end[1])
      if (!holding.length) continue
      const over = pelvis.at[1] - Math.min(...holding)
      frames++
      above += Number(over > 0)
      highest = Math.max(highest, over)
    }
    solved.steps.forEach(({ limb, dynamic }, i) => {
      const { startsAt, seconds: lasts, lift, land, release } = motion.moves[i], ends = startsAt + lasts
      const hipsAt = (at: number) => frameAt(motion, Math.min(motion.seconds, Math.max(0, at))).pelvis.at[1]
      strongest[dynamic ? 'jumps' : 'moves'].push(Math.max(...Array.from({ length: Math.floor(lasts / STEP) }, (_, k) => {
        const at = startsAt + k * STEP
        return Math.abs(hipsAt(at + STEP) - 2 * hipsAt(at) + hipsAt(at - STEP)) / STEP ** 2 / GRAVITY
      })))
      if (!dynamic) {
        if ((limb === 'LH' || limb === 'RH') && phaseAt(motion.tracks[limb], lift).kind === 'on') lifts.push({ name: `${name} step ${i} ${limb}`, ...leaving(motion, limb, lift) })
        const rise = hipsAt(ends) - hipsAt(startsAt)
        sinks.push(Math.max(...Array.from({ length: 11 }, (_, k) => hipsAt(land + (ends - land) * k / 10))) - hipsAt(ends))
        if (rise >= A_RISE_CM) doneBeforeLift.push((hipsAt(lift) - hipsAt(startsAt)) / rise)
        return
      }
      /* Between letting go and the catch, away from both ends */
      for (let at = release + 2 * FALL_STEP; at < land - 2 * FALL_STEP; at += FALL_STEP) {
        if (LIMBS.some(limb => phaseAt(motion.tracks[limb], at).kind === 'on')) continue
        falls.push(Math.abs((hipsAt(at + FALL_STEP) - 2 * hipsAt(at) + hipsAt(at - FALL_STEP)) / FALL_STEP ** 2 + GRAVITY) / GRAVITY)
      }
      const rise = Math.max(...Array.from({ length: 21 }, (_, k) => hipsAt(lift + (land - lift) * k / 20))) - hipsAt(lift)
      jumps.push({ rise, flight: land - release, speed: (hipsAt(release + .02) - hipsAt(release - .02)) / .04, needed: Math.sqrt(2 * GRAVITY * Math.max(0, rise)) })
    })
  }
  const round = (values: number[]) => Number(median(values)?.toFixed(2) ?? 0)
  const middle = (key: keyof (typeof jumps)[number]) => Number(median(jumps.map(jump => jump[key]))?.toFixed(2) ?? 0)
  if (process.env.LIST) for (const lift of lifts.filter(({ canLeave, load }) => canLeave && load > .1)) console.log(lift.name, lift.load.toFixed(2), lift.missCm.toFixed(1))
  console.log(JSON.stringify({
    turn, climbs: climbs.length, frames, hipsAboveLowerHoldingHand: `${(above / frames * 100).toFixed(1)}%`, highestCm: Math.round(highest), secondsAStep: Number((seconds / steps).toFixed(2)),
    jumps: jumps.length, medianHipRiseCm: middle('rise'), medianFlightSeconds: middle('flight'), medianSpeedAtRelease: middle('speed'), medianSpeedNeeded: middle('needed'),
    medianStrongestPushOfGravity: { moves: round(strongest.moves), jumps: round(strongest.jumps) }, medianSinkAfterCatchCm: round(sinks), medianRiseDoneBeforeLift: round(doneBeforeLift),
    fallsMeasured: falls.length, furthestFromGravity: falls.length ? Number(Math.max(...falls).toFixed(3)) : null,
    handLifts: lifts.length, couldLeave: lifts.filter(({ canLeave }) => canLeave).length, couldLeaveButOver10Percent: lifts.filter(({ canLeave, load }) => canLeave && load > .1).length, freeable: lifts.filter(({ canLeave, missCm }) => canLeave && missCm > HELD_CM).length, over10Percent: lifts.filter(({ load }) => load > .1).length, meanMissCm: Number((lifts.reduce((sum, { missCm }) => sum + missCm, 0) / lifts.length).toFixed(1)),
  }))
}
