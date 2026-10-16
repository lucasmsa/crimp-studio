import { describe, it, expect } from 'vitest'
import { createRope, ROPE, ropeFor, ropePath, stepRope } from '../rope'

const CARD = { x: 900, y: 100 }
const THING = { x: 300, y: 400 }

const settle = (steps = 120) => {
  const rope = createRope(CARD, THING)
  for (let i = 0; i < steps; i++) stepRope(rope, CARD, THING, 1 / 60)
  return rope
}

describe('stepRope', () => {
  it('keeps both ends where they are pinned', () => {
    const rope = settle()

    expect(rope[0]).toMatchObject(CARD)
    expect(rope[rope.length - 1]).toMatchObject(THING)
  })

  it('hangs below the straight line between them', () => {
    const rope = settle()
    const middle = rope[Math.floor(rope.length / 2)]
    const straightY = (CARD.y + THING.y) / 2

    expect(middle.y).toBeGreaterThan(straightY)
  })

  it('comes to rest rather than swinging forever', () => {
    const rope = settle(400)
    const before = rope.map((point) => ({ ...point }))
    stepRope(rope, CARD, THING, 1 / 60)

    const moved = Math.max(...rope.map((point, i) => Math.abs(point.y - before[i].y)))
    expect(moved).toBeLessThan(0.5)
  })

  it('lags behind an end that is yanked, which is what reads as weight', () => {
    const rope = settle()
    const yanked = { x: THING.x + 400, y: THING.y }

    stepRope(rope, CARD, yanked, 1 / 60)
    const middle = rope[Math.floor(rope.length / 2)]
    const straightAfter = (CARD.x + yanked.x) / 2

    expect(middle.x).toBeLessThan(straightAfter)
  })

  it('never stretches past its slack', () => {
    const rope = settle()
    const span = Math.hypot(THING.x - CARD.x, THING.y - CARD.y)
    const { slack } = ROPE
    const length = rope
      .slice(1)
      .reduce(
        (total, point, i) => total + Math.hypot(point.x - rope[i].x, point.y - rope[i].y),
        0,
      )

    expect(length).toBeLessThan(span * (slack + 0.06))
  })
})

describe('stepRope at different frame rates', () => {
  /* One free point between two pinned ends, no gravity and slack too long to
     pull: only the damping slows it. Distance it coasts from 600px/s */
  const coast = (hz: number) => {
    const settings = { ...ROPE, points: 3, gravity: 0, slack: 100, passes: 1 }
    const rope = createRope({ x: 0, y: 0 }, { x: 1000, y: 0 }, 3)
    rope[1].previousX = rope[1].x - 600 / hz
    const start = rope[1].x
    for (let i = 0; i < hz; i++) stepRope(rope, { x: 0, y: 0 }, { x: 1000, y: 0 }, 1 / hz, settings)
    return rope[1].x - start
  }

  it('coasts the same distance on a 60 Hz and a 120 Hz screen', () => {
    expect(coast(120) / coast(60)).toBeCloseTo(1, 1)
  })
})

describe('stepRope with a floor', () => {
  it('keeps the lowest point at or above the floor, inside the overlay', () => {
    const rope = createRope(CARD, THING)
    const floor = 420

    for (let i = 0; i < 240; i++) stepRope(rope, CARD, THING, 1 / 60, ROPE, floor)

    expect(Math.max(...rope.map((point) => point.y))).toBeLessThanOrEqual(floor)
  })
})

describe('ropeFor', () => {
  it('carries the hanging rope over to a new selection instead of starting straight', () => {
    const rope = settle()
    const sag = rope[Math.floor(rope.length / 2)].y

    const next = ropeFor(rope, CARD, { x: 500, y: 380 })

    expect(next).toBe(rope)
    expect(next[Math.floor(next.length / 2)].y).toBe(sag)
  })

  it('starts a straight rope when there was none', () => {
    const rope = ropeFor(null, CARD, THING)
    const middle = rope[Math.floor(rope.length / 2)]
    const onLine = CARD.y + ((THING.y - CARD.y) * (middle.x - CARD.x)) / (THING.x - CARD.x)

    expect(middle.y).toBeCloseTo(onLine, 5)
  })
})

describe('ropePath', () => {
  it('starts at the card end', () => {
    expect(ropePath(createRope(CARD, THING))).toMatch(/^M 900 100/)
  })

  it('ends at the thing it points to', () => {
    expect(ropePath(createRope(CARD, THING))).toMatch(/L 300 400$/)
  })
})
