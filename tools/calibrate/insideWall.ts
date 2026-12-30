/**
 * How often and how deep the climber goes inside the wall's real panels over whole climbs, V2 to V5 at seeds 1 and 2
 * (ADR-034): the joints alone, then the whole body, as spheres of an estimated radius along the bones. The second panel
 * of the wall is set to each angle in turn: 35 is an inside corner, -35 an outside one.
 *
 * Data: real-wall.json. Run: tools/calibrate/run.sh insideWall    (TURNS=0,35,-35 for other angles)
 */
import fs from 'node:fs'
import path from 'node:path'
import { frameAt, generateSolved, planMotion, type GenPanel, type Vec3 } from '../../packages/route-gen/src/index'
import { cross, dot, mix, sub, unit } from '../../packages/route-gen/src/geometry'
import { freeSlots } from '../../apps/web/src/pages/problems/utils/freeSlots'
import { toGenWall } from '../../apps/web/src/pages/problems/utils/toGenWall'
import { CLIMBER, DATA } from './moonboardProblems'

const FPS = 15, COUNTS_FROM_CM = 1
/** Modelled, in cm */
const RADIUS = { thigh: 6, shin: 4, upperArm: 4, forearm: 3, trunk: 9 }
const alongBone = (name: string, from: Vec3, to: Vec3, radius: number) => Array.from({ length: 9 }, (_, i) => ({ name, at: mix(from, to, i / 8), radius }))

/** How far off a panel's front a point is, where it is in front of or behind that panel as seen from the front */
function offPanel({ outline }: GenPanel) {
  const facing = unit(cross(sub(outline[1], outline[0]), sub(outline[2], outline[0]))), normal = facing[2] < 0 ? sub([0, 0, 0], facing) : facing
  return (at: Vec3) => {
    const sides = outline.map((a, i) => { const b = outline[(i + 1) % outline.length]; return (b[0] - a[0]) * (at[1] - a[1]) - (b[1] - a[1]) * (at[0] - a[0]) })
    return sides.every(side => side >= 0) || sides.every(side => side <= 0) ? dot(sub(at, outline[0]), normal) : Infinity
  }
}

const { wall: saved } = JSON.parse(fs.readFileSync(path.join(DATA, 'real-wall.json'), 'utf8'))
const second = Object.values(saved.faces.byId as Record<string, { parentId: string | null; angle: number }>).find(({ parentId }) => parentId)!
for (const turn of (process.env.TURNS ?? '0,35,-35').split(',').map(Number)) {
  second.angle = turn
  const wall = toGenWall(saved), slots = freeSlots(saved), panels = (wall.panels ?? []).map(offPanel)
  const inside: Record<string, number> = {}
  let climbs = 0, frames = 0, bad = 0, badBody = 0, deepest = 0, deepestBody = 0
  for (const targetGrade of [2, 3, 4, 5]) for (const seed of [1, 2]) {
    const result = generateSolved({ wall, slots, climber: CLIMBER, targetGrade, seed })
    if (!result.ok) continue
    const motion = planMotion(result.candidates[0], CLIMBER, {}, wall.panels)
    climbs++
    for (let k = 0; k / FPS < motion.seconds; k++) {
      const { limbs, pelvis, head } = frameAt(motion, k / FPS)
      const joints: [string, Vec3][] = [['pelvis', pelvis.at], ['head', head], ...Object.entries(limbs).flatMap(([limb, { root, joint, end }]): [string, Vec3][] => [[`${limb} root`, root], [`${limb} joint`, joint], [`${limb} end`, end]])]
      const body = [{ name: 'pelvis', at: pelvis.at, radius: RADIUS.trunk }, { name: 'head', at: head, radius: RADIUS.trunk }, ...Object.entries(limbs).flatMap(([limb, { root, joint, end }]) => {
        const isLeg = limb.endsWith('F'), short = mix(joint, end, .8)
        return [...alongBone(`${limb} upper`, root, joint, isLeg ? RADIUS.thigh : RADIUS.upperArm), ...alongBone(`${limb} lower`, joint, short, isLeg ? RADIUS.shin : RADIUS.forearm)]
      })]
      const depthOf = (at: Vec3) => -Math.min(...panels.map(off => off(at)))
      let deep = 0, deepBody = 0
      for (const [name, at] of joints) {
        const depth = depthOf(at)
        if (depth > COUNTS_FROM_CM) inside[name] = (inside[name] ?? 0) + 1
        deep = Math.max(deep, depth)
      }
      for (const { name, at, radius } of body) {
        const depth = radius + depthOf(at)
        if (depth > COUNTS_FROM_CM && depth > deepBody) inside[`body: ${name}`] = (inside[`body: ${name}`] ?? 0) + 1
        deepBody = Math.max(deepBody, depth)
      }
      frames++
      badBody += Number(deepBody > COUNTS_FROM_CM)
      deepestBody = Math.max(deepestBody, deepBody)
      bad += Number(deep > COUNTS_FROM_CM)
      deepest = Math.max(deepest, deep)
    }
  }
  const share = (count: number) => `${count} (${(count / frames * 100).toFixed(1)}%)`
  console.log(JSON.stringify({ turn, climbs, frames, joints: share(bad), deepestCm: Math.round(deepest), body: share(badBody), deepestBodyCm: Math.round(deepestBody), where: inside }))
}
