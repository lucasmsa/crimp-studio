import { describe, it, expect, vi } from 'vitest'
import * as THREE from 'three'
import { createSharedCache } from '../sharedCache'
import { createHoldGeometrySet } from '../holdGeometrySet'

const flush = () => Promise.resolve()

function cacheOfNumbers() {
  const dispose = vi.fn()
  let built = 0
  const cache = createSharedCache<{ n: number }>(dispose)
  const build = () => ({ n: ++built })
  return { cache, dispose, build }
}

describe('createSharedCache', () => {
  it('hands every user of a key the same value, built once', () => {
    const { cache, build } = cacheOfNumbers()

    const first = cache.get('jug:1.2', build)
    const second = cache.get('jug:1.2', build)

    expect(second).toBe(first)
    expect(cache.size()).toBe(1)
  })

  it('builds a separate value for another key', () => {
    const { cache, build } = cacheOfNumbers()

    const small = cache.get('jug:1', build)
    const large = cache.get('jug:2', build)

    expect(large).not.toBe(small)
  })

  it('keeps the value while any user still holds it', async () => {
    const { cache, dispose, build } = cacheOfNumbers()
    const value = cache.get('jug:1', build)
    cache.retain('jug:1', value)
    cache.retain('jug:1', value)

    cache.release('jug:1')
    await flush()

    expect(dispose).not.toHaveBeenCalled()
    expect(cache.get('jug:1', build)).toBe(value)
  })

  it('disposes the value once the last user lets go', async () => {
    const { cache, dispose, build } = cacheOfNumbers()
    const value = cache.get('jug:1', build)
    cache.retain('jug:1', value)
    cache.retain('jug:1', value)

    cache.release('jug:1')
    cache.release('jug:1')
    await flush()

    expect(dispose).toHaveBeenCalledExactlyOnceWith(value)
    expect(cache.size()).toBe(0)
  })

  it('does not dispose when one user leaves and another arrives in the same commit', async () => {
    const { cache, dispose, build } = cacheOfNumbers()
    const value = cache.get('jug:1', build)
    cache.retain('jug:1', value)

    cache.release('jug:1')
    cache.retain('jug:1', cache.get('jug:1', build))
    await flush()

    expect(dispose).not.toHaveBeenCalled()
    expect(cache.get('jug:1', build)).toBe(value)
  })

  it('takes a value back that a sweep removed before its user retained it', async () => {
    const { cache, dispose, build } = cacheOfNumbers()
    const other = cache.get('jug:2', build)
    cache.retain('jug:2', other)
    const value = cache.get('jug:1', build)

    cache.release('jug:2')
    await flush()
    cache.retain('jug:1', value)

    expect(dispose).toHaveBeenCalledTimes(2)
    expect(cache.get('jug:1', build)).toBe(value)
  })
})

describe('createHoldGeometrySet', () => {
  it('builds the outline and surface once, however many holds ask', () => {
    const set = createHoldGeometrySet(new THREE.BoxGeometry(0.1, 0.1, 0.1))

    expect(set.outline()).toBe(set.outline())
    expect(set.surface()).toBe(set.surface())
  })

  it('disposes the geometry and everything built from it', () => {
    const geometry = new THREE.BoxGeometry(0.1, 0.1, 0.1)
    const set = createHoldGeometrySet(geometry)
    const outline = set.outline()
    const { full, grip } = set.surface()
    const spies = [geometry, outline, full, grip].map((g) => vi.spyOn(g, 'dispose'))

    set.dispose()

    spies.forEach((spy) => expect(spy).toHaveBeenCalledOnce())
  })

  it('does not build an outline or surface just to dispose it', () => {
    const geometry = new THREE.BoxGeometry(0.1, 0.1, 0.1)
    const set = createHoldGeometrySet(geometry)

    expect(() => set.dispose()).not.toThrow()
  })
})
