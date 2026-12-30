import { describe, expect, it } from 'vitest'
import { fitPose } from '../beta/skeleton'
import { isHold, LIMBS, type Contacts } from '../beta/types'
import { generateSolved } from '../generate'
import { cross, dot, mix, radians, sub, unit } from '../geometry'
import { frameAt, type Frame } from '../motion/frameAt'
import { planMotion } from '../motion/planMotion'
import type { GenHold, GenPanel, GenWall, Vec3 } from '../types'
import { CLIMBER, gridWall } from './fixtures'

/** A point of a flat wall once the part of it right of `hingeX` is turned about that line, positive to the right */
const turnedAbout = (hingeX: number, turnDeg: number) => ([x, y, z]: Vec3): Vec3 => {
  const t = radians(turnDeg), along = x - hingeX
  return [hingeX + along * Math.cos(t) + z * Math.sin(t), y, z * Math.cos(t) - along * Math.sin(t)]
}
const panel = (left: number, right: number, place: (at: Vec3) => Vec3, turnDeg: number): GenPanel =>
  ({ panelAngleDeg: 0, panelTurnDeg: turnDeg, outline: ([[left, 0, 0], [right, 0, 0], [right, 500, 0], [left, 500, 0]] as Vec3[]).map(place) })

/** Holds a little off their grid, so no two betas are equally good and rounding cannot pick between them */
const uneven = (options: Parameters<typeof gridWall>[0]) => gridWall(options).holds.map((hold, i): GenHold => ({ ...hold, position: [hold.position[0] + (i * 7) % 11 - 5, hold.position[1] + (i * 5) % 7 - 3, 0] }))

/** The usual grid of holds, all of it turned to the side */
function wholeWall(turnDeg: number): GenWall {
  const place = turnedAbout(0, turnDeg)
  return { holds: uneven({}).map(hold => ({ ...hold, position: place(hold.position), panelTurnDeg: turnDeg })), panels: [panel(-50, 450, place, turnDeg)] }
}
/** A narrow wall with everything right of its middle turned, so lines cross the corner: negative makes an inside corner, positive an outside one */
function cornerWall(turnDeg: number): GenWall {
  const hinge = 112, place = turnedAbout(hinge, turnDeg)
  return {
    holds: uneven({ cols: 4, spacingCm: 40 }).map(hold => hold.position[0] > hinge ? { ...hold, position: place(hold.position), panelTurnDeg: turnDeg } : hold),
    panels: [panel(-50, hinge, at => at, 0), panel(hinge, 260, place, turnDeg)],
  }
}

function solvedOn(wall: GenWall, targetGrade: number, seed: number) {
  const result = generateSolved({ wall, climber: CLIMBER, targetGrade, seed })
  if (!result.ok) throw new Error(result.reason)
  return result.candidates[0]
}

/** How far a point is in front of the panel it is over, seen from the front. Worked out apart from the code under test. */
function offPanels(panels: GenPanel[]) {
  const sheets = panels.map(({ outline }) => ({ outline, normal: unit(cross(sub(outline[1], outline[0]), sub(outline[3], outline[0]))) }))
  return (at: Vec3) => Math.min(...sheets.map(({ outline, normal }) => {
    const sides = outline.map((a, i) => { const b = outline[(i + 1) % outline.length]; return (b[0] - a[0]) * (at[1] - a[1]) - (b[1] - a[1]) * (at[0] - a[0]) })
    return sides.every(side => side >= 0) ? dot(sub(at, outline[0]), normal) : Infinity
  }))
}
/** Joints as points, and the rest of the body as spheres along its bones */
function bodyOf({ limbs, pelvis, head }: Frame) {
  const joints: Vec3[] = [pelvis.at, head, ...LIMBS.flatMap(limb => [limbs[limb].root, limbs[limb].joint, limbs[limb].end])]
  const flesh = LIMBS.flatMap(limb => {
    const { root, joint, end } = limbs[limb], [upper, lower] = limb.endsWith('F') ? [6, 4] : [4, 3]
    return Array.from({ length: 9 }, (_, i) => [{ at: mix(root, joint, i / 8), radius: upper }, { at: mix(joint, end, i / 10), radius: lower }]).flat()
  })
  return { joints, flesh: [...flesh, { at: pelvis.at, radius: 9 }, { at: head, radius: 9 }] }
}

describe('panels turned to the side (ADR-034)', { timeout: 120_000 }, () => {
  it('climbs a wall turned as a whole as it climbs the wall unturned', () => {
    for (const seed of [1, 2, 3]) {
      const straight = solvedOn(wholeWall(0), 3, seed), turned = solvedOn(wholeWall(35), 3, seed)
      const moves = (beta: typeof straight) => beta.steps.map(({ limb, to }) => `${limb} ${typeof to === 'string' ? to : isHold(to) ? to.id : 'wall'}`)

      expect(moves(turned)).toEqual(moves(straight))
      expect(turned.grade).toBeCloseTo(straight.grade, 6)
    }
  })

  it('stands square to a panel however far it is turned', () => {
    const place = turnedAbout(0, 35), hold = (id: string, x: number, y: number): GenHold => ({ id, type: 'jug', sizeCm: 10, position: place([x, y, 0]), panelAngleDeg: 0, panelTurnDeg: 35 })
    const stance: Contacts = { LH: hold('a', -20, 180), RH: hold('b', 20, 180), LF: hold('c', -15, 60), RF: hold('d', 15, 60) }
    const { shoulders, pelvis } = fitPose(stance, CLIMBER)!, normal: Vec3 = [Math.sin(radians(35)), 0, Math.cos(radians(35))]

    expect(dot(unit(sub(shoulders.RH, shoulders.LH)), normal)).toBeCloseTo(0)
    expect(dot(pelvis, normal)).toBeGreaterThan(10)
  })

  it.each([['an inside corner', -35], ['an outside corner', 35]] as const)('keeps the body out of the wall on %s', (_, turnDeg) => {
    const wall = cornerWall(turnDeg), off = offPanels(wall.panels!)
    let frames = 0, inside = 0, crossed = 0, deepestJoint = 0
    for (const [grade, seed] of [[2, 1], [3, 2], [4, 3], [3, 4]] as const) {
      const beta = solvedOn(wall, grade, seed), motion = planMotion(beta, CLIMBER, {}, wall.panels)
      const turns = new Set(beta.steps.flatMap(({ to }) => typeof to === 'string' ? [] : [to.panelTurnDeg ?? 0]))
      crossed += Number(turns.size > 1)
      for (let seconds = 0; seconds < motion.seconds; seconds += 1 / 15) {
        const { joints, flesh } = bodyOf(frameAt(motion, seconds))
        deepestJoint = Math.max(deepestJoint, ...joints.map(at => -off(at)))
        inside += Number(flesh.some(({ at, radius }) => radius - off(at) > 1))
        frames++
      }
    }

    expect(crossed).toBeGreaterThan(2)
    expect(deepestJoint).toBeLessThan(1)
    expect(inside / frames).toBeLessThan(.005)
  })
})
