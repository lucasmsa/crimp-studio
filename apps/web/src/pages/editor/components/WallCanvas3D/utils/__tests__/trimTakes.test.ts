import { describe, expect, it } from 'vitest'
import type { DrawnSeam } from '@/stores/wallStore'
import { trimTakes } from '../trimTakes'

const drawn = (overrides: Partial<DrawnSeam>): DrawnSeam => ({
  tool: 'trim', faceId: 'f', anchor: [0, 0], seam: { a: [0, 0], b: [0, 10] }, angleDeg: 90, clear: true,
  blockedHoldIds: [], blockedFaceIds: [], offcut: [], leavingHoldIds: [], leavingFaceIds: [], ...overrides,
})

describe('trimTakes', () => {
  it('counts the panels and holds a clear trim takes along', () => {
    expect(trimTakes(drawn({ leavingFaceIds: ['a'], leavingHoldIds: ['1', '2', '3'] }))).toEqual({ panels: 1, holds: 3 })
  })

  it('says nothing for a blade, a refused trim, or a trim that takes only plywood', () => {
    expect(trimTakes(drawn({ tool: 'blade', leavingFaceIds: ['a'] }))).toBeNull()
    expect(trimTakes(drawn({ clear: false, leavingFaceIds: ['a'] }))).toBeNull()
    expect(trimTakes(drawn({}))).toBeNull()
    expect(trimTakes(null)).toBeNull()
  })
})
