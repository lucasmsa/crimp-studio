import { describe, expect, it } from 'vitest'
import { createDefaultWall } from '@/stores/wallStore'
import { wallChangedBeyondMeasurements } from '../wallMeasurement'
import { faceMount } from '@crimp-studio/wall-geometry'

function wallWithHold() {
  const wall = createDefaultWall()
  wall.holds = [{ id: 'h', mount: faceMount(wall.faces.rootId), type: 'crimp', size: 10, u: 100, v: 100 }]
  return wall
}

describe('wallChangedBeyondMeasurements', () => {
  it('ignores a hold reporting its collision box', () => {
    const wall = wallWithHold()
    const measured = { ...wall, holds: [{ ...wall.holds[0], collisionBox: { halfW: 4, halfH: 3, depth: 2 } }] }

    expect(wallChangedBeyondMeasurements(measured, wall)).toBe(false)
  })

  it('sees moved, removed or recoloured holds and changed panels', () => {
    const wall = wallWithHold()

    expect(wallChangedBeyondMeasurements({ ...wall, holds: [{ ...wall.holds[0], u: 120 }] }, wall)).toBe(true)
    expect(wallChangedBeyondMeasurements({ ...wall, holds: [] }, wall)).toBe(true)
    expect(wallChangedBeyondMeasurements({ ...wall, holds: [{ ...wall.holds[0], color: '#000000' }] }, wall)).toBe(true)
    expect(wallChangedBeyondMeasurements({ ...wall, faces: { ...wall.faces } }, wall)).toBe(true)
  })
})
