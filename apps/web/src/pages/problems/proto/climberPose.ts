import * as THREE from 'three'
import { SEGMENTS as S, type Contacts, type GenHold } from '@crimp-studio/route-gen'

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
export type Side = 'L' | 'R'
export interface Limb3 { root: THREE.Vector3; mid: THREE.Vector3; end: THREE.Vector3; tip: THREE.Vector3; free: 'on' | 'flag' | 'hang' }
export interface Figure { pelvis: THREE.Vector3; chest: THREE.Vector3; head: THREE.Vector3; up: THREE.Vector3; right: THREE.Vector3; arms: Record<Side, Limb3>; legs: Record<Side, Limb3> }

const H = 175, ARM_A = H * S.upperArm, ARM_B = H * (S.forearm + 0.05), THIGH = H * S.thigh, SHANK = H * S.shank
const TORSO = H * S.hipToShoulder, SHOULDER = H * S.biacromialWidth * 0.9, HIP = H * S.hipWidth * 0.85

function bend(root: THREE.Vector3, end: THREE.Vector3, a: number, b: number, pole: THREE.Vector3) {
  const line = end.clone().sub(root)
  const d = Math.min(line.length(), (a + b) * 0.999)
  const dir = line.normalize()
  const along = (a * a - b * b + d * d) / (2 * d)
  const out = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize()
  return root.clone().addScaledVector(dir, along).addScaledVector(out, Math.sqrt(Math.max(0, a * a - along * along)))
}

/** Prototype: picks the body position for one stance, long arms and hips in, weight over a lone foot */
export function figureFor(stance: Contacts, lookAt: GenHold | null): Figure {
  const matched = stance.LH.id === stance.RH.id
  const grip = (hold: GenHold, sign: number) => V(hold.position[0] + (matched ? sign * 6 : 0), hold.position[1] - 1, hold.position[2] + 9)
  const hands = { L: grip(stance.LH, -1), R: grip(stance.RH, 1) }
  const wallZ = Math.min(stance.LH.position[2], stance.RH.position[2])
  const sharedFoot = typeof stance.LF !== 'string' && typeof stance.RF !== 'string' && stance.LF.id === stance.RF.id
  const contact = (foot: Contacts['LF'], sign: number) => typeof foot === 'string' ? null : V(foot.position[0] + (sharedFoot ? sign * 7 : 0), foot.position[1] + 9, foot.position[2] + 17)
  const feet = { L: contact(stance.LF, -1), R: contact(stance.RF, 1) }
  const floor = { L: stance.LF === 'floor', R: stance.RF === 'floor' }
  const planted = [feet.L, feet.R].filter((f): f is THREE.Vector3 => f !== null)

  let best: { cost: number; pelvis: THREE.Vector3; up: THREE.Vector3 } | null = null
  const midX = (hands.L.x + hands.R.x) / 2
  const topHand = Math.max(hands.L.y, hands.R.y)
  for (let x = midX - 60; x <= midX + 60; x += 5) for (let y = topHand - 150; y <= topHand - 15; y += 5)
    for (const depth of [20, 26, 33, 42]) for (const roll of [-18, -9, 0, 9, 18]) for (const lean of [-4, 6, 16]) {
      const r = THREE.MathUtils.degToRad(roll), l = THREE.MathUtils.degToRad(lean)
      const up = V(Math.sin(r), Math.cos(r) * Math.cos(l), Math.sin(l)).normalize()
      const pelvis = V(x, y, wallZ + depth)
      const right = V(Math.cos(r), -Math.sin(r), 0)
      const chest = pelvis.clone().addScaledVector(up, TORSO)
      let cost = Math.abs(roll) * 0.02 + Math.abs(lean - 6) * 0.01 + (depth - 20) * 0.02
      for (const [side, sign] of [['L', -1], ['R', 1]] as const) {
        const reach = chest.clone().addScaledVector(right, sign * SHOULDER / 2).distanceTo(hands[side]) / (ARM_A + ARM_B)
        cost += reach > 0.995 ? 60 * (reach - 0.995) + 4 : 5 * (0.93 - reach) ** 2
        const foot = feet[side]
        if (foot) {
          const leg = pelvis.clone().addScaledVector(right, sign * HIP / 2).distanceTo(foot) / (THIGH + SHANK)
          cost += leg > 0.99 ? 60 * (leg - 0.99) + 4 : 3 * (0.78 - leg) ** 2 + (leg < 0.4 ? 3 : 0)
        }
        if (floor[side]) cost += Math.abs(y - (THIGH + SHANK) * 0.95 - 7) * 0.05
      }
      if (planted.length) cost += Math.abs(x - planted.reduce((sum, f) => sum + f.x, 0) / planted.length) * (planted.length === 1 ? 0.022 : 0.012)
      else cost += Math.abs(x - midX) * 0.03
      if (!best || cost < best.cost) best = { cost, pelvis, up }
    }
  const { pelvis, up } = best!
  const right = V(up.y, -up.x, 0).normalize()
  const chest = pelvis.clone().addScaledVector(up, TORSO)
  const look = lookAt ? V(...lookAt.position).sub(chest).normalize() : V(0, 1, 0)
  const head = chest.clone().addScaledVector(up, H * 0.125).add(V(look.x * 5, 0, 3))

  const arm = (side: Side, sign: number): Limb3 => {
    const root = chest.clone().addScaledVector(right, sign * SHOULDER / 2)
    const end = hands[side].clone()
    return { root, end, mid: bend(root, end, ARM_A, ARM_B, V(sign * 0.75, -0.75, 0.45)), tip: end.clone().add(V(0, 5, -5)), free: 'on' }
  }
  const leg = (side: Side, sign: number): Limb3 => {
    const root = pelvis.clone().addScaledVector(right, sign * HIP / 2)
    const other = feet[side === 'L' ? 'R' : 'L']
    const free = feet[side] || floor[side] ? 'on' : other ? 'flag' : 'hang'
    const end = feet[side] ?? (floor[side] ? V(root.x + sign * 5, 7, root.z)
      : free === 'flag' ? V(root.x + sign * 46, root.y - 62, wallZ + 13) : V(root.x + sign * (side === 'L' ? 4 : 9), root.y - (side === 'L' ? 80 : 72), root.z + (side === 'L' ? 4 : -2)))
    const tip = free === 'hang' ? end.clone().add(V(sign * 2, -11, -6)) : free === 'flag' ? end.clone().add(V(sign * 9, -5, -7)) : end.clone().add(V(sign * 4, -5, -12))
    return { root, end, mid: bend(root, end, THIGH, SHANK, free === 'hang' ? V(sign * 0.3, 0, -0.6) : V(sign * 0.95, 0.35 + Math.max(0, end.y - root.y + 45) / 65, 0.3)), tip, free }
  }
  return { pelvis, chest, head, up, right, arms: { L: arm('L', -1), R: arm('R', 1) }, legs: { L: leg('L', -1), R: leg('R', 1) } }
}
