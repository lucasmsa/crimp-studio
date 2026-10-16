export interface RopePoint {
  x: number
  y: number
  previousX: number
  previousY: number
}

export interface RopeSettings {
  /** Points along the rope, both ends included */
  points: number
  /** Pull downwards, in pixels per second squared */
  gravity: number
  /** How much longer the rope is than the gap it spans, so it hangs slack */
  slack: number
  /** Fraction of speed kept per sixtieth of a second, which is what stops it
      swinging forever. Applied per second, so a 120 Hz screen swings as long */
  damping: number
  /** Passes of length correction per step. More passes, stiffer rope */
  passes: number
}

export const ROPE: RopeSettings = {
  points: 16,
  /* Pixels, not metres: a cord spanning a few hundred of them needs thousands of
     units of pull to fall at a speed that reads as weight. At a tenth of this it
     drifted, which looked like slow motion rather than like a hanging cord */
  gravity: 3400,
  /* Loose enough to swing down below the card before it climbs to the wall,
     which is what makes it read as a cord hanging rather than a wire drawn */
  slack: 1.5,
  damping: 0.9,
  passes: 8,
}

export function createRope(
  from: { x: number; y: number },
  to: { x: number; y: number },
  points = ROPE.points,
): RopePoint[] {
  return Array.from({ length: points }, (_, index) => {
    const along = index / (points - 1)
    const x = from.x + (to.x - from.x) * along
    const y = from.y + (to.y - from.y) * along
    return { x, y, previousX: x, previousY: y }
  })
}

/**
 * Advances a hanging rope one step, with both ends pinned.
 *
 * Verlet integration: a point's speed is wherever it was last frame, so the
 * whole rope needs no velocity bookkeeping and stays stable when the ends are
 * yanked around. Length is not solved exactly but relaxed, a few passes per
 * step, which is what gives it the lag that reads as weight.
 */
export function stepRope(
  rope: RopePoint[],
  from: { x: number; y: number },
  to: { x: number; y: number },
  deltaSeconds: number,
  settings: RopeSettings = ROPE,
  /** Lowest y the rope may reach, so the cord rests on the overlay's edge rather than hanging past it */
  floor = Infinity,
): void {
  const step = Math.min(deltaSeconds, 1 / 30)
  const kept = settings.damping ** (step * 60)

  for (const point of rope) {
    const velocityX = (point.x - point.previousX) * kept
    const velocityY = (point.y - point.previousY) * kept

    point.previousX = point.x
    point.previousY = point.y
    point.x += velocityX
    point.y += velocityY + settings.gravity * step * step
  }

  const span = Math.hypot(to.x - from.x, to.y - from.y)
  const segment = (span * settings.slack) / (rope.length - 1)

  for (let pass = 0; pass < settings.passes; pass++) {
    pinEnds(rope, from, to)

    for (let i = 0; i < rope.length - 1; i++) {
      const a = rope[i]
      const b = rope[i + 1]
      const dx = b.x - a.x
      const dy = b.y - a.y
      const distance = Math.hypot(dx, dy) || 1
      /* Only pull, never push: a rope goes slack, it does not spring apart */
      if (distance <= segment) continue

      const correction = (distance - segment) / distance / 2
      const shiftX = dx * correction
      const shiftY = dy * correction
      a.x += shiftX
      a.y += shiftY
      b.x -= shiftX
      b.y -= shiftY
    }

    for (const point of rope) point.y = Math.min(point.y, floor)
  }

  pinEnds(rope, from, to)
}

/**
 * The rope for this frame: the one already hanging, so a new selection swings
 * it over from where it was, or a straight one when there is none yet.
 */
export function ropeFor(
  previous: RopePoint[] | null,
  from: { x: number; y: number },
  to: { x: number; y: number },
): RopePoint[] {
  return previous ?? createRope(from, to)
}

function pinEnds(
  rope: RopePoint[],
  from: { x: number; y: number },
  to: { x: number; y: number },
): void {
  rope[0].x = from.x
  rope[0].y = from.y
  rope[rope.length - 1].x = to.x
  rope[rope.length - 1].y = to.y
}

/** The rope as an SVG path, smoothed so the segments do not read as a chain */
export function ropePath(rope: RopePoint[]): string {
  const [head, ...rest] = rope
  let path = `M ${round(head.x)} ${round(head.y)}`

  for (let i = 0; i < rest.length - 1; i++) {
    const point = rest[i]
    const next = rest[i + 1]
    path += ` Q ${round(point.x)} ${round(point.y)} ${round((point.x + next.x) / 2)} ${round((point.y + next.y) / 2)}`
  }

  const tail = rest[rest.length - 1]
  return `${path} L ${round(tail.x)} ${round(tail.y)}`
}

function round(value: number): number {
  return Math.round(value * 10) / 10
}
