import * as THREE from 'three'
import type { Climber, Frame, Limb, Vec3 } from '@crimp-studio/route-gen'
import { HAND } from '../../../../packages/route-gen/src/config/grips'
import { placeParts } from '../../src/pages/problems/utils/placeParts'

/** A bone as the file has it: its frame and how far it runs along +Y, in metres */
export interface RestBone { matrix: THREE.Matrix4; length: number }
export type RestBones = Record<string, RestBone>

const CM = 0.01
const BUILT_FOR_CM = 175
/** How far the drawn hip moves from the body's own toward the motion's, which sits at the outside of the thigh */
const HIP_WIDENS = 0.25
/** How far the drawn shoulder sits back in from the motion's, which is the point of the shoulder */
const SHOULDER_TUCKS = 0.6
/** Usual reaches (outward, up, back). Roll is carried through them, so it only breaks down straight behind one, where no limb goes. */
const USUAL_ARM = [0.55, 0.45, -0.7] as const
const USUAL_LEG = [0.45, -0.45, -0.77] as const

/** Measured on four climbs: a forearm rolls from 40 degrees back to 175 on, so half a turn from zero is not enough */
const USUAL_FOREARM_ROLL = 70 * Math.PI / 180

const metres = (at: Vec3) => new THREE.Vector3(...at).multiplyScalar(CM)
const direction = (at: Vec3) => new THREE.Vector3(...at)
const column = (matrix: THREE.Matrix4, k: number) => new THREE.Vector3().setFromMatrixColumn(matrix, k).normalize()
const squareTo = (v: THREE.Vector3, axis: THREE.Vector3) => v.clone().addScaledVector(axis, -v.dot(axis)).normalize()
const turnOf = (matrix: THREE.Matrix4) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(column(matrix, 0), column(matrix, 1), column(matrix, 2)))

/** Carries a limb's facing from rest to now by the shortest swing inside the body part it hangs from */
function carried(facing: THREE.Vector3, was: THREE.Vector3, now: THREE.Vector3, partWas: THREE.Matrix4, partNow: THREE.Matrix4, through?: THREE.Vector3): THREE.Vector3 {
  const before = turnOf(partWas).invert(), after = turnOf(partNow)
  const from = was.clone().applyQuaternion(before), to = now.clone().applyQuaternion(after.clone().invert()), local = facing.clone().applyQuaternion(before)
  const swing = new THREE.Quaternion()
  if (through) {
    local.applyQuaternion(swing.setFromUnitVectors(from, through))
    from.copy(through)
  }
  return local.applyQuaternion(swing.setFromUnitVectors(from, to)).applyQuaternion(after)
}

/** From one facing to another about an axis, in radians, within half a turn of the usual roll so it never jumps between ways round */
function rollBetween(from: THREE.Vector3, to: THREE.Vector3, axis: THREE.Vector3, usually: number): number {
  const a = squareTo(from, axis).applyAxisAngle(axis, usually), b = squareTo(to, axis)
  return usually + Math.atan2(new THREE.Vector3().crossVectors(a, b).dot(axis), a.dot(b))
}

/**
 * Where every bone of a human goes in one frame, in the wall's metres. Elbows,
 * knees, wrists, ankles and finger joints land where the motion has them; only
 * the hips and shoulders sit further in, where a real body has them.
 */
export function humanBones(frame: Frame, climber: Climber, rest: RestBones): Record<string, THREE.Matrix4> {
  const scale = climber.heightCm / BUILT_FOR_CM
  const parts = placeParts(frame, climber)
  const bones: Record<string, THREE.Matrix4> = {}
  const lay = (name: string, from: THREE.Vector3, to: THREE.Vector3, facing: THREE.Vector3) => {
    const along = to.clone().sub(from), length = along.length(), y = along.divideScalar(length), z = squareTo(facing, y), x = new THREE.Vector3().crossVectors(y, z)
    bones[name] = new THREE.Matrix4().makeBasis(x.multiplyScalar(scale), y.multiplyScalar(length / rest[name].length), z.multiplyScalar(scale)).setPosition(from)
  }
  const at = (part: string) => new THREE.Vector3().setFromMatrixPosition(parts[part])
  const facingOf = (part: string) => column(parts[part], 2)
  /* A point of the body at rest, moved with the part it belongs to */
  const movedWith = (part: string, bone: string) => new THREE.Vector3().setFromMatrixPosition(rest[bone].matrix).applyMatrix4(rest[part].matrix.clone().invert()).applyMatrix4(bones[part])

  const hips = at('pelvis'), waist = at('waist'), neck = at('neck'), head = at('head')
  const chestBack = direction(frame.chest.back), pelvisBack = direction(frame.pelvis.back)
  lay('pelvis', hips, waist, pelvisBack)
  lay('trunk', waist, neck, chestBack)
  lay('waist', waist, waist.clone().addScaledVector(direction(frame.pelvis.up).add(direction(frame.chest.up)).normalize(), rest.waist.length * scale), pelvisBack.clone().add(chestBack))
  lay('neck', neck, head, chestBack.clone().add(facingOf('head')))
  lay('head', head, head.clone().addScaledVector(column(parts.head, 1), rest.head.length * scale), facingOf('head'))

  /* Three bones share a limb and spread its roll from the end it hangs from to the other */
  const roll = (limb: string, side: string, from: THREE.Vector3, to: THREE.Vector3, first: THREE.Vector3, last: THREE.Vector3, usually = 0) => {
    const axis = to.clone().sub(from).normalize(), turn = rollBetween(first, last, axis, usually), start = squareTo(first, axis)
    for (const k of [0, 1, 2]) lay(`${limb}${k}_${side}`, from, to, start.clone().applyAxisAngle(axis, turn * k / 2))
  }
  const swung = (bone: string, part: string, now: THREE.Vector3, through?: THREE.Vector3) =>
    carried(column(rest[bone].matrix, 2), column(rest[bone].matrix, 1), now.clone().normalize(), rest[part].matrix, bones[part], through)

  for (const limb of ['LH', 'RH'] as const) {
    const side = sideOf(limb), outward = side === 'L' ? -1 : 1
    const { root, joint, end } = frame.limbs[limb], [tip, elbow, wrist] = [metres(root), metres(joint), metres(end)]
    const own = Math.abs(new THREE.Vector3().setFromMatrixPosition(rest[`arm0_${side}`].matrix).x) * scale
    const wide = Math.abs(tip.clone().sub(neck).dot(direction(frame.chest.right)))
    const shoulder = tip.addScaledVector(direction(frame.chest.right), -outward * Math.max(0, wide - own) * SHOULDER_TUCKS)
    lay(`clavicle_${side}`, movedWith('trunk', `clavicle_${side}`), shoulder, chestBack)

    const pose = frame.hands[limb], up = direction(pose.up)
    lay(`hand_${side}`, wrist, wrist.clone().addScaledVector(up, HAND.palm * climber.heightCm * CM), direction(pose.back))
    roll('arm', side, shoulder, elbow, swung(`arm0_${side}`, 'trunk', elbow.clone().sub(shoulder), usual(USUAL_ARM, outward)), facingOf(`upper_arm_${side}`))
    roll('fore', side, elbow, wrist, facingOf(`forearm_${side}`), swung(`fore0_${side}`, `hand_${side}`, wrist.clone().sub(elbow)), -outward * USUAL_FOREARM_ROLL)

    const finger = (name: string, k: number, lengths: readonly number[]) => {
      const part = parts[`${name}_${k}_${side}`], from = new THREE.Vector3().setFromMatrixPosition(part)
      lay(`${name}_${k}_${side}`, from, from.clone().addScaledVector(column(part, 1), lengths[k] * climber.heightCm * CM), column(part, 2))
    }
    HAND.fingers.forEach((lengths, f) => lengths.forEach((_, k) => finger(`finger${f}`, k, lengths)))
    HAND.thumb.bones.forEach((_, k) => finger('thumb', k, HAND.thumb.bones))
    lay(`thumb_m_${side}`, movedWith(`hand_${side}`, `thumb_m_${side}`), at(`thumb_0_${side}`), facingOf(`thumb_0_${side}`))
  }

  for (const limb of ['LF', 'RF'] as const) {
    const side = sideOf(limb), { root, joint, end } = frame.limbs[limb], [wide, knee, ankle] = [metres(root), metres(joint), metres(end)]
    const hip = movedWith('pelvis', `leg0_${side}`).lerp(wide, HIP_WIDENS)
    roll('leg', side, hip, knee, swung(`leg0_${side}`, 'pelvis', knee.clone().sub(hip), usual(USUAL_LEG, side === 'L' ? -1 : 1)), facingOf(`thigh_${side}`))
    lay(`shank_${side}`, knee, ankle, facingOf(`shank_${side}`))
    lay(`foot_${side}`, ankle, ankle.clone().addScaledVector(column(parts[`foot_${side}`], 1), rest[`foot_${side}`].length * scale), facingOf(`foot_${side}`))
  }
  return bones
}

const sideOf = (limb: Limb) => limb.startsWith('L') ? 'L' : 'R'
const usual = ([out, up, back]: readonly [number, number, number], outward: number) => new THREE.Vector3(out * outward, up, back).normalize()
