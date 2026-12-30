import { STYLE_CHECK } from './config/style'
import { distance } from './geometry'
import { isHold, isWallSpot, type BetaStep } from './beta/types'
import type { Climber, DisabledStyleCode, GenHold, GenSlot, GenWall, ProblemHold, Style } from './types'

export function disabledStyles(wall: GenWall, slots: GenSlot[] = []): Partial<Record<Style, DisabledStyleCode>> {
  const contacts = [...wall.holds, ...slots]
  const disabled: Partial<Record<Style, DisabledStyleCode>> = {}
  if (!contacts.some(hold => hold.panelAngleDeg > STYLE_CHECK.verticalAngleDeg)) disabled.power = 'no-overhang'
  if (!contacts.some(hold => hold.panelAngleDeg <= STYLE_CHECK.verticalAngleDeg)) disabled.technical = 'no-vertical-or-slab'
  return disabled
}

/** Checks a solved problem after unused hand holds have been pruned. */
export function meetsStyle(style: Style, problem: ProblemHold[], wall: GenWall, beta: { steps: BetaStep[]; cruxIndex: number }, climber: Climber): boolean {
  if (style === 'random') return true
  if (style === 'dynamic') return beta.steps.some(step => step.dynamic)
  const byId = new Map(wall.holds.map(hold => [hold.id, hold]))
  const ids = [...new Set(problem.filter(hold => hold.role !== 'foot').map(hold => hold.holdId))]
  const hands = ids.map(id => byId.get(id)).filter((hold): hold is GenHold => hold !== undefined)
  if (!hands.length || hands.length !== ids.length) return false
  if (style === 'crimps' || style === 'slopers') {
    const type = style === 'crimps' ? 'crimp' : 'sloper'
    return hands.filter(hold => hold.type === type).length / hands.length > STYLE_CHECK.typeShare
  }
  const crux = beta.steps[beta.cruxIndex]
  if (!crux) return false
  if (style === 'technical') {
    const feet = (['LF', 'RF'] as const).filter(limb => limb !== crux.limb).map(limb => crux.stance[limb]).filter(foot => foot !== 'hanging')
    return hands.every(hold => hold.panelAngleDeg <= STYLE_CHECK.verticalAngleDeg) && !crux.dynamic &&
      feet.length > 0 && feet.every(foot => isWallSpot(foot) || isHold(foot) && foot.sizeCm <= STYLE_CHECK.smallFootCm)
  }
  if (crux.limb !== 'LH' && crux.limb !== 'RH' || typeof crux.to === 'string') return false
  if (Math.max(crux.stance.LH.panelAngleDeg, crux.stance.RH.panelAngleDeg) <= STYLE_CHECK.verticalAngleDeg) return false
  const starts = problem.filter(hold => hold.role === 'start').flatMap(hold => Array<GenHold>(hold.hands ?? 1).fill(byId.get(hold.holdId)!))
  starts.sort((a, b) => a.position[0] - b.position[0])
  const from = beta.cruxIndex > 0 ? beta.steps[beta.cruxIndex - 1].stance[crux.limb] : starts[crux.limb === 'LH' ? 0 : 1]
  return !!from && distance(from.position, crux.to.position) >= (climber.heightCm + climber.apeIndexCm) * STYLE_CHECK.bigPullSpan
}
