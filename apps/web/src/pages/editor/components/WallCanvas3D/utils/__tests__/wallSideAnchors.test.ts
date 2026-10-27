import { describe, expect, it } from 'vitest'
import { chipPosition, dragDeltaCm, wallSideSteps } from '../wallSideAnchors'

describe('a side handle drag in centimetres (ADR-020)', () => {
  const ruler = { x: 100, y: 200, outwardX: 40, outwardY: 200 }

  it('reads the pointer\'s travel along the side\'s 100cm ruler on screen', () => {
    expect(dragDeltaCm(ruler, { x: 100, y: 200 }, { x: 70, y: 200 })).toBeCloseTo(50)
    expect(dragDeltaCm(ruler, { x: 100, y: 200 }, { x: 130, y: 260 })).toBeCloseTo(-50)
  })

  it('reads no travel while the ruler has no length on screen', () => {
    expect(dragDeltaCm({ x: 1, y: 1, outwardX: 1, outwardY: 1 }, { x: 0, y: 0 }, { x: 50, y: 50 })).toBe(0)
  })
})

describe('arrow keys on a side handle', () => {
  it('step outward toward the side and inward away from it', () => {
    expect(wallSideSteps('left', 'ArrowLeft')).toBe(1)
    expect(wallSideSteps('left', 'ArrowRight')).toBe(-1)
    expect(wallSideSteps('right', 'ArrowRight')).toBe(1)
    expect(wallSideSteps('top', 'ArrowUp')).toBe(1)
    expect(wallSideSteps('top', 'ArrowDown')).toBe(-1)
    expect(wallSideSteps('top', 'ArrowLeft')).toBe(0)
  })
})

describe('where the chip beside a dragged side sits', () => {
  const layer = { width: 800, height: 600 }
  const chip = { width: 120, height: 40 }

  it('sits on the wall\'s side of the handle, so it never covers what the side takes off', () => {
    expect(chipPosition('right', { x: 500, y: 300 }, chip, layer)).toEqual({ x: 500 - 16 - 120, y: 300 - 34 })
    expect(chipPosition('left', { x: 100, y: 300 }, chip, layer)).toEqual({ x: 116, y: 266 })
    expect(chipPosition('top', { x: 400, y: 100 }, chip, layer)).toEqual({ x: 416, y: 116 })
  })

  it('stays inside the canvas when the handle has left it', () => {
    expect(chipPosition('top', { x: 400, y: -900 }, chip, layer)).toEqual({ x: 416, y: 8 })
    expect(chipPosition('right', { x: 2000, y: 300 }, chip, layer)).toEqual({ x: 800 - 8 - 120, y: 266 })
  })
})
