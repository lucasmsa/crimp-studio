import { describe, expect, it } from 'vitest'
import { fitPose } from '../beta/skeleton'
import { isOnWall, type Contacts } from '../beta/types'
import { BETA } from '../config/beta'
import { generateSolved } from '../generate'
import type { GenHold } from '../types'
import { CLIMBER, gridWall, slotGrid } from './fixtures'

const at = (id: string, x: number, y: number): GenHold => ({ id, type: 'sloper', sizeCm: 10, position: [x, y, 0], panelAngleDeg: 0 })
const least = CLIMBER.heightCm * BETA.footUnderHandPerHeight

describe('a body that could hold its own weight (ADR-034)', { timeout: 60_000 }, () => {
  it('has no way to put a foot above both hands, as on the corner wall 2026-12-31', () => {
    const sloper = at('sloper', 0, 260), stance: Contacts = { LH: sloper, RH: sloper, LF: 'hanging', RF: at('foot', -45, 290) }

    expect(fitPose(stance, CLIMBER)).toBeNull()
    expect(fitPose({ ...stance, RF: at('foot', -45, 170) }, CLIMBER)).not.toBeNull()
  })

  it('keeps the hips under the lower hand', () => {
    const { pelvis } = fitPose({ LH: at('l', -20, 150), RH: at('r', 20, 150), LF: at('a', -15, 60), RF: at('b', 15, 60) }, CLIMBER)!

    expect(pelvis[1]).toBeLessThanOrEqual(150)
  })

  it('sets problems with every foot well under the lower hand', () => {
    const feet = [1, 2, 3, 4].flatMap(seed => {
      const result = generateSolved({ wall: gridWall({ cols: 5, spacingCm: 60 }), slots: slotGrid(), climber: CLIMBER, targetGrade: 4, seed })
      if (!result.ok) throw new Error(result.reason)
      return result.candidates[0].steps.flatMap(({ stance: { LH, RH, LF, RF } }) => [LF, RF].filter(isOnWall).map(foot => Math.min(LH.position[1], RH.position[1]) - foot.position[1]))
    })

    expect(Math.min(...feet)).toBeGreaterThanOrEqual(least)
  })
})
