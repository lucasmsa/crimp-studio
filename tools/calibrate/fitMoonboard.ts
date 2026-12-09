/**
 * Fits route-gen's grade weights and crux temperature to MoonBoard 2016 problems
 * (ADR-028) by running gradeProblem itself, so the numbers mean what the app computes.
 *
 * Data: MoonBoardRNN (github.com/jrchang612/MoonBoardRNN), converted with
 * moonboard_to_json.py into tools/calibrate/data/, which git ignores.
 * Run: tools/calibrate/run.sh fitMoonboard
 */
import { DEFAULT_WEIGHTS, gradeProblem, type GradeWeights } from '../../packages/route-gen/src/index'
import { CRUX_TEMPERATURE } from '../../packages/route-gen/src/config/grading'
import { nelderMead } from './nelderMead'
import { CLIMBER, loadScraped, toSample, type Sample } from './moonboardProblems'

const scraped = loadScraped()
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
