import { describe, expect, it } from 'vitest'
import type { Limb } from '../beta/types'
import { BALANCE } from '../config/balance'
import { add, cross, dot, radians, sub } from '../geometry'
import { balanceOf, supportOf, type Support } from '../motion/balance'
import { spotOf, wallOut, wallUp } from '../motion/body'
import type { GenHold, HoldType, Vec3 } from '../types'

/** A hold on a wall leaning by this much, `up` cm along it from the floor */
const hold = (x: number, up: number, type: HoldType = 'jug', angleDeg = 0): GenHold =>
  ({ id: `${x}-${up}`, type, sizeCm: 10, position: add([x, 0, 0], wallUp(radians(angleDeg)), up), panelAngleDeg: angleDeg })
const on = (limb: Limb, at: GenHold): Support => ({ ...supportOf(limb, spotOf(limb, at)), point: at.position })
const floor = (limb: Limb, x: number, z: number): Support => supportOf(limb, { point: [x, 0, z], angle: 0, turn: 0, type: null, hardness: 0, floor: true })
const total = (forces: Vec3[]) => forces.reduce((sum, force) => add(sum, force), [0, 0, 0] as Vec3)
const size = (force: Vec3) => Math.hypot(...force)

describe('what each hand and foot carries (ADR-035)', () => {
  it('puts half on each of two level hands with nothing underfoot', () => {
    const { forces, missCm } = balanceOf([on('LH', hold(-20, 200)), on('RH', hold(20, 200))], [0, 110, 0])

    for (const force of forces) { expect(force[1]).toBeCloseTo(.5, 2); expect(Math.abs(force[2])).toBeLessThan(.01) }
    expect(missCm).toBeLessThan(.1)
  })

  it('puts three quarters on the hand the body hangs three times nearer to', () => {
    const { forces: [left, right] } = balanceOf([on('LH', hold(-20, 200)), on('RH', hold(20, 200))], [-10, 110, 0])

    expect(left[1]).toBeCloseTo(.75, 2)
    expect(right[1]).toBeCloseTo(.25, 2)
  })

  it('puts all of it on the feet when standing upright over them', () => {
    const { forces } = balanceOf([on('LH', hold(-20, 150)), on('RH', hold(20, 150)), floor('LF', -15, 30), floor('RF', 15, 30)], [0, 95, 30])

    expect(size(forces[0]) + size(forces[1])).toBeLessThan(.01)
    expect(forces[2][1]).toBeCloseTo(.5, 2)
    expect(forces[3][1]).toBeCloseTo(.5, 2)
  })

  it('has the hands pull in by how far the body is off the wall over how far they are above the feet', () => {
    const { forces } = balanceOf([on('LH', hold(-20, 180)), on('RH', hold(20, 180)), on('LF', hold(-20, 60)), on('RF', hold(20, 60))], [0, 120, 30])

    expect(forces[0][2] + forces[1][2]).toBeCloseTo(-30 / 120, 2)
    expect(forces[2][2] + forces[3][2]).toBeCloseTo(30 / 120, 2)
  })

  it('says how far the weight is from where one hand could hold it still', () => {
    expect(balanceOf([on('LH', hold(0, 200))], [20, 110, 0]).missCm).toBeCloseTo(20, 1)
  })

  it('lets hands and feet resist a small twist, and no more than that', () => {
    const alone = [on('LH', hold(0, 200))]

    expect(balanceOf(alone, [5, 110, 0], 8).missCm).toBeLessThan(.1)
    expect(balanceOf(alone, [20, 110, 0], 8).missCm).toBeCloseTo(12, 1)
  })

  const stances = [-15, 0, 20, 45].flatMap(angleDeg => (['jug', 'crimp', 'sloper', 'pinch', 'pocket'] as const).map((type) => {
    const wall = radians(angleDeg)
    const supports = [on('LH', hold(-25, 190, type, angleDeg)), on('RH', hold(20, 210, 'jug', angleDeg)), on('LF', hold(-20, 60, 'crimp', angleDeg)), on('RF', hold(30, 90, 'jug', angleDeg))]
    return { angleDeg, type, supports, weightAt: add(wallUp(wall), wallOut(wall), 25 / 130).map(way => way * 130) as unknown as Vec3 }
  }))

  it.each(stances)('adds up to the weight of the body and does not tip it, on a $type at $angleDeg degrees', ({ supports, weightAt }) => {
    const { forces, missCm } = balanceOf(supports, weightAt), sum = total(forces)

    expect(sum[0]).toBeCloseTo(0, 2)
    expect(sum[1]).toBeCloseTo(1, 2)
    expect(sum[2]).toBeCloseTo(0, 2)
    expect(missCm).toBeLessThan(.5)
    expect(size(total(forces.map((force, i) => cross(sub(supports[i].point, weightAt), force))))).toBeLessThan(.5)
  })

  it.each(stances)('has a foot pull in no further than its shoe rubs on the edge, on a $type at $angleDeg degrees', ({ supports, weightAt, angleDeg }) => {
    const wall = radians(angleDeg)
    for (const force of balanceOf(supports, weightAt).forces.slice(2)) expect(-dot(force, wallOut(wall))).toBeLessThanOrEqual(Math.tan(BALANCE.rub) * dot(force, wallUp(wall)) + 1e-6)
  })

  it('has a foot on the wall itself only push', () => {
    const smear = supportOf('LF', { point: [0, 60, 0], angle: 0, turn: 0, type: null, hardness: 0 })
    const { forces } = balanceOf([on('LH', hold(-20, 190)), on('RH', hold(20, 190)), smear], [0, 120, 25])

    expect(forces[2][2]).toBeGreaterThan(0)
    expect(forces[2][1]).toBeLessThanOrEqual(Math.tan(BALANCE.rub) * forces[2][2] + 1e-6)
  })

  it('puts more on the hands the further the wall leans back', () => {
    const onHands = [0, 15, 30, 45].map((angleDeg) => {
      const wall = radians(angleDeg), jug = (x: number, up: number) => hold(x, up, 'jug', angleDeg)
      const { forces } = balanceOf([on('LH', jug(-20, 190)), on('RH', jug(20, 190)), on('LF', jug(-20, 60)), on('RF', jug(20, 60))], add(add([0, 0, 0], wallUp(wall), 125), wallOut(wall), 25))
      return size(forces[0]) + size(forces[1])
    })

    expect(onHands).toEqual([...onHands].sort((a, b) => a - b))
    expect(onHands[3]).toBeGreaterThan(onHands[0] * 1.5)
  })

  it('leans on a jug more than on a sloper beside it, and strains the sloper more for the same weight', () => {
    const { forces: [jug, sloper] } = balanceOf([on('LH', hold(-20, 190)), on('RH', hold(20, 190, 'sloper')), on('LF', hold(-20, 60)), on('RF', hold(20, 60))], [0, 125, 25])
    const alone = (type: HoldType) => balanceOf([on('LH', hold(0, 200, type))], [0, 110, 0]).strains[0]

    expect(size(jug)).toBeGreaterThan(size(sloper))
    expect(alone('sloper')).toBeGreaterThan(alone('jug'))
  })
})
