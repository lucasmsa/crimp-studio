/**
 * Real MoonBoard problems next to generated ones on the same board, as grid cells, for
 * the real-vs-generated check (ADR-030). The generator only ever sees the board's holes.
 * Run: PER_GRADE=40 tools/calibrate/run.sh generatedVsReal   (writes data/generatedVsReal.json)
 */
import fs from 'node:fs'
import path from 'node:path'
import { generateSolved } from '../../packages/route-gen/src/index'
import { CLIMBER, DATA, boardHolds, cellOfBoardHold, isHeldOut, loadScraped, toSample } from './moonboardProblems'

const PER_GRADE = Number(process.env.PER_GRADE ?? 40)
const GRADES = [3, 4, 5, 6, 7, 8]
const wall = { holds: boardHolds() }

const real = Object.entries(loadScraped()).flatMap(([key, problem]) => {
  const sample = toSample(key, problem)
  if (!sample || !GRADES.includes(sample.grade)) return []
  return [{ grade: sample.grade, start: problem.start, mid: problem.mid, end: problem.end, heldOut: isHeldOut(problem) }]
})

const gen: { grade: number; seed: number; got: number; start: number[][]; mid: number[][]; end: number[][]; secs: number }[] = []
for (const grade of GRADES) {
  for (let seed = 1; seed <= PER_GRADE; seed++) {
    const began = performance.now()
    const result = generateSolved({ wall, climber: CLIMBER, targetGrade: grade, seed })
    const secs = (performance.now() - began) / 1000
    if (!result.ok) { console.log('fail', grade, seed, result.code); continue }
    const c = result.candidates[0]
    const cells = (role: string) => c.holds.filter((h) => h.role === role).map((h) => cellOfBoardHold(h.holdId))
    gen.push({ grade, seed, got: c.grade, start: cells('start'), mid: cells('hand'), end: cells('top'), secs })
  }
  console.log('grade', grade, 'done', gen.filter((g) => g.grade === grade).length)
}
fs.writeFileSync(path.join(DATA, 'generatedVsReal.json'), JSON.stringify({ real, gen }))
console.log('real', real.length, 'gen', gen.length, 'mean secs', (gen.reduce((s, g) => s + g.secs, 0) / gen.length).toFixed(1))
