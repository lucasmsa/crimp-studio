import fs from 'node:fs'
import path from 'node:path'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { frameAt, planMotion, SEGMENTS, type Contacts, type GenHold } from '@crimp-studio/route-gen'
import { DEFAULT_CLIMBER } from '../../config/problemsConfig'
import { placeParts } from '../placeParts'

const hold = (id: string, x: number, y: number): GenHold => ({ id, position: [x, y, 0], type: 'jug', sizeCm: 10, panelAngleDeg: 0 })
const start: Contacts = { LH: hold('a', -20, 130), RH: hold('b', 20, 130), LF: hold('c', -20, 45), RF: hold('d', 20, 45) }
const next = hold('e', 45, 185)
const motion = planMotion({ start, steps: [{ limb: 'RH', to: next, difficulty: 1, dynamic: false, stance: { ...start, RH: next } }], cruxIndex: 0 }, DEFAULT_CLIMBER)
const frame = frameAt(motion, motion.seconds / 2)
const parts = placeParts(frame, DEFAULT_CLIMBER)

/** A point of a part, in cm along its own axes, on the wall in cm */
const pointOf = (part: string, x: number, y: number, z: number) => new THREE.Vector3(x, y, z).multiplyScalar(0.01).applyMatrix4(parts[part]).multiplyScalar(100)
const cm = (share: number) => share * DEFAULT_CLIMBER.heightCm

describe('placeParts', () => {
  it('has a place for every part in climber.glb, and no part is missing from the file', () => {
    const file = fs.readFileSync(path.resolve(__dirname, '../../../../../public/models/climber.glb'))
    const { nodes } = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString()) as { nodes: { name: string }[] }
    expect(Object.keys(parts).sort()).toEqual(nodes.map((node) => node.name).sort())
  })

  it('ends each bone on the next joint', () => {
    for (const [limb, side, upper, lower] of [['LH', 'L', 'upper_arm', 'forearm'], ['RF', 'R', 'thigh', 'shank']] as const) {
      const { joint, end } = frame.limbs[limb]
      const [a, b] = limb === 'LH' ? [cm(SEGMENTS.upperArm), cm(SEGMENTS.forearm)] : [cm(SEGMENTS.thigh), cm(SEGMENTS.shank)]
      expect(pointOf(`${upper}_${side}`, 0, a, 0).distanceTo(new THREE.Vector3(...joint))).toBeLessThan(0.1)
      expect(pointOf(`${lower}_${side}`, 0, b, 0).distanceTo(new THREE.Vector3(...end))).toBeLessThan(0.1)
    }
  })

  it('does not flip a forearm over as the arm folds up tight', () => {
    const folded = (reach: number) => {
      const [upper, lower] = [cm(SEGMENTS.upperArm), cm(SEGMENTS.forearm)], root = frame.limbs.LH.root, along = (upper ** 2 - lower ** 2 + reach ** 2) / (2 * reach)
      const joint = [root[0], root[1] + along, root[2] + Math.sqrt(upper ** 2 - along ** 2)] as const, end = [root[0], root[1] + reach, root[2]] as const
      const { forearm_L } = placeParts({ ...frame, limbs: { ...frame.limbs, LH: { ...frame.limbs.LH, joint: [...joint], end: [...end], bendsTo: [0, 0, 1] } } }, DEFAULT_CLIMBER)
      return new THREE.Vector3().setFromMatrixColumn(forearm_L, 0).normalize()
    }

    for (const reach of [26, 24, 22, 20, 18, 16, 14, 12]) expect(folded(reach).dot(folded(30))).toBeGreaterThan(0.99)
  })

  it('keeps the soles under the feet and the face to the wall', () => {
    expect(pointOf('foot_L', 0, 0, 5).y).toBeGreaterThan(frame.limbs.LF.end[1])
    expect(pointOf('head', 0, 0, -10).z).toBeLessThan(frame.head[2])
  })

  it('never mirrors a part', () => {
    for (const [name, matrix] of Object.entries(parts)) expect(matrix.determinant(), name).toBeGreaterThan(0)
  })
})
