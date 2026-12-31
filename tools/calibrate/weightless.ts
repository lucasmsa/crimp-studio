/**
 * What makes the climber look weightless (ADR-034, ADR-035): hips above the lower hand that holds, jumps whose hips leave slower
 * than a body thrown that high would have to, and hips that glide like an elevator: how hard they speed up or slow down as a share
 * of gravity, how far they sink after a catch, and how much of a rise is done before the limb lifts.
 * The speed needed is for a free rise, so it is an upper bound: a hand can still pull.
 *
 * Data: real-wall.json. Run: tools/calibrate/run.sh weightless    (TURNS=0,35,-35 GRADES=3,4,5 SEEDS=1,2,3,4 BETAS=betas.json)
 */
import { frameAt } from '../../packages/route-gen/src/index'
import { median, numbers, realClimbs } from './realClimbs'

const FPS = 20, GRAVITY = 981, STEP = .05
/** Rises smaller than this say little about how a body goes up */
const A_RISE_CM = 8

for (const [turn, climbs] of realClimbs(numbers('GRADES', '3,4,5'), numbers('SEEDS', '1,2,3,4'), numbers('TURNS', '0,35,-35'))) {
  const jumps: { rise: number; flight: number; speed: number; needed: number }[] = []
  const strongest = { moves: [] as number[], jumps: [] as number[] }, sinks: number[] = [], doneBeforeLift: number[] = []
  let frames = 0, above = 0, highest = 0, steps = 0, seconds = 0
  for (const { solved, motion } of climbs) {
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
    solved.steps.forEach(({ dynamic }, i) => {
      const { startsAt, seconds: lasts, lift, land } = motion.moves[i], ends = startsAt + lasts
      const hipsAt = (at: number) => frameAt(motion, Math.min(motion.seconds, Math.max(0, at))).pelvis.at[1]
      strongest[dynamic ? 'jumps' : 'moves'].push(Math.max(...Array.from({ length: Math.floor(lasts / STEP) }, (_, k) => {
        const at = startsAt + k * STEP
        return Math.abs(hipsAt(at + STEP) - 2 * hipsAt(at) + hipsAt(at - STEP)) / STEP ** 2 / GRAVITY
      })))
      if (!dynamic) {
        const rise = hipsAt(ends) - hipsAt(startsAt)
        sinks.push(Math.max(...Array.from({ length: 11 }, (_, k) => hipsAt(land + (ends - land) * k / 10))) - hipsAt(ends))
        if (rise >= A_RISE_CM) doneBeforeLift.push((hipsAt(lift) - hipsAt(startsAt)) / rise)
        return
      }
      const rise = Math.max(...Array.from({ length: 21 }, (_, k) => hipsAt(lift + (land - lift) * k / 20))) - hipsAt(lift)
      jumps.push({ rise, flight: land - lift, speed: (hipsAt(lift + .02) - hipsAt(lift - .02)) / .04, needed: Math.sqrt(2 * GRAVITY * Math.max(0, rise)) })
    })
  }
  const round = (values: number[]) => Number(median(values)?.toFixed(2) ?? 0)
  const middle = (key: keyof (typeof jumps)[number]) => Number(median(jumps.map(jump => jump[key]))?.toFixed(2) ?? 0)
  console.log(JSON.stringify({
    turn, climbs: climbs.length, frames, hipsAboveLowerHoldingHand: `${(above / frames * 100).toFixed(1)}%`, highestCm: Math.round(highest), secondsAStep: Number((seconds / steps).toFixed(2)),
    jumps: jumps.length, medianHipRiseCm: middle('rise'), medianFlightSeconds: middle('flight'), medianSpeedAtLift: middle('speed'), medianSpeedNeeded: middle('needed'),
    medianStrongestPushOfGravity: { moves: round(strongest.moves), jumps: round(strongest.jumps) }, medianSinkAfterCatchCm: round(sinks), medianRiseDoneBeforeLift: round(doneBeforeLift),
  }))
}
