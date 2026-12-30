/**
 * How often the solver matches hands, puts both feet on one hold, leaves a foot on nothing or crosses the feet or
 * hands, on a saved real wall (ADR-029, amended 2026-12-29). Real climbers' shares: tools/climb-reference/sharing.py.
 *
 * Two readings: the problems the page would set today, and the lines of an earlier run solved again.
 * Run: SAVE=lines.json tools/calibrate/run.sh oddMoves    (sets problems and keeps their lines in data/)
 *      LINES=lines.json tools/calibrate/run.sh oddMoves   (solves those lines again)
 */
import fs from 'node:fs'
import path from 'node:path'
import { generateSolved, isHold, isWallSpot, solveBeta, type BetaStep, type GenHold, type ProblemHold } from '../../packages/route-gen/src/index'
import { freeSlots } from '../../apps/web/src/pages/problems/utils/freeSlots'
import { toGenWall } from '../../apps/web/src/pages/problems/utils/toGenWall'
import { CLIMBER, DATA } from './moonboardProblems'

interface Line { key: string; holds: ProblemHold[]; newHolds: GenHold[]; grade: number }

const CROSSED_CM = 10
const GRADES = (process.env.GRADES ?? '2,3,4,5').split(',').map(Number)
const SEEDS = Number(process.env.SEEDS ?? 8), SEED0 = Number(process.env.SEED0 ?? 0)
const { wall: saved } = JSON.parse(fs.readFileSync(path.join(DATA, process.env.WALL ?? 'real-wall.json'), 'utf8'))
const wall = toGenWall(saved)

const count = { steps: 0, matched: 0, sharedFeet: 0, footOnNothing: 0, crossed: 0, crossedHands: 0, jumps: 0, footLandings: 0, onBareWall: 0 }
function tally(steps: BetaStep[]) {
  for (const { limb, to, stance: { LH, RH, LF, RF }, dynamic } of steps) {
    count.steps++
    if (limb.endsWith('F') && (isHold(to) || isWallSpot(to))) { count.footLandings++; count.onBareWall += Number(isWallSpot(to)) }
    count.jumps += Number(dynamic)
    count.matched += Number(LH.id === RH.id)
    count.crossedHands += Number(LH.position[0] - RH.position[0] > CROSSED_CM)
    count.footOnNothing += Number(LF === 'hanging' || RF === 'hanging')
    if (typeof LF === 'string' || typeof RF === 'string') continue
    count.sharedFeet += Number(LF.id === RF.id)
    count.crossed += Number(LF.position[0] - RF.position[0] > CROSSED_CM)
  }
}

const lines: Line[] = [], seconds: number[] = [], gaps: number[] = []
let failed = 0
if (process.env.LINES) {
  for (const line of JSON.parse(fs.readFileSync(path.join(DATA, process.env.LINES), 'utf8')) as Line[]) {
    const result = solveBeta(line.holds, { ...wall, holds: [...wall.holds, ...line.newHolds] }, CLIMBER)
    if (!result.ok) { failed++; continue }
    lines.push(line)
    tally(result.steps)
    gaps.push(result.grade - line.grade)
  }
} else {
  const slots = process.env.SLOTS === '0' ? [] : freeSlots(saved)
  const seen = new Set<string>()
  for (const targetGrade of GRADES) for (let seed = SEED0 + 1; seed <= SEED0 + SEEDS; seed++) {
    const began = performance.now()
    const result = generateSolved({ wall, slots, climber: CLIMBER, targetGrade, seed })
    seconds.push((performance.now() - began) / 1000)
    if (!result.ok) { failed++; continue }
    const [{ holds, newHolds, grade, steps }] = result.candidates
    const beta = JSON.stringify(steps.map(({ limb, to }) => [limb, typeof to === 'string' ? to : to.id]))
    if (seen.has(beta)) continue
    seen.add(beta)
    lines.push({ key: `V${targetGrade} seed ${seed}`, holds, newHolds, grade })
    tally(steps)
    gaps.push(grade - targetGrade)
  }
  if (process.env.SAVE) fs.writeFileSync(path.join(DATA, process.env.SAVE), JSON.stringify(lines))
}

const share = (part: number) => `${part} (${Math.round(part / count.steps * 100)}%)`
const mean = (values: number[]) => values.length ? Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(2)) : null
console.log(JSON.stringify({
  problems: lines.length, failed, steps: count.steps,
  matched: share(count.matched), sharedFeet: share(count.sharedFeet), footOnNothing: share(count.footOnNothing), crossed: share(count.crossed), crossedHands: share(count.crossedHands), jumps: share(count.jumps),
  footLandingsOnBareWall: `${count.onBareWall} of ${count.footLandings}`,
  [process.env.LINES ? 'gradeChange' : 'gradeOffTarget']: { mean: mean(gaps), meanSize: mean(gaps.map(Math.abs)), largest: mean([Math.max(0, ...gaps.map(Math.abs))]) },
  ...(seconds.length ? { seconds: { mean: mean(seconds), largest: mean([Math.max(...seconds)]) } } : {}),
}, null, 1))
