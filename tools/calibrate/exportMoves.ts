/**
 * Hand holds of the training problems, in climbing order, for the move scorer (ADR-031).
 * Positions are cm on the board face; the held-out fifth is left out.
 * Run: tools/calibrate/run.sh exportMoves   (writes data/moves.json)
 */
import fs from 'node:fs'
import path from 'node:path'
import { DATA, boardCm, isHeldOut, loadScraped, toSample } from './moonboardProblems'

let heldOut = 0
const train = Object.entries(loadScraped()).flatMap(([key, problem]) => {
  const sample = toSample(key, problem)
  if (!sample) return []
  if (isHeldOut(problem)) { heldOut++; return [] }
  return [{ grade: sample.grade, hands: sample.cells.map(boardCm) }]
})

const board = Array.from({ length: 18 }, (_, y) => Array.from({ length: 11 }, (_, x) => boardCm([x, y]))).flat()
fs.writeFileSync(path.join(DATA, 'moves.json'), JSON.stringify({ board, train }))
console.log('train', train.length, 'held out', heldOut)
