/**
 * What makes the climber look weightless (ADR-034): hips above the lower hand that holds, and jumps whose hips leave slower
 * than a body thrown that high would have to. The speed needed is for a free rise, so it is an upper bound: a hand can still pull.
 *
 * Data: real-wall.json. Run: tools/calibrate/run.sh weightless    (TURNS=0,35,-35 GRADES=3,4,5 SEEDS=1,2,3,4 BETAS=betas.json)
 */
import { frameAt } from '../../packages/route-gen/src/index'
import { median, numbers, realClimbs } from './realClimbs'

const FPS = 20, GRAVITY = 981

for (const [turn, climbs] of realClimbs(numbers('GRADES', '3,4,5'), numbers('SEEDS', '1,2,3,4'), numbers('TURNS', '0,35,-35'))) {
  const jumps: { rise: number; flight: number; speed: number; needed: number }[] = []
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
      if (!dynamic) return
      const { lift, land } = motion.moves[i], hipsAt = (at: number) => frameAt(motion, at).pelvis.at[1]
      const rise = Math.max(...Array.from({ length: 21 }, (_, k) => hipsAt(lift + (land - lift) * k / 20))) - hipsAt(lift)
      jumps.push({ rise, flight: land - lift, speed: (hipsAt(lift + .02) - hipsAt(lift - .02)) / .04, needed: Math.sqrt(2 * GRAVITY * Math.max(0, rise)) })
    })
  }
  const middle = (key: keyof (typeof jumps)[number]) => Number(median(jumps.map(jump => jump[key]))?.toFixed(2) ?? 0)
  console.log(JSON.stringify({
    turn, climbs: climbs.length, frames, hipsAboveLowerHoldingHand: `${(above / frames * 100).toFixed(1)}%`, highestCm: Math.round(highest), secondsAStep: Number((seconds / steps).toFixed(2)),
    jumps: jumps.length, medianHipRiseCm: middle('rise'), medianFlightSeconds: middle('flight'), medianSpeedAtLift: middle('speed'), medianSpeedNeeded: middle('needed'),
  }))
}
