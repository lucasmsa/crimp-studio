/**
 * How often and how deep a joint of the climber goes inside the wall's real panels over whole climbs, V2 to V5 at seeds
 * 1 and 2 (ADR-033). The flat real wall gives none, so it needs a wall with panels turned to the side as well.
 *
 * Data: real-wall.json, and turned-wall.json, the same wall with its second panel at 35 degrees.
 * Run: tools/calibrate/run.sh insideWall    (WALLS=a.json,b.json for other walls in data/)
 */
import fs from 'node:fs'
import path from 'node:path'
import { frameAt, generateSolved, planMotion, type GenPanel, type Vec3 } from '../../packages/route-gen/src/index'
import { cross, dot, sub, unit } from '../../packages/route-gen/src/geometry'
import { freeSlots } from '../../apps/web/src/pages/problems/utils/freeSlots'
import { toGenWall } from '../../apps/web/src/pages/problems/utils/toGenWall'
import { CLIMBER, DATA } from './moonboardProblems'

const FPS = 15, COUNTS_FROM_CM = 1

/** How far off a panel's front a point is, where it is in front of or behind that panel as seen from the front */
function offPanel({ outline }: GenPanel) {
  const facing = unit(cross(sub(outline[1], outline[0]), sub(outline[2], outline[0]))), normal = facing[2] < 0 ? sub([0, 0, 0], facing) : facing
  return (at: Vec3) => {
    const sides = outline.map((a, i) => { const b = outline[(i + 1) % outline.length]; return (b[0] - a[0]) * (at[1] - a[1]) - (b[1] - a[1]) * (at[0] - a[0]) })
    return sides.every(side => side >= 0) || sides.every(side => side <= 0) ? dot(sub(at, outline[0]), normal) : Infinity
  }
}

for (const file of (process.env.WALLS ?? 'real-wall.json,turned-wall.json').split(',')) {
  const { wall: saved } = JSON.parse(fs.readFileSync(path.join(DATA, file), 'utf8'))
  const wall = toGenWall(saved), slots = freeSlots(saved), panels = (wall.panels ?? []).map(offPanel)
  const inside: Record<string, number> = {}
  let climbs = 0, frames = 0, bad = 0, deepest = 0
  for (const targetGrade of [2, 3, 4, 5]) for (const seed of [1, 2]) {
    const result = generateSolved({ wall, slots, climber: CLIMBER, targetGrade, seed })
    if (!result.ok) continue
    const motion = planMotion(result.candidates[0], CLIMBER)
    climbs++
    for (let k = 0; k / FPS < motion.seconds; k++) {
      const { limbs, pelvis, head } = frameAt(motion, k / FPS)
      const joints: [string, Vec3][] = [['pelvis', pelvis.at], ['head', head], ...Object.entries(limbs).flatMap(([limb, { root, joint, end }]): [string, Vec3][] => [[`${limb} root`, root], [`${limb} joint`, joint], [`${limb} end`, end]])]
      let deep = 0
      for (const [name, at] of joints) {
        const depth = -Math.min(...panels.map(off => off(at)))
        if (depth > COUNTS_FROM_CM) inside[name] = (inside[name] ?? 0) + 1
        deep = Math.max(deep, depth)
      }
      frames++
      bad += Number(deep > COUNTS_FROM_CM)
      deepest = Math.max(deepest, deep)
    }
  }
  console.log(JSON.stringify({ wall: file, climbs, frames, inside: `${bad} (${(bad / frames * 100).toFixed(1)}%)`, deepestCm: Math.round(deepest), joints: inside }))
}
