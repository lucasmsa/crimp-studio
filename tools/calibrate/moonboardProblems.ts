/** MoonBoard 2016 problems as route-gen reads them (ADR-028, ADR-029). Data: see moonboard_to_json.py. */
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { FONT_BY_V, type GenHold, type ProblemHold } from '../../packages/route-gen/src/index'

export const DATA = process.env.CALIBRATE_DATA ?? path.resolve('tools/calibrate/data')
export const CLIMBER = { heightCm: 175, apeIndexCm: 0 }

/* Board geometry. 40 degrees: the 2016 setup predates the 25 degree option (2017).
   Kickboard 370 mm (Moon's build guide). Hole grid 20 cm with 22 cm between rows 6-7
   and 12-13 where plywood sheets meet: a Mountain Project forum post, unverified */
const ANGLE_DEG = 40
const KICKBOARD_CM = 37
const COLUMN_CM = 20
const rowAlongBoardCm = (row: number) => row * 20 + (row >= 6 ? 2 : 0) + (row >= 12 ? 2 : 0)

/** A grid cell as cm across and up the board face */
export const boardCm = ([x, y]: [number, number]): [number, number] => [x * COLUMN_CM, rowAlongBoardCm(y)]

/* The expert's 0 to 9 hold score onto holdDifficulty's scale, where a jug is 0 and the
   hardest small crimp 0.8 x 1.6 = 1.28. A modelled mapping, not a measurement */
const HARDEST = 1.28
const difficultyOf = (score: number) => (score / 9) * HARDEST

/* Font to V: inverted from FONT_BY_V, plus Duh and Chang 2021 who map 6C and 6C+ to V5
   and 7B and 7B+ to V8 (arXiv 2102.01788). 6B (9 problems) has no entry and is dropped */
const V_BY_FONT: Record<string, number> = { ...Object.fromEntries(FONT_BY_V.map((font, v) => [font, v])), '6C': 5, '7B': 8 }

export interface Scraped {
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

export function holdAt([x, y]: [number, number], id: string): GenHold {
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

export interface Sample { key: string; cells: [number, number][]; grade: number; holds: ProblemHold[]; wall: { holds: GenHold[] } }

/** One problem as route-gen reads it: hands in height order, the marked holds usable as feet */
export function toSample(key: string, problem: Scraped): Sample | null {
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
  return { key, cells: all, grade, holds, wall: { holds: [...hands, ...feet] } }
}

/** The fifth of real problems the learned scorer never trains on (ADR-031). Hashes the hold
    set, so the same line saved twice lands on one side */
export function isHeldOut(problem: Pick<Scraped, 'start' | 'mid' | 'end'>): boolean {
  const cells = [...problem.start, ...problem.mid, ...problem.end].map(([x, y]) => `${x},${y}`).sort().join(' ')
  return createHash('sha1').update(cells).digest().readUInt32BE(0) % 5 === 0
}

export const loadScraped = (): Record<string, Scraped> => JSON.parse(fs.readFileSync(path.join(DATA, 'moonboard2016.json'), 'utf8'))

/** Every hole of the 11 by 18 grid as a hold, for generating on the board itself */
export function boardHolds(): GenHold[] {
  return Array.from({ length: 18 }, (_, y) => Array.from({ length: 11 }, (_, x) => holdAt([x, y], `c${x}_${y}`))).flat()
}

/** The grid cell a board hold sits on */
export function cellOfBoardHold(id: string): [number, number] {
  const [x, y] = id.slice(1).split('_').map(Number)
  return [x, y]
}
