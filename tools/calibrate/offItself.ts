/**
 * How often the climber goes through himself over whole climbs (ADR-034): two parts of the body, as capsules of an estimated
 * radius, that overlap by over 2 cm. Also how far any joint goes in a sixtieth of a second, since a body pushed apart can jerk.
 *
 * Data: real-wall.json. Run: tools/calibrate/run.sh offItself    (TURNS=0,35,-35 GRADES=2,3,4,5 SEEDS=1,2,3,4 BETAS=betas.json LIST=1)
 */
import { frameAt, type Frame, type Vec3 } from '../../packages/route-gen/src/index'
import { add, clamp, distance, dot, mix, sub, unit } from '../../packages/route-gen/src/geometry'
import { numbers, realClimbs } from './realClimbs'

const FPS = 10, COUNTS_FROM_CM = 2, JERK_CM = 8
/** Modelled, in cm */
const RADIUS = { thigh: 6, shin: 4, 'upper arm': 4, forearm: 3, trunk: 10 }
interface Part { name: string; from: Vec3; to: Vec3; radius: number }

/** The ends that sit inside the next part, a thigh in the hips and an arm in the shoulder, are left out */
function partsOf({ limbs, pelvis }: Frame): Part[] {
  const neck = mix(limbs.LH.root, limbs.RH.root, .5), part = (name: string, kind: keyof typeof RADIUS, from: Vec3, to: Vec3) => ({ name, from, to, radius: RADIUS[kind] })
  return [part('trunk', 'trunk', add(pelvis.at, unit(sub(neck, pelvis.at)), 6), add(neck, unit(sub(pelvis.at, neck)), 6)), ...(['L', 'R'] as const).flatMap((side) => {
    const leg = limbs[`${side}F`], arm = limbs[`${side}H`]
    return [
      part(`${side} thigh`, 'thigh', mix(leg.root, leg.joint, .35), leg.joint), part(`${side} shin`, 'shin', leg.joint, leg.end),
      part(`${side} upper arm`, 'upper arm', mix(arm.root, arm.joint, .4), arm.joint), part(`${side} forearm`, 'forearm', arm.joint, arm.end),
    ]
  })]
}

const isArm = (name: string) => name.endsWith('arm')
/** Parts of one limb, and an upper arm and the trunk, always touch */
const areJoined = (a: Part, b: Part) => a.name[0] === b.name[0] && isArm(a.name) === isArm(b.name) || a.name === 'trunk' && b.name.endsWith('upper arm')

function apart(a: Part, b: Part): number {
  const along = sub(b.to, b.from), length = Math.max(1e-6, dot(along, along))
  return Math.min(...Array.from({ length: 11 }, (_, i) => {
    const at = mix(a.from, a.to, i / 10)
    return distance(at, add(b.from, along, clamp(dot(sub(at, b.from), along) / length, 0, 1)))
  }))
}

for (const [turn, climbs] of realClimbs(numbers('GRADES', '2,3,4,5'), numbers('SEEDS', '1,2,3,4'), numbers('TURNS', '0'))) {
  const pairs: Record<string, { frames: number; deepest: number }> = {}, worst: string[] = []
  let frames = 0, through = 0, jerks = 0, sixtieths = 0, furthest = 0
  for (const { name, motion } of climbs) {
    for (let k = 0; k / FPS < motion.seconds; k++) {
      const frame = frameAt(motion, k / FPS), parts = partsOf(frame)
      let deepest = 0, deepestPair = ''
      parts.forEach((a, i) => parts.slice(i + 1).forEach((b) => {
        if (areJoined(a, b)) return
        const over = a.radius + b.radius - apart(a, b), pair = `${a.name} x ${b.name}`
        if (over <= COUNTS_FROM_CM) return
        pairs[pair] ??= { frames: 0, deepest: 0 }
        pairs[pair].frames++
        pairs[pair].deepest = Math.max(pairs[pair].deepest, over)
        if (over > deepest) { deepest = over; deepestPair = pair }
      }))
      frames++
      through += Number(deepest > 0)
      if (deepest > 0) worst.push(`${name} at ${(k / FPS).toFixed(1)} s, step ${frame.step} (${Object.entries(frame.limbs).map(([limb, { state }]) => `${limb} ${state}`).join(', ')}): ${deepestPair} by ${deepest.toFixed(0)}`)
    }
    let before = frameAt(motion, 0)
    for (let k = 1; k / 60 < motion.seconds; k++) {
      const now = frameAt(motion, k / 60)
      const far = Math.max(...(['LH', 'RH', 'LF', 'RF'] as const).flatMap(limb => (['root', 'joint', 'end'] as const).map(joint => distance(before.limbs[limb][joint], now.limbs[limb][joint]))))
      sixtieths++
      jerks += Number(far > JERK_CM)
      furthest = Math.max(furthest, far)
      before = now
    }
  }
  const share = (count: number) => `${(count / frames * 100).toFixed(1)}%`
  console.log(JSON.stringify({
    turn, climbs: climbs.length, frames, throughItself: share(through), jerks: `${jerks} of ${sixtieths}`, furthestCm: Number(furthest.toFixed(1)),
    pairs: Object.fromEntries(Object.entries(pairs).sort(([, a], [, b]) => b.frames - a.frames).slice(0, 12).map(([pair, { frames: count, deepest }]) => [pair, `${share(count)}, up to ${deepest.toFixed(0)} cm`])),
  }, null, 1))
  if (process.env.LIST) console.log(worst.join('\n'))
}
