import { describe, expect, it } from 'vitest'
import { LIMBS } from '../beta/types'
import { generateSolved } from '../generate'
import { add, distance, mix, sub, unit } from '../geometry'
import { frameAt, type Frame } from '../motion/frameAt'
import { planMotion } from '../motion/planMotion'
import type { Vec3 } from '../types'
import { CLIMBER, gridWall } from './fixtures'

interface Part { name: string; along: Vec3[]; radius: number }
const COUNTS_FROM_CM = 2

/** The body as spheres along its bones, worked out apart from the code under test. The ends inside the hips and shoulders are left out. */
function partsOf({ limbs, pelvis }: Frame): Part[] {
  const along = (from: Vec3, to: Vec3) => Array.from({ length: 13 }, (_, i) => mix(from, to, i / 12))
  const neck = mix(limbs.LH.root, limbs.RH.root, .5), up = unit(sub(neck, pelvis.at))
  return [{ name: 'trunk', along: along(add(pelvis.at, up, 6), add(neck, up, -6)), radius: 10 }, ...LIMBS.flatMap((limb) => {
    const { root, joint, end } = limbs[limb], isLeg = limb.endsWith('F')
    return [{ name: `${limb} upper`, along: along(mix(root, joint, isLeg ? .35 : .4), joint), radius: isLeg ? 6 : 4 }, { name: `${limb} lower`, along: along(joint, end), radius: isLeg ? 4 : 3 }]
  })]
}

const areJoined = (a: Part, b: Part) => a.name.slice(0, 2) === b.name.slice(0, 2) || a.name === 'trunk' && /H upper/.test(b.name)

function overlaps(frame: Frame): string[] {
  const parts = partsOf(frame)
  return parts.flatMap((a, i) => parts.slice(i + 1).flatMap((b) => {
    if (areJoined(a, b)) return []
    const deep = a.radius + b.radius - Math.min(...a.along.flatMap(p => b.along.map(q => distance(p, q))))
    return deep > COUNTS_FROM_CM ? [`${a.name} x ${b.name}`] : []
  }))
}

describe('the body stays off itself (ADR-034)', { timeout: 120_000 }, () => {
  it('has two parts over 2 cm into each other in at most 0.5% of frames', () => {
    const count: Record<string, number> = {}
    let frames = 0, bad = 0
    for (const targetGrade of [2, 4]) for (const seed of [1, 2, 3, 4]) {
      const result = generateSolved({ wall: gridWall({ spacingCm: 32, rows: 12, cols: 10 }), climber: CLIMBER, targetGrade, seed })
      if (!result.ok) continue
      const motion = planMotion(result.candidates[0], CLIMBER)
      for (let at = 0; at < motion.seconds; at += .1) {
        const found = overlaps(frameAt(motion, at))
        frames++
        bad += Number(found.length > 0)
        for (const pair of found) count[pair] = (count[pair] ?? 0) + 1
      }
    }

    expect(bad / frames, `${bad} of ${frames} frames: ${JSON.stringify(count)}`).toBeLessThanOrEqual(.005)
  })
})
