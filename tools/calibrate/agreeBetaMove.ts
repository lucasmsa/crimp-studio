/**
 * How closely solveBeta's hand order matches MoonBoardRNN's BetaMove sequences (ADR-029).
 * BetaMove is itself an algorithm, so this measures agreement, not truth. The same solves
 * also give the mean error against the board's own grades.
 *
 * Data: moonboard_to_json.py on MoonBoardRNN's benchmark_handString_seq_X and
 * nonbenchmark_handString_seq_X, written to data/betamove_benchmark.json and
 * data/betamove_nonbenchmark.json.
 * Run: LIMIT=358 tools/calibrate/run.sh agreeBetaMove   (LIMIT caps the nonbenchmark set)
 */
import fs from 'node:fs'
import path from 'node:path'
import { solveBeta } from '../../packages/route-gen/src/index'
import { CLIMBER, DATA, loadScraped, toSample } from './moonboardProblems'

const read = (name: string): Record<string, string[]> => JSON.parse(fs.readFileSync(path.join(DATA, name), 'utf8'))
const LIMIT = Number(process.env.LIMIT ?? 0)
const nonbenchmark = Object.entries(read('betamove_nonbenchmark.json')).slice(0, LIMIT)
const beta = [...Object.entries(read('betamove_benchmark.json')), ...nonbenchmark]

/** "K5-LH" is column K (index 10), row 5 (index 4) */
const cellOf = (hand: string) => `${hand.charCodeAt(0) - 65},${Number(hand.slice(1, hand.indexOf('-'))) - 1}`
const withoutRepeats = (cells: string[]) => cells.filter((cell, i) => cell !== cells[i - 1])
/** Which start hand moves first is arbitrary, so the two start holds count as a set */
const startsAsSet = (cells: string[]) => [...cells.slice(0, 2).sort(), ...cells.slice(2)]

function lcs(a: string[], b: string[]) {
  const table = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0))
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    table[i][j] = a[i - 1] === b[j - 1] ? table[i - 1][j - 1] + 1 : Math.max(table[i - 1][j], table[i][j - 1])
  return table[a.length][b.length]
}

const scraped = loadScraped()
const rows: { key: string; exact: boolean; order: number; coverage: number; sameHolds: boolean; ms: number; gradeOff: number }[] = []
const unsolved = { unreachable: 0, budget: 0, skipped: 0 }
for (const [key, hands] of beta) {
  const sample = scraped[key] && toSample(key, scraped[key])
  if (!sample) { unsolved.skipped++; continue }
  const began = performance.now()
  const result = solveBeta(sample.holds, sample.wall, CLIMBER)
  const ms = performance.now() - began
  if (!result.ok) { unsolved[result.reason]++; continue }
  const mine = startsAsSet(withoutRepeats(result.handOrder.map((id) => sample.cells[Number(id.slice(1))].join(','))))
  const theirs = startsAsSet(withoutRepeats(hands.map(cellOf)))
  if (process.env.SHOW && rows.length < Number(process.env.SHOW)) console.log(key, 'mine', mine.join(' '), '| theirs', theirs.join(' '), '| skipped', result.skippedHoldIds.join(','))
  rows.push({
    key,
    exact: mine.join(';') === theirs.join(';'),
    order: lcs(mine, theirs) / mine.length,
    coverage: mine.filter((cell) => theirs.includes(cell)).length / theirs.length,
    sameHolds: [...new Set(mine)].sort().join(';') === [...new Set(theirs)].sort().join(';'),
    ms,
    gradeOff: result.grade - sample.grade,
  })
}

const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / (values.length || 1)
const round = (value: number, places = 3) => Math.round(value * 10 ** places) / 10 ** places
const bias = mean(rows.map((row) => row.gradeOff))
const sortedOrder = rows.map((row) => row.order).sort((a, b) => a - b)
console.log(JSON.stringify({
  compared: rows.length,
  unsolved,
  exactOrder: round(mean(rows.map((row) => Number(row.exact)))),
  sameHoldSet: round(mean(rows.map((row) => Number(row.sameHolds)))),
  coverage: round(mean(rows.map((row) => row.coverage))),
  orderAgreementOnSolverHolds: { mean: round(mean(sortedOrder)), p10: round(sortedOrder[Math.floor(sortedOrder.length * 0.1)]), median: round(sortedOrder[Math.floor(sortedOrder.length / 2)]) },
  gradeError: { mean: round(mean(rows.map((row) => Math.abs(row.gradeOff)))), bias: round(bias), withoutBias: round(mean(rows.map((row) => Math.abs(row.gradeOff - bias)))) },
  solveMs: { mean: Math.round(mean(rows.map((row) => row.ms))), max: Math.round(Math.max(...rows.map((row) => row.ms))) },
}, null, 1))
