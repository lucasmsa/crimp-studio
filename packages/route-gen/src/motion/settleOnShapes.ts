import { GRASP } from '../config/grasp'
import type { Contacts, Limb } from '../beta/types'
import type { HoldShapes } from '../grasp/holdShape'
import type { Arm } from '../grasp/handGrasp'
import { spotOnShape } from '../grasp/spotOnShape'
import { add, dot, sub, unit } from '../geometry'
import { isHand, isHold, type Spot } from './body'
import { limbsAt } from './frameAt'
import type { Motion } from './planMotion'
import { byLimb } from './posture'
import { sharesHold, stayOf, type Spots } from './timeline'

/**
 * Moves every hand and foot onto the real shape of its hold. `roughly` is the
 * climb planned without shapes, which tells where each arm is while its hand is
 * on. A limb is settled once for a whole stay, so it does not shuffle.
 */
export function settleOnShapes(spots: Spots[], stances: Contacts[], shapes: HoldShapes, roughly: Motion): Spots[] {
  const settled = new Map<string, Spot>()
  return spots.map((at, i) => byLimb((limb) => {
    const spot = at[limb], contact = stances[i][limb]
    if (!spot || !isHold(contact) || !shapes[contact.id]) return spot
    const [first, last] = stayOf(stances, i, limb), key = `${limb} ${first}`
    const known = settled.get(key) ?? spotOnShape(limb, contact, shapes[contact.id], isHand(limb) ? armsDuring(roughly, limb, first, last) : [], sharesHold(stances, i, limb), roughly.climber)
    settled.set(key, known)
    return known
  }))
}

/** The arm at a few moments from when the hand lands until it leaves */
function armsDuring(motion: Motion, limb: Limb, first: number, last: number): Arm[] {
  const { moves, seconds } = motion, from = first === 0 ? 0 : moves[first - 1].land, to = last === moves.length ? seconds : moves[last].lift
  return Array.from({ length: GRASP.armMoments }, (_, k) => {
    const { root, joint, end } = limbsAt(motion, from + (to - from) * k / (GRASP.armMoments - 1))[limb], axis = unit(sub(end, root)), arm = sub(joint, root)
    return { shoulder: root, pole: unit(add(arm, axis, -dot(arm, axis))) }
  })
}
