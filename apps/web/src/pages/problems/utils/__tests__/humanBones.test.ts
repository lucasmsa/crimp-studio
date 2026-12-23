import fs from 'node:fs'
import path from 'node:path'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { fingerBones, frameAt, generateSolved, planMotion, type Frame, type GenHold } from '@crimp-studio/route-gen'
import { humanBones, type RestBones } from '../../../../../dev/human/humanBones'

const CLIMBER = { heightCm: 175, apeIndexCm: 0 }
const FPS = 60
const DEV = path.resolve(__dirname, '../../../../../dev/human')

interface Node { name: string; translation?: number[]; rotation?: number[]; extras?: { length?: number } }
function restOf(who: string): RestBones {
  const file = fs.readFileSync(path.join(DEV, `${who}.glb`))
  const { nodes } = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString()) as { nodes: Node[] }
  return Object.fromEntries(nodes.filter(({ extras }) => extras?.length).map(({ name, translation = [0, 0, 0], rotation = [0, 0, 0, 1], extras }) =>
    [name, { length: extras!.length!, matrix: new THREE.Matrix4().compose(new THREE.Vector3(...translation), new THREE.Quaternion(...rotation), new THREE.Vector3(1, 1, 1)) }]))
}

function climbsOn(angle: number) {
  const a = angle * Math.PI / 180, types = ['jug', 'crimp', 'sloper', 'pinch', 'pocket'] as const
  const holds = Array.from({ length: 180 }, (_, i): GenHold => {
    const row = Math.floor(i / 10), column = i % 10, up = row * 20
    return { id: `${i}`, type: types[(row * 3 + column) % 5], sizeCm: 8, panelAngleDeg: angle, position: [column * 22 + (row % 2) * 11 - 100, 30 + up * Math.cos(a), up * Math.sin(a)] }
  })
  return [1, 2].flatMap((seed) => {
    const result = generateSolved({ wall: { holds }, climber: CLIMBER, targetGrade: 4, seed })
    return result.ok ? [planMotion(result.candidates[0], CLIMBER)] : []
  })
}
const motions = [0, 30].flatMap(climbsOn)
const framesOf = (motion: (typeof motions)[number]) => Array.from({ length: Math.floor(motion.seconds * FPS) }, (_, i) => frameAt(motion, i / FPS))

describe.each(['man', 'woman'])('humanBones on the %s', (who) => {
  const rest = restOf(who)
  const endOf = (bones: Record<string, THREE.Matrix4>, name: string) => new THREE.Vector3(0, rest[name].length, 0).applyMatrix4(bones[name]).multiplyScalar(100)
  const missOf = (bones: Record<string, THREE.Matrix4>, name: string, at: readonly number[]) => endOf(bones, name).distanceTo(new THREE.Vector3(...at as [number, number, number]))

  it('puts elbows, wrists, knees and ankles where the motion has them', () => {
    const joints = (frame: Frame) => {
      const bones = humanBones(frame, CLIMBER, rest), { LH, RH, LF, RF } = frame.limbs
      const ends: [string, readonly number[]][] = [['arm1_L', LH.joint], ['arm1_R', RH.joint], ['fore1_L', LH.end], ['fore1_R', RH.end], ['leg1_L', LF.joint], ['leg1_R', RF.joint], ['shank_L', LF.end], ['shank_R', RF.end]]
      return ends.map(([bone, at]) => missOf(bones, bone, at))
    }

    const worst = Math.max(...motions.flatMap(framesOf).filter((_, i) => i % 10 === 0).flatMap(joints))

    expect(motions.length).toBeGreaterThan(2)
    expect(worst).toBeLessThan(0.01)
  })

  it('runs each finger bone to the next joint of the motion', () => {
    const misses = motions.flatMap(framesOf).filter((_, i) => i % 30 === 0).flatMap((frame) => {
      const bones = humanBones(frame, CLIMBER, rest)
      return (['LH', 'RH'] as const).flatMap((hand) => {
        const joints = Object.fromEntries(fingerBones(hand, frame.hands[hand], frame.limbs[hand].end, CLIMBER).map(({ part, at }) => [part, at]))
        return [0, 1, 2, 3].flatMap((finger) => [0, 1].map((k) => missOf(bones, `finger${finger}_${k}_${hand[0]}`, joints[`finger${finger}_${k + 1}`])))
      })
    })

    expect(Math.max(...misses)).toBeLessThan(0.01)
  })

  it('never spins a limb about itself from one frame to the next', () => {
    const side = (bones: Record<string, THREE.Matrix4>, name: string) => new THREE.Vector3().setFromMatrixColumn(bones[name], 2).normalize()
    const limbs = Object.keys(rest).filter((name) => /^(arm|fore|leg|shank|hand)/.test(name))

    const turns = motions.flatMap((motion) => {
      const placed = framesOf(motion).map((frame) => humanBones(frame, CLIMBER, rest))
      return placed.slice(1).flatMap((bones, i) => limbs.map((name) => ({ name, at: (i + 1) / FPS, degrees: side(bones, name).angleTo(side(placed[i], name)) * 180 / Math.PI })))
    })
    const worst = turns.reduce((a, b) => b.degrees > a.degrees ? b : a)

    expect(worst.degrees, `${worst.name} at ${worst.at.toFixed(2)} s`).toBeLessThan(25)
  })
})
