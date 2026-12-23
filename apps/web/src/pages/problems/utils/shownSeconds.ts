import type { Motion } from '@crimp-studio/route-gen'

/** The moment of the climb to draw. With reduced motion the figure stands in each pose for its move's time, then steps to the next. */
export function shownSeconds({ moves, seconds }: Motion, clock: number, reduced: boolean): number {
  if (!reduced || clock >= seconds) return clock
  return Math.max(...moves.map((move) => move.startsAt).filter((startsAt) => startsAt <= clock))
}
