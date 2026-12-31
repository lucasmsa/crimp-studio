/** Climbs set on the saved real wall, for the scripts that watch the motion. BETAS=name.json keeps them in data/, to plan the same climbs again without solving them. */
import fs from 'node:fs'
import path from 'node:path'
import { generateSolved, planMotion, type Motion, type SolvedCandidate } from '../../packages/route-gen/src/index'
import { freeSlots } from '../../apps/web/src/pages/problems/utils/freeSlots'
import { toGenWall } from '../../apps/web/src/pages/problems/utils/toGenWall'
import { CLIMBER, DATA } from './moonboardProblems'

export interface Climb { name: string; solved: SolvedCandidate; motion: Motion }
interface Saved { name: string; turn: number; solved: SolvedCandidate }

/** One climb a grade and seed, with the wall's second panel turned by each angle */
export function realClimbs(grades: number[], seeds: number[], turns: number[]): Map<number, Climb[]> {
  const { wall: saved } = JSON.parse(fs.readFileSync(path.join(DATA, 'real-wall.json'), 'utf8'))
  const second = Object.values(saved.faces.byId as Record<string, { parentId: string | null; angle: number }>).find(({ parentId }) => parentId)!
  const file = process.env.BETAS && path.join(DATA, process.env.BETAS)
  const kept: Saved[] = file && fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : []
  const known = kept.length
  const climbs = new Map(turns.map((turn) => {
    second.angle = turn
    const wall = toGenWall(saved), slots = freeSlots(saved)
    return [turn, grades.flatMap(targetGrade => seeds.flatMap((seed): Climb[] => {
      const name = `V${targetGrade} seed ${seed}`
      let solved = kept.find(climb => climb.name === name && climb.turn === turn)?.solved
      if (!solved) {
        const result = generateSolved({ wall, slots, climber: CLIMBER, targetGrade, seed })
        if (!result.ok) return []
        solved = result.candidates[0]
        kept.push({ name, turn, solved })
      }
      return [{ name, solved, motion: planMotion(solved, CLIMBER, {}, wall.panels) }]
    }))] as const
  }))
  if (file && kept.length > known) fs.writeFileSync(file, JSON.stringify(kept))
  return climbs
}

export const numbers = (name: string, usual: string) => (process.env[name] ?? usual).split(',').map(Number)
export const median = (values: number[]) => [...values].sort((a, b) => a - b)[values.length >> 1] ?? null
