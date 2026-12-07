import { BODY } from './config/body'
import { CROSS_TOLERANCE_CM, DOWN_TOLERANCE_CM } from './config/search'
import type { Stance } from './reach'
import type { Climber, GenHold, GenWall, ProblemHold } from './types'

export type Hand = 'left' | 'right'

export interface Move {
  /** The hold the other hand keeps; null for a start, taken from the floor */
  from: GenHold | null
  to: GenHold
  stance: Stance
  /** The hand that moves; null for a start */
  hand: Hand | null
  /** The moving hand ends past the other one */
  crossed: boolean
  /** The move goes down */
  down: boolean
}

const byHeight = (a: GenHold, b: GenHold) => a.position[1] - b.position[1] || a.position[0] - b.position[0]

/**
 * A problem's moves in climbing order: each start from the floor, then each hand
 * hold and the top, taken from the last hold grabbed. The feet of a stance are
 * the problem's two highest foot holds that sit below and near the hand that
 * stays, which is how a climber would stand (modelled).
 */
export function problemMoves(holds: ProblemHold[], wall: GenWall, climber: Climber): Move[] {
  const byId = new Map(wall.holds.map((hold) => [hold.id, hold]))
  const pick = (role: ProblemHold['role']) =>
    holds.filter((hold) => hold.role === role).map((hold) => byId.get(hold.holdId)).filter((hold) => hold !== undefined)

  const starts = pick('start').sort(byHeight)
  const feet = pick('foot')
  const climb = [...pick('hand'), ...pick('top')]

  const moves: Move[] = starts.map((to) => ({ from: null, to, stance: { hand: null, feet: [] }, hand: null, crossed: false, down: false }))
  const hands = startingHands(starts)
  let from = starts.at(-1)
  for (const to of climb) {
    if (!from) break
    const hand = movingHand(hands, from, to)
    const other = hands[hand === 'left' ? 'right' : 'left']
    moves.push({
      from,
      to,
      stance: { hand: from, feet: feetUnder(from, feet, climber) },
      hand,
      crossed: hand === 'right' ? to.position[0] < other.position[0] - CROSS_TOLERANCE_CM : to.position[0] > other.position[0] + CROSS_TOLERANCE_CM,
      down: to.position[1] < from.position[1] - DOWN_TOLERANCE_CM,
    })
    hands[hand] = to
    from = to
  }
  return moves
}

/** Both hands on one start, or left on the left-hand start and right on the other */
function startingHands(starts: GenHold[]): Record<Hand, GenHold> {
  if (starts.length < 2) return { left: starts[0], right: starts[0] }
  const [a, b] = starts
  return a.position[0] <= b.position[0] ? { left: a, right: b } : { left: b, right: a }
}

/** The hand not on the hold it moves from; from a matched hold, the hand on the target's side */
function movingHand(hands: Record<Hand, GenHold>, from: GenHold, to: GenHold): Hand {
  if (hands.left === hands.right) return to.position[0] >= from.position[0] ? 'right' : 'left'
  return hands.left === from ? 'right' : 'left'
}

/** The problem's two highest foot holds a climber could stand on under this hand */
export function feetUnder(hand: GenHold, feet: GenHold[], climber: Climber): GenHold[] {
  return footCandidates(hand, feet, climber)
    .sort((a, b) => b.position[1] - a.position[1] || a.id.localeCompare(b.id))
    .slice(0, 2)
}

/** Holds low enough and close enough under a hand to stand on (modelled, see BODY) */
export function footCandidates(hand: GenHold, holds: GenHold[], climber: Climber): GenHold[] {
  const [x, y] = hand.position
  return holds.filter((foot) => {
    const below = y - foot.position[1]
    return below >= BODY.footMinBelowHandCm &&
      below <= climber.heightCm * BODY.footBelowHandPerHeight &&
      Math.abs(foot.position[0] - x) <= climber.heightCm * BODY.footSidewaysPerHeight
  })
}
