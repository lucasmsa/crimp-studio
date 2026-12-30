import { BODY, FLOOR_Y } from '../config/body'
import { BETA } from '../config/beta'
import { JOINTS, SEGMENTS as S } from '../config/skeleton'
import { distance } from '../geometry'
import type { Climber, GenHold, Vec3 } from '../types'
import { LIMBS, type Contacts, type Limb, type Pose } from './types'

const radians = (degrees: number) => degrees * Math.PI / 180
export const armLength = (climber: Climber) => climber.heightCm * (S.upperArm + S.forearm + S.hand) + climber.apeIndexCm * BODY.apeIndexPerArm

/** From the shoulder to a hold in the closed hand, so that two arms and the shoulders between them span the climber's own arm span */
const reachLength = (climber: Climber) => armLength(climber) - climber.heightCm * S.hand * (1 - S.handClosedShare)

/** Shoulders and hips of a trunk whose top sits dy up and dz out from the pelvis. The figure's shoulders are drawn wider than its joints. */
export function rootsAt(pelvis: Vec3, dy: number, dz: number, heightCm: number, shoulders: number = S.shoulderJointWidth): Record<Limb, Vec3> {
  const at = (width: number, sign: number, shoulder: boolean): Vec3 => [pelvis[0] + sign * heightCm * width / 2, pelvis[1] + (shoulder ? dy : 0), pelvis[2] + (shoulder ? dz : 0)]
  return { LH: at(shoulders, -1, true), RH: at(shoulders, 1, true), LF: at(S.hipWidth, -1, false), RF: at(S.hipWidth, 1, false) }
}

/** A two-link chain accepts the whole interval between its flexion limits, not just a straight limb. */
export function limbFits(root: Vec3, end: Vec3, a: number, b: number, joint: typeof JOINTS.elbow | typeof JOINTS.knee, direction: number, axis: Vec3, extra: number): boolean {
  const span = (flex: number) => Math.sqrt(a * a + b * b + 2 * a * b * Math.cos(radians(flex)))
  const length = distance(root, end)
  return length >= span(joint.max) && length <= span(joint.min) + extra &&
    axis[1] * (end[1] - root[1]) + axis[2] * (end[2] - root[2]) >= length * Math.cos(radians(direction))
}

/**
 * Finite deterministic pelvis/lean search. GenWall loses panel azimuth: assume
 * normals (0, -sin(angle), cos(angle)), with +z on the climber's side.
 * Hands join the forearm link; foot height offsets the ankle above its contact.
 * Root-to-contact direction cones follow the torso; this is kinematics, not dynamics.
 */
export function fitPose(contacts: Contacts, climber: Climber, extraReach = 0, moving: Limb = 'LH'): Pose | null {
  const h = climber.heightCm, arm = reachLength(climber), torso = h * S.hipToShoulder
  if (!Number.isFinite(h) || h <= 0 || !Number.isFinite(arm) || arm <= 0) return null
  if (distance(contacts.LH.position, contacts.RH.position) > 2 * arm + h * S.shoulderJointWidth + extraReach) return null
  const holds = LIMBS.map(limb => contacts[limb]).filter((c): c is GenHold => typeof c !== 'string')
  if (holds.some(hold => !hold.position.every(Number.isFinite) || !Number.isFinite(hold.panelAngleDeg))) return null
  const midX = (contacts.LH.position[0] + contacts.RH.position[0]) / 2
  const low = Math.max(FLOOR_Y + BETA.clearanceCm, Math.max(contacts.LH.position[1], contacts.RH.position[1]) - arm - torso - extraReach)
  const high = Math.min(contacts.LH.position[1], contacts.RH.position[1]) + arm - torso
  let best: Pose | null = null
  for (let y = low; y <= high; y += h * BETA.pelvisStep) {
    for (const side of BETA.pelvisSide) for (const depth of BETA.bodyDepth) for (const lean of BETA.torsoLeanDeg) {
      const dy = torso * Math.cos(radians(lean)), dz = torso * Math.sin(radians(lean))
      if (contacts.LF === 'hanging' && contacts.RF === 'hanging' &&
        y + dy > Math.min(contacts.LH.position[1], contacts.RH.position[1]) + h * BETA.hangingShoulderRisePerHeight) continue
      const z = Math.max(...holds.map(hold => {
        const a = radians(hold.panelAngleDeg), c = Math.max(BETA.planeCosMin, Math.cos(a))
        return hold.position[2] + (y - hold.position[1]) * Math.sin(a) / c + h * depth / c + Math.max(0, dy * Math.sin(a) / c - dz)
      }))
      const pelvis: Vec3 = [midX + h * side, y, z]
      const roots = rootsAt(pelvis, dy, dz, h)
      const shoulders = { LH: roots.LH, RH: roots.RH }, hips = { LF: roots.LF, RF: roots.RF }
      if (holds.some(hold => Object.values(roots).some(root =>
        (root[2] - hold.position[2]) * Math.cos(radians(hold.panelAngleDeg)) -
        (root[1] - hold.position[1]) * Math.sin(radians(hold.panelAngleDeg)) < BETA.clearanceCm))) continue
      let extension = 0, valid = true
      for (const limb of LIMBS) {
        const contact = contacts[limb], hand = limb.endsWith('H'), root = roots[limb]
        if (contact === 'hanging') continue
        const end: Vec3 = contact === 'floor' ? [root[0], FLOOR_Y + h * S.footHeight, root[2]] :
          [contact.position[0], contact.position[1] + (hand ? 0 : h * S.footHeight), contact.position[2]]
        const a = h * (hand ? S.upperArm : S.thigh)
        const b = hand ? arm - a : h * S.shank
        const extra = limb === moving ? extraReach : 0
        const sign = hand ? 1 : -1
        const axis: Vec3 = [0, sign * dy / torso, sign * dz / torso]
        if (b <= 0 || !limbFits(root, end, a, b, hand ? JOINTS.elbow : JOINTS.knee, hand ? JOINTS.shoulderDirection : JOINTS.hipDirection, axis, extra)) { valid = false; break }
        extension = Math.max(extension, distance(root, end) / (a + b))
        if (best && extension >= best.extension) { valid = false; break }
      }
      if (valid && (!best || extension < best.extension)) best = { pelvis, shoulders, hips, extension,
        centreOfMass: [pelvis[0], y + dy * BETA.comTorsoShare, z + dz * BETA.comTorsoShare] }
    }
  }
  return best
}

