import { BETA } from '../config/beta'
import type { Climber, GenHold, GenWall, ProblemHold } from '../types'
import { betaGrade, avoidanceOf, stepCost, stepDifficulty } from './difficulty'
import { MinHeap } from './heap'
import { viewsOf } from './facing'
import { fitPose } from './skeleton'
import { pressFeet } from './pressFeet'
import { isOnWall, isWallSpot, LIMBS, type BetaResult, type BetaStep, type Contacts, type FootContact, type Pose } from './types'

interface Node { stance: Contacts; key: string; cost: number; priority: number; sequence: number; parent?: Node; step?: BetaStep }
/** Fitted poses by stance. Solves may share one only on the same wall and climber. */
export type PoseCache = Map<string, Pose | null>
const keyOf = (stance: Contacts) => JSON.stringify(LIMBS.map(limb => { const at = stance[limb]; return isOnWall(at) ? [isWallSpot(at) ? 1 : 0, at.id] : [at] }))

/** A* over one-limb contact changes. The budget counts expanded stances, never elapsed time. */
export function solveBeta(problem: ProblemHold[], wall: GenWall, climber: Climber, options: { maxExpansions?: number; poses?: PoseCache } = {}): BetaResult {
  const budget = options.maxExpansions ?? BETA.maxExpansions
  const fail = (reason: 'budget' | 'unreachable', expansions = 0): BetaResult => ({ ok: false, reason, expansions })
  if (!Number.isInteger(budget) || budget < 0) return fail('budget')
  const byId = new Map(wall.holds.map(hold => [hold.id, hold]))
  if (problem.some(hold => !byId.has(hold.holdId))) return fail('unreachable')
  const starts = problem.filter(hold => hold.role === 'start').flatMap(hold => Array<GenHold>(hold.hands ?? 1).fill(byId.get(hold.holdId)!))
  const tops = problem.filter(hold => hold.role === 'top')
  if (starts.length !== 2 || tops.length !== 1) return fail('unreachable')
  const top = tops[0].holdId
  const hands = problem.filter(hold => hold.role !== 'foot').map(hold => byId.get(hold.holdId)!)
  const feet: FootContact[] = ['floor', ...problem.map(hold => byId.get(hold.holdId)!), 'hanging']
  starts.sort((a, b) => a.position[0] - b.position[0])
  const handIds = new Set(hands.map(hold => hold.id))
  // A foot takes a hand hold only once both hands are above it.
  const blocked = ({ LH, RH, LF, RF }: Contacts) => [LF, RF].some(foot => typeof foot !== 'string' && handIds.has(foot.id) &&
    foot.position[1] >= Math.min(LH.position[1], RH.position[1]))
  const cache: PoseCache = options.poses ?? new Map(), viewAt = viewsOf(wall.panels)
  const poseOf = (stance: Contacts, extra = 0, limb: typeof LIMBS[number] = 'LH') => {
    const key = keyOf(stance) + (extra ? limb : '')
    if (!cache.has(key)) cache.set(key, fitPose(stance, climber, extra, limb, viewAt))
    return cache.get(key)!
  }
  const press = (start: Contacts, steps: BetaStep[]) => pressFeet(start, steps, wall, new Set(problem.map(hold => hold.holdId)), climber,
    (stance, jumping) => jumping ? poseOf(stance, climber.heightCm * BETA.jumpReachPerHeight, jumping) : poseOf(stance))
  const open = new MinHeap<Node>(), costs = new Map<string, number>()
  let sequence = 0, expansions = 0
  // Each unmatched hand needs at least one move, each costing at least baseCost.
  const heuristic = (stance: Contacts) => Number(stance.LH.id !== top) * BETA.baseCost + Number(stance.RH.id !== top) * BETA.baseCost
  const enqueue = (stance: Contacts, cost: number, parent?: Node, step?: BetaStep) => {
    const key = keyOf(stance)
    if (cost >= (costs.get(key) ?? Infinity)) return
    costs.set(key, cost)
    open.push({ stance, key, cost, priority: cost + heuristic(stance), sequence: sequence++, parent, step })
  }
  const floorStart: Contacts = { LH: starts[0], RH: starts[1], LF: 'floor', RF: 'floor' }
  // A reachable floor start makes later foot placements explicit moves in the beta.
  if (poseOf(floorStart)) enqueue(floorStart, 0)
  else for (const LF of feet.filter(foot => foot !== 'hanging')) for (const RF of feet.filter(foot => foot !== 'hanging')) {
    const stance = { LH: starts[0], RH: starts[1], LF, RF }
    if (!blocked(stance) && poseOf(stance)) enqueue(stance, 0)
  }
  while (open.size) {
    const node = open.pop()
    if (node.cost !== costs.get(node.key)) continue
    if (node.stance.LH.id === top && node.stance.RH.id === top) return result(node, problem, expansions, press)
    if (expansions >= budget) return fail('budget', expansions)
    expansions++
    for (const limb of LIMBS) for (const to of limb.endsWith('H') ? hands : feet) {
      if (to === node.stance[limb]) continue
      const stance = { ...node.stance, [limb]: to } as Contacts
      if (blocked(stance)) continue
      let pose = poseOf(stance), dynamic = false
      if (!pose && limb.endsWith('H')) {
        pose = poseOf(stance, climber.heightCm * BETA.jumpReachPerHeight, limb)
        dynamic = true
      }
      if (!pose) continue
      const difficulty = stepDifficulty(stance, pose, limb, dynamic, climber)
      const step = { limb, to, difficulty, dynamic, stance }
      enqueue(stance, node.cost + stepCost(difficulty, dynamic) + avoidanceOf(stance, pose), node, step)
    }
  }
  return fail('unreachable', expansions)
}

function result(node: Node, problem: ProblemHold[], expansions: number, press: (start: Contacts, steps: BetaStep[]) => BetaStep[]): BetaResult {
  const planned: BetaStep[] = []
  let cursor = node
  while (cursor.parent) { planned.push(cursor.step!); cursor = cursor.parent }
  planned.reverse()
  const steps = press(cursor.stance, planned)
  const handOrder = [cursor.stance.LH.id, cursor.stance.RH.id, ...steps.filter(step => step.limb.endsWith('H')).map(step => (step.to as GenHold).id)]
  const used = new Set([...handOrder, ...[cursor.stance.LF, cursor.stance.RF, ...planned.map(step => step.to)].filter(isOnWall).map(to => to.id)])
  const cruxIndex = steps.reduce((best, step, i) => best < 0 || step.difficulty > steps[best].difficulty ? i : best, -1)
  return { ok: true, start: cursor.stance, steps, handOrder, skippedHoldIds: problem.filter(hold => hold.role === 'foot' ? !used.has(hold.holdId) : !handOrder.includes(hold.holdId)).map(hold => hold.holdId), grade: betaGrade(steps), cruxIndex, expansions }
}
