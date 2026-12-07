/** A seeded random source, so the same request always sets the same problems */
export interface Rng {
  /** A float in [0, 1) */
  next(): number
  /** An integer in [0, n) */
  int(n: number): number
  pick<T>(items: readonly T[]): T
}

/** mulberry32: small, fast, and plenty for a search's coin flips */
export function createRng(seed: number): Rng {
  let state = seed >>> 0
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const int = (n: number) => Math.floor(next() * n)
  return { next, int, pick: (items) => items[int(items.length)] }
}
