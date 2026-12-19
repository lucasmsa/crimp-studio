/**
 * Real MoonBoard problems next to generated ones on the same board, as grid cells, for
 * the real-vs-generated check (ADR-030). The generator only ever sees the board's holes.
 * Run: PER_GRADE=40 tools/calibrate/run.sh generatedVsReal   (writes data/generatedVsReal.json)
 */
import fs from 'node:fs'
import path from 'node:path'
import { generateSolved, moveLogit, moveFeatures, type GenHold, type MoveModel } from '../../packages/route-gen/src/index'
import { CLIMBER, DATA, boardCm, boardHolds, cellOfBoardHold, isHeldOut, loadScraped, toSample } from './moonboardProblems'

const PER_GRADE = Number(process.env.PER_GRADE ?? 40)
const GRADES = [3, 4, 5, 6, 7, 8]
const wall = { holds: boardHolds() }

/* MODEL=moveModel.json runs the learned scorer; PICK and FIT override LEARNED, RESULT names the output */
const moveModel: (MoveModel & { checks: { history: [number, number][]; to: [number, number]; grade: number; logit: number }[] }) | undefined =
  process.env.MODEL ? JSON.parse(fs.readFileSync(path.join(DATA, process.env.MODEL), 'utf8')) : undefined
if (moveModel) {
  if (process.env.PICK) moveModel.pickPower = Number(process.env.PICK)
  if (process.env.FIT) moveModel.fitnessWeight = Number(process.env.FIT)
  const cm = new Map(wall.holds.map((hold) => [boardCm(cellOfBoardHold(hold.id)).join(), hold]))
  const at = (spot: [number, number]): GenHold => cm.get(spot.join())!
  for (const check of moveModel.checks) {
    const got = moveLogit(moveModel, moveFeatures(check.history.map(at), at(check.to), check.grade))
    if (Math.abs(got - check.logit) > 0.02) throw new Error(`scorer differs from training: ${got} vs ${check.logit}`)
  }
}

const real = Object.entries(loadScraped()).flatMap(([key, problem]) => {
  const sample = toSample(key, problem)
  if (!sample || !GRADES.includes(sample.grade)) return []
  return [{ grade: sample.grade, start: problem.start, mid: problem.mid, end: problem.end, heldOut: isHeldOut(problem) }]
})

const gen: { grade: number; seed: number; got: number; start: number[][]; mid: number[][]; end: number[][]; secs: number }[] = []
for (const grade of GRADES) {
  for (let seed = 1; seed <= PER_GRADE; seed++) {
    const began = performance.now()
    const result = generateSolved({ wall, climber: CLIMBER, targetGrade: grade, seed, moveModel })
    const secs = (performance.now() - began) / 1000
    if (!result.ok) { console.log('fail', grade, seed, result.code); continue }
    const c = result.candidates[0]
    const cells = (role: string) => c.holds.filter((h) => h.role === role).map((h) => cellOfBoardHold(h.holdId))
    gen.push({ grade, seed, got: c.grade, start: cells('start'), mid: cells('hand'), end: cells('top'), secs })
  }
  console.log('grade', grade, 'done', gen.filter((g) => g.grade === grade).length)
}
fs.writeFileSync(path.join(DATA, process.env.RESULT ?? 'generatedVsReal.json'), JSON.stringify({ real, gen }))
console.log('within one grade', (gen.filter((g) => Math.abs(g.got - g.grade) <= 1).length / gen.length).toFixed(3))
console.log('real', real.length, 'gen', gen.length, 'mean secs', (gen.reduce((s, g) => s + g.secs, 0) / gen.length).toFixed(1))
