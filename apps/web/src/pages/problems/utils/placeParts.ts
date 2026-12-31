import * as THREE from 'three'
import { fingerBones, SEGMENTS, type Climber, type Frame, type Limb, type Vec3 } from '@crimp-studio/route-gen'
import { CLIMBER_FIGURE } from '../config/climberConfig'

const CM = 0.01
const vector = (at: Vec3) => new THREE.Vector3(...at)
const SIDES: Record<Limb, 'L' | 'R'> = { LH: 'L', RH: 'R', LF: 'L', RF: 'R' }

/**
 * Where each part of climber.glb goes in one frame, by part name, in the wall's
 * metres. A part's +Y runs from its joint to the next one and its +Z to the side
 * the limb bends to (see tools/climber/build.py).
 */
export function placeParts(frame: Frame, climber: Climber): Record<string, THREE.Matrix4> {
  const scale = climber.heightCm / CLIMBER_FIGURE.builtForCm
  const place = (at: THREE.Vector3, along: THREE.Vector3, bendsTo: THREE.Vector3) => {
    const y = along.clone().normalize()
    const x = new THREE.Vector3().crossVectors(y, bendsTo).normalize()
    const z = new THREE.Vector3().crossVectors(x, y)
    return new THREE.Matrix4().makeBasis(x, y, z).scale(new THREE.Vector3().setScalar(scale)).setPosition(at.clone().multiplyScalar(CM))
  }

  const { pelvis, chest } = frame
  const waist = vector(pelvis.at).addScaledVector(vector(pelvis.up), WAIST_UP_CM * scale)
  const neck = waist.clone().addScaledVector(vector(chest.up), climber.heightCm * SEGMENTS.hipToShoulder - WAIST_UP_CM * scale)
  const head = vector(frame.head)
  const neckLine = head.clone().sub(neck)
  const behindHead = vector(chest.back).sub(vector(frame.gaze).sub(head).normalize().multiplyScalar(0.8))
  const parts: Record<string, THREE.Matrix4> = {
    pelvis: place(vector(pelvis.at), vector(pelvis.up), vector(pelvis.back)),
    waist: place(waist, vector(chest.up), vector(chest.back)),
    /* The chest is modelled from the hips up, and turns about the waist */
    trunk: place(waist.clone().addScaledVector(vector(chest.up), -WAIST_UP_CM * scale), vector(chest.up), vector(chest.back)),
    neck: place(neck, neckLine, vector(chest.back)),
    head: place(head, neckLine, behindHead),
  }

  for (const limb of ['LH', 'RH', 'LF', 'RF'] as const) {
    const { root, joint, end } = frame.limbs[limb]
    const [a, b, c] = [vector(root), vector(joint), vector(end)]
    /* Not read off the joint: on a straight limb it lies on the line, and rounding would pick the side */
    const bendsTo = vector(frame.limbs[limb].bendsTo)
    /* Square to the plane the limb bends in, which stays put however far it folds: past a right angle a bone points away from bendsTo */
    const hinge = c.clone().sub(a).cross(bendsTo).normalize()
    const bone = (from: THREE.Vector3, to: THREE.Vector3) => { const along = to.clone().sub(from); return place(from, along, hinge.clone().cross(along)) }
    const upper = bone(a, b)
    const lower = bone(b, c)
    const side = SIDES[limb]
    if (limb === 'LH' || limb === 'RH') {
      const hand = frame.hands[limb]
      const wrist = place(c, vector(hand.up), vector(hand.back))
      for (const { part, at, along, back } of fingerBones(limb, hand, frame.limbs[limb].end, climber)) parts[`${part}_${side}`] = place(vector(at), vector(along), vector(back))
      Object.assign(parts, {
        [`shoulder_${side}`]: upper, [`upper_arm_${side}`]: upper, [`elbow_${side}`]: lower,
        [`forearm_${side}`]: lower, [`wrist_${side}`]: wrist, [`hand_${side}`]: wrist,
      })
      continue
    }
    const toes = vector(frame.toes[limb])
    const sole = b.clone().sub(c)
    const foot = place(c, toes, sole)
    Object.assign(parts, {
      [`hip_${side}`]: upper, [`thigh_${side}`]: upper, [`knee_${side}`]: lower,
      [`shank_${side}`]: lower, [`ankle_${side}`]: foot, [`foot_${side}`]: foot, [`sole_${side}`]: foot,
    })
  }
  return parts
}

const WAIST_UP_CM = 13.5
