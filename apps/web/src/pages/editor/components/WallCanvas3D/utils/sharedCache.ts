/**
 * Values shared by key and freed once the last user lets go.
 *
 * `get` builds or returns the value and is safe to call during render; only
 * `retain`, from an effect, counts a user. Freeing waits a microtask after the
 * count reaches zero, because React runs one component's cleanup before the
 * next one's effect in the same commit: a hold unmounting and another mounting
 * with the same model would otherwise free and rebuild it in between.
 */
export function createSharedCache<T>(dispose: (value: T) => void) {
  const entries = new Map<string, { value: T; users: number }>()
  let sweepQueued = false

  const sweep = () => {
    sweepQueued = false
    for (const [key, entry] of entries) {
      if (entry.users > 0) continue
      entries.delete(key)
      dispose(entry.value)
    }
  }

  return {
    get(key: string, build: () => T): T {
      const entry = entries.get(key)
      if (entry) return entry.value
      const value = build()
      entries.set(key, { value, users: 0 })
      return value
    },
    /** Counts a user of the value `get` returned; puts it back if a sweep took it meanwhile */
    retain(key: string, value: T) {
      const entry = entries.get(key) ?? { value, users: 0 }
      entry.users++
      entries.set(key, entry)
    },
    release(key: string) {
      const entry = entries.get(key)
      if (!entry) return
      entry.users--
      if (entry.users > 0 || sweepQueued) return
      sweepQueued = true
      queueMicrotask(sweep)
    },
    size: () => entries.size,
  }
}
