/**
 * Fits route-gen's grade weights and crux temperature to MoonBoard 2016 problems
 * (ADR-028) by running gradeProblem itself, so the numbers mean what the app computes.
 *
 * Data: MoonBoardRNN (github.com/jrchang612/MoonBoardRNN), converted with
 * moonboard_to_json.py into tools/calibrate/data/, which git ignores.
 * Run: tools/calibrate/run.sh fitMoonboard
 */
import fs from 'node:fs'
import path from 'node:path'
import { DEFAULT_WEIGHTS, FONT_BY_V, gradeProblem, type GenHold, type GradeWeights, type ProblemHold } from '../../packages/route-gen/src/index'
import { CRUX_TEMPERATURE } from '../../packages/route-gen/src/config/grading'
import { nelderMead } from './nelderMead'

const DATA = process.env.CALIBRATE_DATA ?? path.resolve('tools/calibrate/data')
const CLIMBER = { heightCm: 175, apeIndexCm: 0 }

/* Board geometry. 40 degrees: the 2016 setup predates the 25 degree option (2017).
   Kickboard 370 mm (Moon's build guide). Hole grid 20 cm with 22 cm between rows 6-7
   and 12-13 where plywood sheets meet: a Mountain Project forum post, unverified */
const ANGLE_DEG = 40
const KICKBOARD_CM = 37
const COLUMN_CM = 20
const rowAlongBoardCm = (row: number) => row * 20 + (row >= 6 ? 2 : 0) + (row >= 12 ? 2 : 0)

/* The expert's 0 to 9 hold score onto holdDifficulty's scale, where a jug is 0 and the
   hardest small crimp 0.8 x 1.6 = 1.28. A modelled mapping, not a measurement */
const HARDEST = 1.28
const difficultyOf = (score: number) => (score / 9) * HARDEST

/* Font to V: inverted from FONT_BY_V, plus Duh and Chang 2021 who map 6C and 6C+ to V5
   and 7B and 7B+ to V8 (arXiv 2102.01788). 6B (9 problems) has no entry and is dropped */
const V_BY_FONT: Record<string, number> = { ...Object.fromEntries(FONT_BY_V.map((font, v) => [font, v])), '6C': 5, '7B': 8 }

interface Scraped {
  start: [number, number][]
  mid: [number, number][]
  end: [number, number][]
  grade: string
  repeats: number
  is_benchmark: boolean
}

function readScores(file: string): Map<string, number> {
  const rows = fs.readFileSync(file, 'utf8').replace(/^﻿/, '').trim().split('\n').slice(1)
  return new Map(rows.map((row) => {
    const [x, y, score] = row.split(',').map(Number)
    return [`${x},${y}`, score]
  }))
}

const left = readScores(path.join(DATA, 'moonboardrnn/raw_data/HoldFeature2016LeftHand.csv'))
const right = readScores(path.join(DATA, 'moonboardrnn/raw_data/HoldFeature2016RightHand.csv'))

function holdAt([x, y]: [number, number], id: string): GenHold {
  const along = rowAlongBoardCm(y)
  const angle = (ANGLE_DEG * Math.PI) / 180
  const score = ((left.get(`${x},${y}`) ?? 0) + (right.get(`${x},${y}`) ?? 0)) / 2
  return {
    id,
    type: 'crimp',
    sizeCm: 10,
    position: [x * COLUMN_CM, KICKBOARD_CM + along * Math.cos(angle), along * Math.sin(angle)],
    panelAngleDeg: ANGLE_DEG,
    difficulty: difficultyOf(score),
  }
}

interface Sample { key: string; grade: number; holds: ProblemHold[]; wall: { holds: GenHold[] } }

/** One problem as route-gen reads it: hands in height order, the marked holds usable as feet */
function toSample(key: string, problem: Scraped): Sample | null {
  const grade = V_BY_FONT[problem.grade]
  if (grade === undefined || problem.start.length > 2 || problem.end.length !== 1) return null
  const byHeight = (a: [number, number], b: [number, number]) => a[1] - b[1] || a[0] - b[0]
  const starts = [...problem.start].sort(byHeight)
  const mids = [...problem.mid].sort(byHeight)
  const all = [...starts, ...mids, ...problem.end]
  const hands = all.map((at, i) => holdAt(at, `h${i}`))
  const feet = all.map((at, i) => holdAt(at, `f${i}`))
  const holds: ProblemHold[] = [
    ...starts.map((_, i): ProblemHold => ({ holdId: `h${i}`, role: 'start', hands: starts.length === 1 ? 2 : 1 })),
    ...mids.map((_, i): ProblemHold => ({ holdId: `h${starts.length + i}`, role: 'hand' })),
    { holdId: `h${all.length - 1}`, role: 'top' },
    ...feet.map((foot): ProblemHold => ({ holdId: foot.id, role: 'foot' })),
  ]
  return { key, grade, holds, wall: { holds: [...hands, ...feet] } }
}

const scraped: Record<string, Scraped> = JSON.parse(fs.readFileSync(path.join(DATA, 'moonboard2016.json'), 'utf8'))
const samples = Object.entries(scraped)
  .filter(([, problem]) => problem.repeats >= 5)
  .flatMap(([key, problem]) => toSample(key, problem) ?? [])

/* A stable split by key, so reruns compare like with like */
const heldOut = (key: string) => [...key].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 7) % 5 === 0
const train = samples.filter((sample) => !heldOut(sample.key))
const test = samples.filter((sample) => heldOut(sample.key))

type Params = [reach: number, hold: number, angle: number, feet: number, temperature: number]
const weightsOf = ([reach, hold, angle, feet]: Params): GradeWeights => ({ reach, hold, angle, feet })

function errors(params: Params, set: Sample[]) {
  const weights = weightsOf(params)
  const temperature = Math.max(0.05, params[4])
  const gaps = set.map((sample) => gradeProblem(sample.holds, sample.wall, CLIMBER, weights, temperature).grade - sample.grade)
  const mae = gaps.reduce((sum, gap) => sum + Math.abs(gap), 0) / gaps.length
  const exact = gaps.filter((gap) => Math.round(gap) === 0).length / gaps.length
  const withinOne = gaps.filter((gap) => Math.abs(gap) <= 1.5).length / gaps.length
  const bias = gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length
  return { mae, exact, withinOne, bias }
}

const start: Params = [DEFAULT_WEIGHTS.reach, DEFAULT_WEIGHTS.hold, DEFAULT_WEIGHTS.angle, DEFAULT_WEIGHTS.feet, CRUX_TEMPERATURE]
const before = { train: errors(start, train), test: errors(start, test) }
const fitted = nelderMead((params) => (params.some((value) => value < 0) ? 1e9 : errors(params as Params, train).mae), start, { iterations: 400 })
const after = { train: errors(fitted as Params, train), test: errors(fitted as Params, test) }

const round = (value: number, places = 2) => Math.round(value * 10 ** places) / 10 ** places

/* How well the data pins each weight: fix it at several values, refit the rest, and
   compare held-out error. A flat profile means MoonBoard cannot tell the values apart */
function profile(index: number, values: number[]) {
  return values.map((value) => {
    const free = start.filter((_, i) => i !== index)
    const full = (rest: number[]) => { const params = [...rest]; params.splice(index, 0, value); return params as Params }
    const best = nelderMead((rest) => (rest.some((v) => v < 0) ? 1e9 : errors(full(rest), train).mae), free, { iterations: 250 })
    return `${value}: test ${round(errors(full(best), test).mae)}`
  }).join(', ')
}
/* The fit the app takes (ADR-028): hold fixed low because MoonBoard's error rises with it
   but its small holds cannot place it; feet and crux temperature keep their modelled values
   because their profiles are flat; reach and the 40 degree baseline (angle) are fitted */
const FIXED = { hold: 1.5, feet: DEFAULT_WEIGHTS.feet, temperature: CRUX_TEMPERATURE }
const constrained = (free: number[]): Params => [free[0], FIXED.hold, free[1], FIXED.feet, FIXED.temperature]
const chosen = constrained(nelderMead((free) => (free.some((v) => v < 0) ? 1e9 : errors(constrained(free), train).mae), [DEFAULT_WEIGHTS.reach, DEFAULT_WEIGHTS.angle], { iterations: 200 }))
console.log('chosen', JSON.stringify({ reach: round(chosen[0]), hold: chosen[1], angle: round(chosen[2]), feet: chosen[3], temperature: chosen[4], test: Object.fromEntries(Object.entries(errors(chosen, test)).map(([k, v]) => [k, round(v)])), train: round(errors(chosen, train).mae) }))

if (process.env.PROFILE) {
  console.log('hold', profile(1, [0, 1, 2, 3, 5]))
  console.log('feet', profile(3, [0, 1, 2, 3]))
  console.log('temperature', profile(4, [0.5, 1, 2, 5]))
}
console.log(JSON.stringify({
  problems: { scraped: Object.keys(scraped).length, used: samples.length, train: train.length, test: test.length },
  grades: Object.entries(Object.groupBy(samples, (sample) => `V${sample.grade}`)).map(([grade, list]) => `${grade}:${list!.length}`).join(' '),
  start: { weights: weightsOf(start), temperature: CRUX_TEMPERATURE },
  fitted: { weights: Object.fromEntries(Object.entries(weightsOf(fitted as Params)).map(([key, value]) => [key, round(value)])), temperature: round(fitted[4]) },
  before: { train: Object.fromEntries(Object.entries(before.train).map(([k, v]) => [k, round(v)])), test: Object.fromEntries(Object.entries(before.test).map(([k, v]) => [k, round(v)])) },
  after: { train: Object.fromEntries(Object.entries(after.train).map(([k, v]) => [k, round(v)])), test: Object.fromEntries(Object.entries(after.test).map(([k, v]) => [k, round(v)])) },
}, null, 1))
