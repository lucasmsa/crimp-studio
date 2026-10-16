import { describe, expect, it } from 'vitest'
import { cordEnd, dashedFrame, frameAround, framePath, keepInside, nearestOnFrame } from '../selectionFrame'

describe('frameAround', () => {
  it('covers every hold, silhouette included, with padding on each side', () => {
    const frame = frameAround([{ x: 100, y: 200, r: 20 }, { x: 300, y: 150, r: 10 }], 8)

    expect(frame).toEqual({ left: 72, top: 132, right: 318, bottom: 228 })
  })

  it('has nothing to frame without holds', () => {
    expect(frameAround([], 8)).toBeNull()
  })
})

describe('keepInside', () => {
  it('clamps a frame that runs off the overlay back inside, keeping an inset for the stroke', () => {
    expect(keepInside({ left: -40, top: 20, right: 300, bottom: 900 }, { width: 800, height: 600 }, 2))
      .toEqual({ left: 2, top: 20, right: 300, bottom: 598 })
  })

  it('drops a frame that lies wholly off the overlay', () => {
    expect(keepInside({ left: 900, top: 20, right: 1000, bottom: 80 }, { width: 800, height: 600 }, 2)).toBeNull()
  })
})

describe('nearestOnFrame', () => {
  const frame = { left: 100, top: 100, right: 300, bottom: 200 }

  it('meets a card up and to the right at the frame corner facing it', () => {
    expect(nearestOnFrame(frame, { x: 600, y: 20 })).toEqual({ x: 300, y: 100 })
  })

  it('meets a card straight to the right on the right edge', () => {
    expect(nearestOnFrame(frame, { x: 600, y: 150 })).toEqual({ x: 300, y: 150 })
  })

  it('lands on the nearest edge when the card end sits inside the frame', () => {
    expect(nearestOnFrame(frame, { x: 290, y: 120 })).toEqual({ x: 300, y: 120 })
  })
})

describe('cordEnd', () => {
  const size = { width: 800, height: 600 }
  const card = { x: 700, y: 40 }

  it('runs to the hold itself when one hold is selected', () => {
    expect(cordEnd({ x: 250, y: 300, frame: null }, card, size)).toEqual({ to: { x: 250, y: 300 }, frame: null })
  })

  it('ends on the group frame facing the card, not at the bare wall between the holds', () => {
    const frame = { left: 100, top: 200, right: 400, bottom: 350 }

    expect(cordEnd({ x: 250, y: 275, frame }, card, size)).toEqual({ to: { x: 400, y: 200 }, frame })
  })

  it('moves the anchor and frame from canvas pixels into the overlay by the canvas offset', () => {
    const frame = { left: 100, top: 200, right: 400, bottom: 350 }

    expect(cordEnd({ x: 250, y: 275, frame }, card, size, { x: 4, y: -6 })).toEqual({
      to: { x: 404, y: 194 },
      frame: { left: 104, top: 194, right: 404, bottom: 344 },
    })
  })

  it('aims at the group centre when its frame lies wholly off the overlay', () => {
    expect(cordEnd({ x: 250, y: 275, frame: { left: 900, top: 10, right: 950, bottom: 60 } }, card, size))
      .toEqual({ to: { x: 250, y: 275 }, frame: null })
  })
})


describe('dashedFrame', () => {
  const rect = { left: 10, top: 20, right: 210, bottom: 120 }
  const corners = [[10, 20], [210, 20], [210, 120], [10, 120]]
  const length = (a: number[], b: number[]) => Math.hypot(b[0] - a[0], b[1] - a[1])

  it('puts a dash through every corner, so no corner is left as a gap', () => {
    const strokes = dashedFrame(rect, 8, 6)

    for (const corner of corners) {
      expect(strokes.some((stroke) => stroke.some(([x, y]) => x === corner[0] && y === corner[1]))).toBe(true)
    }
  })

  it('spaces the dashes along each side evenly, close to the asked gap', () => {
    const strokes = dashedFrame(rect, 8, 6)
    const straight = strokes.filter((stroke) => stroke.length === 2)

    for (const stroke of straight) expect(length(stroke[0], stroke[1])).toBeCloseTo(8)
    expect(straight.length).toBeGreaterThan(10)
  })

  it('draws a side too short to hold a dash and a gap as one solid stroke', () => {
    const strokes = dashedFrame({ left: 0, top: 0, right: 12, bottom: 12 }, 8, 6)

    expect(strokes).toEqual([[[0, 0], [12, 0], [12, 12], [0, 12], [0, 0]]])
  })

  it('writes the strokes as one SVG path', () => {
    expect(framePath([[[0, 0], [4, 0]], [[6, 0], [6, 3]]])).toBe('M0 0L4 0M6 0L6 3')
  })
})
