import { BODY, FLOOR_Y } from '../config/body'
import { BETA } from '../config/beta'
import { JOINTS, SEGMENTS as S } from '../config/skeleton'
import { distance, dot, sub } from '../geometry'
import type { Climber, Vec3 } from '../types'
import { contactsIn, depthClear, facingsOn, frontsFor, normalOf, outOfView, squareOn, type Keep, type View, type ViewAt } from './facing'
import { isOnWall, LIMBS, type Contacts, type FootContact, type Limb, type Pose } from './types'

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
 * The least stretched body over these contacts, of every way to face them (ADR-034).
 * Finite deterministic pelvis/lean search, in the climber's own axes: +z is toward them.
 * Hands join the forearm link; foot height offsets the ankle above its contact.
 * Root-to-contact direction cones follow the torso; this is kinematics, not dynamics.
 */
export function fitPose(contacts: Contacts, climber: Climber, extraReach = 0, moving: Limb = 'LH', viewAt: ViewAt = squareOn): Pose | null {
  let best: Pose | null = null
  for (const turnDeg of facingsOn(contacts)) best = fitFacing(contacts, climber, viewAt(turnDeg), extraReach, moving, best)
  return best
}

/** The least stretched body that faces one way, if it beats the one given */
export function fitFacing(standing: Contacts, climber: Climber, view: View, extraReach = 0, moving: Limb = 'LH', toBeat: Pose | null = null): Pose | null {
  const contacts = contactsIn(standing, view.turnDeg)
  const h = climber.heightCm, arm = reachLength(climber), torso = h * S.hipToShoulder
  if (!Number.isFinite(h) || h <= 0 || !Number.isFinite(arm) || arm <= 0) return toBeat
  if (distance(contacts.LH.position, contacts.RH.position) > 2 * arm + h * S.shoulderJointWidth + extraReach) return toBeat
  const holds = LIMBS.map(limb => contacts[limb]).filter(isOnWall)
  if (holds.some(hold => !hold.position.every(Number.isFinite) || !Number.isFinite(hold.panelAngleDeg))) return toBeat
  const lowerHand = Math.min(contacts.LH.position[1], contacts.RH.position[1])
  if ([contacts.LF, contacts.RF].some(foot => isOnWall(foot) && lowerHand - foot.position[1] < h * BETA.footUnderHandPerHeight)) return toBeat
  const midX = (contacts.LH.position[0] + contacts.RH.position[0]) / 2
  const low = Math.max(FLOOR_Y + BETA.clearanceCm, Math.max(contacts.LH.position[1], contacts.RH.position[1]) - arm - torso - extraReach)
  const high = Math.min(lowerHand, lowerHand + arm - torso)
  const fronts = frontsFor(view, contacts)
  let best = toBeat, found = false
  for (let y = low; y <= high; y += h * BETA.pelvisStep) {
    for (const side of BETA.pelvisSide) for (const depth of BETA.bodyDepth) for (const lean of BETA.torsoLeanDeg) {
      const dy = torso * Math.cos(radians(lean)), dz = torso * Math.sin(radians(lean))
      if (contacts.LF === 'hanging' && contacts.RF === 'hanging' &&
        y + dy > lowerHand + h * BETA.hangingShoulderRisePerHeight) continue
      const z = fronts ? depthClear(fronts, midX + h * side, y, keepsOf(h, dy, dz, h * depth)) ?? Math.max(...holds.map(hold => hold.position[2])) + h * depth : Math.max(...holds.map(hold => {
        const a = radians(hold.panelAngleDeg), c = Math.max(BETA.planeCosMin, Math.cos(a))
        return hold.position[2] + (y - hold.position[1]) * Math.sin(a) / c + h * depth / c + Math.max(0, dy * Math.sin(a) / c - dz)
      }))
      const pelvis: Vec3 = [midX + h * side, y, z]
      const roots = rootsAt(pelvis, dy, dz, h)
      const shoulders = { LH: roots.LH, RH: roots.RH }, hips = { LF: roots.LF, RF: roots.RF }
      if (fronts ? !LIMBS.every(limb => isInSight(roots[limb], contacts[limb])) : holds.some(hold => Object.values(roots).some(root =>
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
      if (!valid || best && extension >= best.extension) continue
      best = { pelvis, shoulders, hips, extension, turnDeg: view.turnDeg, centreOfMass: [pelvis[0], y + dy * BETA.comTorsoShare, z + dz * BETA.comTorsoShare] }
      found = true
    }
  }
  return best && found ? inWorld(best) : best
}

/** Round a corner a shoulder or hip only has to be in front of the panel its own hand or foot is on */
export function isInSight(root: Vec3, contact: FootContact): boolean {
  return !isOnWall(contact) || dot(sub(root, contact.position), normalOf(contact.panelAngleDeg, contact.panelTurnDeg ?? 0)) >= BETA.clearanceCm
}

/** The trunk as a body search keeps it off the wall: pelvis and neck by the depth it tries, hips and shoulders by the least there is */
export const keepsOf = (h: number, dy: number, dz: number, offCm: number): Keep[] => [
  { dx: 0, dy: 0, dz: 0, offCm }, { dx: 0, dy, dz, offCm },
  ...[-1, 1].flatMap(sign => [{ dx: sign * h * S.hipWidth / 2, dy: 0, dz: 0, offCm: BETA.clearanceCm }, { dx: sign * h * S.shoulderJointWidth / 2, dy, dz, offCm: BETA.clearanceCm }]),
]

function inWorld(pose: Pose): Pose {
  const { turnDeg, pelvis, shoulders, hips, centreOfMass } = pose, out = (at: Vec3) => outOfView(at, turnDeg)
  if (turnDeg === 0) return pose
  return { ...pose, pelvis: out(pelvis), centreOfMass: out(centreOfMass), shoulders: { LH: out(shoulders.LH), RH: out(shoulders.RH) }, hips: { LF: out(hips.LF), RF: out(hips.RF) } }
}

