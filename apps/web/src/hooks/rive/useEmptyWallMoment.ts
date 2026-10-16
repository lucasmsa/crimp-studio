import { useWallStore } from '@/stores/wallStore'

/**
 * Whether the empty-wall moment shows: the editor has finished loading and the
 * wall has no holds. It leaves on the first placement and returns on Clear Holds.
 */
export function useEmptyWallMoment(loaded: boolean): boolean {
  const empty = useWallStore((state) => state.wall.holds.length === 0)
  return loaded && empty
}
