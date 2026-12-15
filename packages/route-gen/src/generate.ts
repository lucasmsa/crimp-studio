import { disabledStyles, meetsStyle } from './styleCheck'
import { solveBeta } from './beta/solve'
import { BETA } from './config/beta'
import { PENALTY, SAFE_FALL, SEARCH } from './config/search'
import { distance } from './geometry'
import { formatGrade, gradeProblem } from './grade'
import { footCandidates, feetUnder, problemMoves } from './moves'
import { geometricReach, type ReachModel } from './reach'
import { createRng, type Rng } from './rng'
import { NEW_HOLD_SIZES_CM, STYLE_MIX, STYLE_REWARD, STYLE_CHECK } from './config/style'
import type { Move } from './moves'
import type { Candidate, GenerateSolvedFailureCode, GenerateRequest, GenerateResult, GenerateSolvedResult, SolvedCandidate, GenHold, GenSlot, GradeBreakdown, GradeWeights, HoldType, ProblemHold, Style } from './types'

/** Modelled: two start holds a split start takes sit at most this far apart */
const START_SPREAD_CM = 70
/** Modelled: a next hand hold sits at least this much above the hold before it */
const MIN_PROGRESS_CM = 15
/** Modelled: the chance a walk adds a foot under a hand that has fewer than two */
const ADD_FOOT_CHANCE = 0.85
/** A hand hold can be swapped for another this close, the other hold on its own nut included */
const SWAP_RADIUS_CM = 35

/** What the search evolves: start holds, the hand holds in order (the last is the top), and foot holds */
interface Genome {
  starts: { holdId: string; hands: 1 | 2 }[]
  hands: string[]
  feet: string[]
}

interface Scored {
  key: string
  problem: ProblemHold[]
  breakdown: GradeBreakdown
  fitness: number
}

interface Context {
  holds: GenHold[]
  byId: Map<string, GenHold>
  reach: ReachModel
  rng: Rng
  style: Style
  target: number
  weights: Partial<GradeWeights>
  startable: GenHold[]
  wallTopY: number
}

/**
 * Sets problems on the holds a wall already has (ADR-026): a seeded genetic
 * search (ADR-002) for three different problems within a grade of the target,
 * or the nearest grades the wall allows and why.
 */
export function generate(request: GenerateRequest): GenerateResult {
  const prepared = prepareSearch(request)
  if (prepared.reason !== undefined) return { ok: false, nearest: [], reason: prepared.reason }
  const { ctx, ranked } = prepared
  const { targetGrade } = request
  const within = ranked.filter((scored) => Math.abs(scored.breakdown.grade - targetGrade) <= 1)
  if (within.length === 0) {
    const nearest = [...new Set(diverse(ranked).map((scored) => Math.round(scored.breakdown.grade)))].sort((a, b) => a - b)
    return { ok: false, nearest, reason: outOfRange(ranked, targetGrade) }
  }

  return { ok: true, candidates: diverse(within).map((scored) => toCandidate(ctx, scored)) }
}

export function generateSolved(request: GenerateRequest, options: { poolExpansions?: number; onProgress?: (spent: number) => void } = {}): GenerateSolvedResult {
  const pool = options.poolExpansions ?? BETA.poolExpansions
  if (!Number.isSafeInteger(pool) || pool < 0) return { ok: false, code: 'invalid-pool', expansions: 0, reason: 'The expansion pool must be a non-negative safe integer.' }
  const disabled = disabledStyles(request.wall, request.slots)[request.style ?? 'random']
  if (disabled) return { ok: false, code: disabled, expansions: 0, reason: disabled === 'no-overhang'
    ? 'Power needs an overhanging hold or slot.' : 'Technical needs a vertical or slab hold or slot.' }
  const prepared = prepareSearch(request)
  if (prepared.reason !== undefined) return { ok: false, code: prepared.code, expansions: 0, reason: prepared.reason }
  const { ctx, ranked } = prepared
  const preferred = ranked.filter(line => handCount(line.problem) >= 4 && handCount(line.problem) <= 8)
  const shortlist = preferred.length ? preferred : ranked.filter(line => handCount(line.problem) <= 12)
  let expansions = 0
  let passing: { problem: ProblemHold[]; candidate: SolvedCandidate }[] = []
  let closest: SolvedCandidate | undefined
  let solved = false

  const remaining = [...shortlist]
  const tried: Set<string>[] = []
  const gaps: number[] = []

  while (remaining.length && expansions < pool) {
    const line = takeNext(remaining, request.targetGrade, median(gaps))
    const ids = new Set(line.problem.map(hold => hold.holdId))
    if (tried.some(other => jaccardDistance(ids, other) < SEARCH.minDistance)) continue
    tried.push(ids)
    let problem = line.problem
    while (expansions < pool) {
      const beta = solveBeta(problem, { holds: ctx.holds }, request.climber, { maxExpansions: Math.min(BETA.maxExpansions, pool - expansions) })
      expansions += beta.expansions
      options.onProgress?.(expansions / pool)
      if (!beta.ok) break
      const skipped = new Set(beta.skippedHoldIds)
      const kept = problem.filter(hold => hold.role === 'foot' || !skipped.has(hold.holdId))
      if (kept.length !== problem.length) {
        problem = kept
        continue
      }
      solved = true
      gaps.push(beta.grade - line.breakdown.grade)
      if (!meetsStyle(ctx.style, problem, { holds: ctx.holds }, beta, request.climber)) break
      const candidate: SolvedCandidate = {
        ...candidateHolds(ctx, problem), grade: beta.grade, steps: beta.steps, cruxIndex: beta.cruxIndex,
        ...(handCount(problem) < 4 ? { short: true } : {}),
      }
      if (!closest || Math.abs(candidate.grade - request.targetGrade) < Math.abs(closest.grade - request.targetGrade)) closest = candidate
      if (Math.abs(candidate.grade - request.targetGrade) <= 1) passing = diverse([...passing, { problem, candidate }])
      break
    }
    if (passing.length === SEARCH.candidates || expansions >= pool) break
  }
  if (passing.length) return { ok: true, candidates: passing.map(line => line.candidate), expansions }
  if (closest) return { ok: true, candidates: [{ ...closest, offTarget: true }], expansions }
  if (solved) return { ok: false, code: 'no-style', expansions, reason: 'Solved lines did not meet the requested style. Try Random.' }
  return { ok: false, code: 'no-solution', expansions, reason: 'No shortlisted line could be fully solved within the expansion pool.' }
}

/**
 * The next line to solve: the best by fitness once its proxy grade is moved by the
 * gap the solved lines showed between beta and proxy. With no gap yet this is the
 * proxy order, so a repeat run with the same seed solves the same lines.
 */
function takeNext(remaining: Scored[], target: number, gap: number): Scored {
  const corrected = (line: Scored) => line.fitness + Math.abs(line.breakdown.grade - target) - Math.abs(line.breakdown.grade + gap - target)
  const best = remaining.reduce((pick, line, i) => (corrected(line) > corrected(remaining[pick]) ? i : pick), 0)
  return remaining.splice(best, 1)[0]
}

function median(values: number[]): number {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const mid = sorted.length >> 1
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

function handCount(problem: ProblemHold[]): number {
  return new Set(problem.filter(hold => hold.role !== 'foot').map(hold => hold.holdId)).size
}

function prepareSearch({ wall, climber, targetGrade, seed, weights = {}, slots = [], style = 'random' }: GenerateRequest): { ctx: Context; ranked: Scored[]; reason?: never } | { reason: string; code: GenerateSolvedFailureCode } {
  const reach = geometricReach(climber)
  const rng = createRng(seed)
  /* Drawn before the search and from the same seed: a request without slots
     searches exactly as before, and one with them is as repeatable (ADR-027) */
  const holds = [...wall.holds, ...slots.flatMap((slot) => newHoldsOn(slot, style, rng))]
  const startable = holds.filter((hold) => reach.canReach({ hand: null, feet: [] }, hold))
  const refusal = refuseUpFront(holds, startable, reach)
  if (refusal) return refusal

  const ctx: Context = {
    holds,
    byId: new Map(holds.map((hold) => [hold.id, hold])),
    reach,
    rng,
    style,
    target: targetGrade,
    weights,
    startable,
    wallTopY: Math.max(...holds.map((hold) => hold.position[1])),
  }

  const archive = search(ctx)
  const ranked = [...archive.values()].sort(byFitness)
  if (ranked.length === 0) {
    return { code: 'no-line', reason: 'No line on this wall gets past its start: no hold sits within a move of the holds reachable from the floor.' }
  }

  return { ctx, ranked }
}

/**
 * The holds a free nut could get: two different types drawn from the style's
 * mix, each in a drawn size, so the search can pick an easier hold where a line
 * needs one. A problem uses a nut at most once (see slotClash).
 */
function newHoldsOn(slot: GenSlot, style: Style, rng: Rng): GenHold[] {
  const first = drawType(STYLE_MIX[style], rng)
  const second = drawType({ ...STYLE_MIX[style], [first]: 0 }, rng)
  return [first, second].map((type) => {
    const sizeCm = rng.pick(NEW_HOLD_SIZES_CM)
    return { id: `new:${slot.id}:${type}:${sizeCm}`, slotId: slot.id, type, sizeCm, position: slot.position, panelAngleDeg: slot.panelAngleDeg }
  })
}

function drawType(weights: Partial<Record<HoldType, number>>, rng: Rng): HoldType {
  const mix = (Object.entries(weights) as [HoldType, number][]).filter(([, weight]) => weight > 0)
  let draw = rng.next() * mix.reduce((sum, [, weight]) => sum + weight, 0)
  return mix.find(([, weight]) => (draw -= weight) < 0)?.[0] ?? mix[0][0]
}

/** Whether a hold sits on a free nut one of these holds already takes */
function onTakenSlot(ctx: Context, hold: GenHold, ids: Iterable<string>): boolean {
  if (hold.slotId === undefined) return false
  for (const id of ids) if (ctx.byId.get(id)!.slotId === hold.slotId) return true
  return false
}

/** Two of the problem's holds on one free nut, which no wall allows */
function slotClash(ctx: Context, ids: string[]): boolean {
  const slots = ids.map((id) => ctx.byId.get(id)!.slotId).filter((slot) => slot !== undefined)
  return new Set(slots).size !== slots.length
}

function refuseUpFront(holds: GenHold[], startable: GenHold[], reach: ReachModel): { reason: string; code: GenerateSolvedFailureCode } | null {
  if (holds.length < SEARCH.minHandHolds) {
    return { code: 'too-few-holds', reason: `The wall has ${holds.length} hold${holds.length === 1 ? '' : 's'}; a problem needs at least ${SEARCH.minHandHolds}: a start, a move and a top.` }
  }
  if (startable.length === 0) {
    const lowest = Math.min(...holds.map((hold) => hold.position[1]))
    return { code: 'no-start', reason: `No hold is low enough to start from the floor: the lowest sits at ${metres(lowest)} m, and starts for a ${reach.climber.heightCm} cm climber sit at most ${metres(reach.startReachCm)} m up.` }
  }
  return null
}

function outOfRange(ranked: Scored[], target: number): string {
  const grades = ranked.map((scored) => scored.breakdown.grade)
  const asked = formatGrade(target)
  if (target > Math.max(...grades)) {
    return `No problem near ${asked} on this wall: the hardest line the search found is about ${formatGrade(Math.max(...grades))}. Smaller holds, longer moves or a steeper panel would raise it.`
  }
  return `No problem near ${asked} on this wall: every line it found is at least about ${formatGrade(Math.min(...grades))}. Bigger holds or shorter moves would bring it down.`
}

const metres = (cm: number) => (cm / 100).toFixed(1)

function search(ctx: Context): Map<string, Scored> {
  const archive = new Map<string, Scored>()
  const consider = (genome: Genome): Scored | null => {
    const repaired = repair(ctx, genome)
    if (!repaired) return null
    const key = keyOf(repaired)
    const known = archive.get(key)
    if (known) return known
    const scored = evaluate(ctx, repaired, key)
    archive.set(key, scored)
    return scored
  }

  let population: { genome: Genome; scored: Scored }[] = []
  for (let attempt = 0; population.length < SEARCH.population && attempt < SEARCH.population * 5; attempt++) {
    const genome = grow(ctx, { starts: randomStart(ctx), hands: [], feet: [] }, 0)
    const scored = consider(genome)
    if (scored) population.push({ genome: repair(ctx, genome)!, scored })
  }
  if (population.length === 0) return archive

  for (let generation = 0; generation < SEARCH.generations; generation++) {
    population.sort((a, b) => byFitness(a.scored, b.scored))
    const next = population.slice(0, SEARCH.elite)
    for (let attempt = 0; next.length < SEARCH.population && attempt < SEARCH.population * 10; attempt++) {
      const mother = tournament(ctx, population).genome
      const father = tournament(ctx, population).genome
      let child = ctx.rng.next() < 0.5 ? crossover(ctx, mother, father) : clone(mother)
      if (ctx.rng.next() < SEARCH.mutationRate) child = mutate(ctx, child)
      const scored = consider(child)
      if (scored) next.push({ genome: repair(ctx, child)!, scored })
    }
    population = next
  }
  return archive
}

function byFitness(a: Scored, b: Scored): number {
  return b.fitness - a.fitness || a.key.localeCompare(b.key)
}

function tournament(ctx: Context, population: { genome: Genome; scored: Scored }[]) {
  let best = ctx.rng.pick(population)
  for (let i = 1; i < SEARCH.tournament; i++) {
    const rival = ctx.rng.pick(population)
    if (byFitness(rival.scored, best.scored) < 0) best = rival
  }
  return best
}

function randomStart(ctx: Context): Genome['starts'] {
  const first = ctx.rng.pick(ctx.startable)
  if (ctx.rng.next() < 0.5) return [{ holdId: first.id, hands: 2 }]
  const partners = ctx.startable.filter((hold) => hold.id !== first.id && !onTakenSlot(ctx, hold, [first.id]) && distance(hold.position, first.position) <= START_SPREAD_CM)
  if (partners.length === 0) return [{ holdId: first.id, hands: 2 }]
  return [{ holdId: first.id, hands: 1 }, { holdId: ctx.rng.pick(partners).id, hands: 1 }]
}

/** Keeps the first `keep` hand holds and walks on from there, upward, until no hold is in reach or it tops out */
function grow(ctx: Context, genome: Genome, keep: number): Genome {
  const hands = genome.hands.slice(0, keep)
  const feet = new Set(genome.feet)
  const used = new Set([...genome.starts.map((start) => start.holdId), ...hands])
  const startHolds = genome.starts.map((start) => ctx.byId.get(start.holdId)!)
  let current = hands.length ? ctx.byId.get(hands.at(-1)!)! : [...startHolds].sort((a, b) => b.position[1] - a.position[1])[0]

  while (hands.length < SEARCH.maxHandHolds) {
    addFootUnder(ctx, current, feet, used)
    const stance = { hand: current, feet: feetUnder(current, holdsOf(ctx, feet), ctx.reach.climber) }
    const options = ctx.holds.filter((hold) =>
      !used.has(hold.id) && !feet.has(hold.id) && !onTakenSlot(ctx, hold, [...used, ...feet]) &&
      hold.position[1] >= current.position[1] + MIN_PROGRESS_CM &&
      ctx.reach.canReach(stance, hold))
    if (options.length === 0) break

    current = ctx.rng.pick(options)
    hands.push(current.id)
    used.add(current.id)
    if (ctx.rng.next() < topOutChance(ctx, current)) break
  }
  return { starts: genome.starts, hands, feet: [...feet] }
}

/** More likely to top out the nearer the wall's top the walk gets */
function topOutChance(ctx: Context, hold: GenHold): number {
  const span = ctx.reach.moveSpanCm
  return 0.03 + 0.8 * Math.min(1, Math.max(0, (hold.position[1] - (ctx.wallTopY - span)) / span))
}

function addFootUnder(ctx: Context, hand: GenHold, feet: Set<string>, used: Set<string>): void {
  if (footCandidates(hand, holdsOf(ctx, feet), ctx.reach.climber).length >= 2) return
  if (ctx.rng.next() >= ADD_FOOT_CHANCE) return
  const options = footCandidates(hand, ctx.holds.filter((hold) => !used.has(hold.id) && !feet.has(hold.id) && !onTakenSlot(ctx, hold, [...used, ...feet])), ctx.reach.climber)
  if (options.length) feet.add(ctx.rng.pick(options).id)
}

function holdsOf(ctx: Context, ids: Iterable<string>): GenHold[] {
  return [...ids].map((id) => ctx.byId.get(id)!)
}

/**
 * Cuts a problem back to its last reachable move, drops foot holds that are also
 * hand holds, and refuses one with fewer than a start, a move and a top.
 */
function repair(ctx: Context, genome: Genome): Genome | null {
  const handIds = new Set([...genome.starts.map((start) => start.holdId), ...genome.hands])
  if (handIds.size !== genome.starts.length + genome.hands.length) return null
  const feet = genome.feet.filter((id) => !handIds.has(id))
  if (slotClash(ctx, [...handIds, ...feet])) return null
  const moves = problemMoves(problemOf({ ...genome, feet }), { holds: ctx.holds }, ctx.reach.climber)
  const firstMiss = moves.findIndex((move) => !ctx.reach.canReach(move.stance, move.to))
  if (firstMiss !== -1 && firstMiss < genome.starts.length) return null
  const hands = firstMiss === -1 ? genome.hands : genome.hands.slice(0, firstMiss - genome.starts.length)
  if (hands.length === 0 || genome.starts.length + hands.length < SEARCH.minHandHolds) return null
  return { starts: genome.starts, hands, feet }
}

function problemOf(genome: Genome): ProblemHold[] {
  return [
    ...genome.starts.map((start): ProblemHold => ({ holdId: start.holdId, role: 'start', hands: start.hands })),
    ...genome.hands.map((holdId, i): ProblemHold => ({ holdId, role: i === genome.hands.length - 1 ? 'top' : 'hand' })),
    ...genome.feet.map((holdId): ProblemHold => ({ holdId, role: 'foot' })),
  ]
}

function keyOf(genome: Genome): string {
  const starts = genome.starts.map((start) => `${start.holdId}x${start.hands}`).join(',')
  return `${starts}|${genome.hands.join(',')}|${[...genome.feet].sort().join(',')}`
}

/** Closeness to the target grade, less the quality penalties (PRD: quality rules) */
function evaluate(ctx: Context, genome: Genome, key: string): Scored {
  const problem = problemOf(genome)
  const wall = { holds: ctx.holds }
  const breakdown = gradeProblem(problem, wall, ctx.reach.climber, ctx.weights)
  const moves = problemMoves(problem, wall, ctx.reach.climber)
  const handMoves = moves.filter((move) => move.from)

  const standing = new Set(moves.flatMap((move) => move.stance.feet.map((foot) => foot.id)))
  const unusedFeet = genome.feet.filter((id) => !standing.has(id)).length
  const awkward = handMoves.filter((move) => move.crossed || move.down).length
  const unsafe = handMoves.filter((move, i) => {
    const score = Object.values(breakdown.moves[i].contributions).reduce((sum, value) => sum + value, 0)
    return move.from!.position[1] > SAFE_FALL.heightCm && move.to.panelAngleDeg >= SAFE_FALL.steepDeg && score > breakdown.grade
  }).length
  const topY = ctx.byId.get(genome.hands.at(-1)!)!.position[1]
  const shortTopMetres = Math.max(0, ctx.wallTopY - topY - ctx.reach.moveSpanCm / 2) / 100

  const used = [...genome.starts.map((start) => start.holdId), ...genome.hands, ...genome.feet]
  /* The share, not the count: a cost per hold would make every new hold a reason to stop early */
  const newShare = used.filter((id) => ctx.byId.get(id)!.slotId !== undefined).length / used.length

  const fitness = -Math.abs(breakdown.grade - ctx.target) -
    unusedFeet * PENALTY.unusedHold -
    awkward * PENALTY.awkwardMove -
    unsafe * PENALTY.unsafeCrux -
    shortTopMetres * PENALTY.shortTopPerMetre -
    newShare * PENALTY.newHoldShare +
    STYLE_REWARD * styleFit(ctx, genome, handMoves)

  return { key, problem, breakdown, fitness }
}

function clone(genome: Genome): Genome {
  return { starts: [...genome.starts], hands: [...genome.hands], feet: [...genome.feet] }
}

/** The mother's line up to a hold both lines share, then the father's line from there */
function crossover(ctx: Context, mother: Genome, father: Genome): Genome {
  const shared = mother.hands.filter((id) => father.hands.includes(id))
  if (shared.length === 0) return clone(mother)
  const joint = ctx.rng.pick(shared)
  const head = mother.hands.slice(0, mother.hands.indexOf(joint) + 1)
  const tail = father.hands.slice(father.hands.indexOf(joint) + 1)
  return { starts: mother.starts, hands: [...head, ...tail], feet: [...new Set([...mother.feet, ...father.feet])] }
}

function mutate(ctx: Context, genome: Genome): Genome {
  switch (ctx.rng.int(5)) {
    case 0:
      return grow(ctx, genome, ctx.rng.int(genome.hands.length))
    case 1: {
      if (genome.feet.length === 0) return grow(ctx, genome, ctx.rng.int(genome.hands.length))
      const drop = ctx.rng.pick(genome.feet)
      return { ...genome, feet: genome.feet.filter((id) => id !== drop) }
    }
    case 2: {
      const hand = ctx.byId.get(ctx.rng.pick([...genome.starts.map((start) => start.holdId), ...genome.hands]))!
      const used = new Set([...genome.starts.map((start) => start.holdId), ...genome.hands, ...genome.feet])
      const options = footCandidates(hand, ctx.holds.filter((hold) => !used.has(hold.id) && !onTakenSlot(ctx, hold, used)), ctx.reach.climber)
      return options.length ? { ...genome, feet: [...genome.feet, ctx.rng.pick(options).id] } : genome
    }
    case 3:
      return swapHand(ctx, genome)
    default:
      return grow(ctx, { starts: randomStart(ctx), hands: [], feet: [] }, 0)
  }
}

/**
 * Swaps one hand hold for another close by. A random walk up a tall wall almost
 * always passes one hard hold, and the grade is set by its crux; regrowing the
 * whole tail rarely fixes that, a swap of the one hold does
 */
function swapHand(ctx: Context, genome: Genome): Genome {
  if (genome.hands.length === 0) return genome
  const index = ctx.rng.int(genome.hands.length)
  const current = ctx.byId.get(genome.hands[index])!
  const used = [...genome.starts.map((start) => start.holdId), ...genome.hands, ...genome.feet].filter((id) => id !== current.id)
  const options = ctx.holds.filter((hold) =>
    hold.id !== current.id && !used.includes(hold.id) && !onTakenSlot(ctx, hold, used) &&
    distance(hold.position, current.position) <= SWAP_RADIUS_CM)
  if (options.length === 0) return genome
  const hands = [...genome.hands]
  hands[index] = ctx.rng.pick(options).id
  return { ...genome, hands }
}

/** The best problems that share at most half their holds with any better one */
function diverse<T extends { problem: ProblemHold[] }>(ranked: T[]): T[] {
  const picked: T[] = []
  for (const scored of ranked) {
    const ids = new Set(scored.problem.map((hold) => hold.holdId))
    if (picked.every((other) => jaccardDistance(ids, new Set(other.problem.map((hold) => hold.holdId))) >= SEARCH.minDistance)) {
      picked.push(scored)
    }
    if (picked.length === SEARCH.candidates) break
  }
  return picked
}

function jaccardDistance(a: Set<string>, b: Set<string>): number {
  const shared = [...a].filter((id) => b.has(id)).length
  return 1 - shared / new Set([...a, ...b]).size
}

/** How far a problem is in its style, 0 to 1: its share of the style's hand holds, or for Dynamic how far its moves reach */
function styleFit(ctx: Context, genome: Genome, handMoves: Move[]): number {
  const hands = holdsOf(ctx, [...genome.starts.map((start) => start.holdId), ...genome.hands])
  const share = (type: HoldType) => hands.filter((hold) => hold.type === type).length / hands.length
  switch (ctx.style) {
    case 'crimps':
      return share('crimp')
    case 'slopers':
      return share('sloper')
    case 'power':
      return hands.filter(hold => hold.panelAngleDeg > STYLE_CHECK.verticalAngleDeg).length / hands.length
    case 'technical':
      return hands.filter(hold => hold.panelAngleDeg <= STYLE_CHECK.verticalAngleDeg).length / hands.length
    case 'dynamic':
      return handMoves.reduce((sum, move) => sum + Math.min(1, distance(move.from!.position, move.to.position) / ctx.reach.moveSpanCm), 0) /
        Math.max(1, handMoves.length)
    default:
      return 0
  }
}

function toCandidate(ctx: Context, scored: Scored): Candidate {
  return { ...candidateHolds(ctx, scored.problem), grade: scored.breakdown.grade, breakdown: scored.breakdown }
}

function candidateHolds(ctx: Context, problem: ProblemHold[]): Pick<Candidate, 'holds' | 'newHolds'> {
  const newHolds = problem.flatMap((hold) => {
    const held = ctx.byId.get(hold.holdId)!
    return held.slotId === undefined ? [] : [held]
  })
  return { holds: problem, newHolds }
}
