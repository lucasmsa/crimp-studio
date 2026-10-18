import { describe, it, expect } from 'vitest'
import {
  getAllModelPaths,
  getFamilyModelPaths,
  getMountPreloadPaths,
  getModelVariant,
  getModelVariants,
  getModelScaleFactor,
  measureModelCollisionBox,
  pickModelVariant,
} from '../holdModels'
import { holdModelVariants } from '../../config/holdModelConfig.generated'

describe('getModelVariants', () => {
  it('returns variants for every hold type, volume included', () => {
    expect(getModelVariants('jug').length).toBeGreaterThan(0)
    expect(getModelVariants('crimp').length).toBeGreaterThan(0)
    expect(getModelVariants('volume').length).toBeGreaterThan(0)
  })
})

describe('getAllModelPaths', () => {
  it('returns every registered variant path exactly once', () => {
    const paths = getAllModelPaths()
    const expected = Object.values(holdModelVariants).reduce((n, v) => n + v.length, 0)

    expect(paths.length).toBe(expected)
    expect(new Set(paths).size).toBe(paths.length)
    expect(paths.every((p) => p.startsWith('/models/holds/'))).toBe(true)
  })
})

describe('getMountPreloadPaths', () => {
  it('preloads every small hold and the Plywood volumes, and no Fibre or Macro volume', () => {
    const paths = getMountPreloadPaths()

    expect(paths).toEqual(expect.arrayContaining(getModelVariants('jug').map((v) => v.path)))
    expect(paths).toEqual(expect.arrayContaining(getFamilyModelPaths('plywood')))
    expect(paths.some((p) => getFamilyModelPaths('fibreglass').includes(p))).toBe(false)
    expect(paths.some((p) => getFamilyModelPaths('macro').includes(p))).toBe(false)
  })

  it('together with the two later families, covers every model once', () => {
    const all = [...getMountPreloadPaths(), ...getFamilyModelPaths('fibreglass'), ...getFamilyModelPaths('macro')]

    expect(all.sort()).toEqual([...getAllModelPaths()].sort())
  })
})

describe('getFamilyModelPaths', () => {
  it('returns the six shapes of one family', () => {
    expect(getFamilyModelPaths('macro')).toHaveLength(6)
    expect(getFamilyModelPaths('macro').every((p) => p.includes('vol_macro_'))).toBe(true)
  })
})

describe('getModelVariant', () => {
  it('finds a variant by name', () => {
    const first = holdModelVariants.jug![0]

    expect(getModelVariant('jug', first.variant)).toEqual(first)
  })

  it('returns null for undefined variant', () => {
    expect(getModelVariant('jug', undefined)).toBeNull()
  })

  it('returns null for an unknown variant name', () => {
    expect(getModelVariant('jug', 'does-not-exist')).toBeNull()
  })
})

describe('pickModelVariant', () => {
  it('is deterministic for the same hold id', () => {
    expect(pickModelVariant('abc1234', 'jug')).toBe(pickModelVariant('abc1234', 'jug'))
  })

  it('always returns a valid variant of the type', () => {
    const variants = getModelVariants('crimp').map((v) => v.variant)
    for (let i = 0; i < 50; i++) {
      const picked = pickModelVariant(`hold-${i}`, 'crimp')
      expect(variants).toContain(picked)
    }
  })

  it('spreads picks across more than one variant', () => {
    const picks = new Set(
      Array.from({ length: 50 }, (_, i) => pickModelVariant(`hold-${i}`, 'crimp')),
    )

    expect(picks.size).toBeGreaterThan(1)
  })

  it('picks a valid volume variant now that volumes have models', () => {
    const variants = getModelVariants('volume').map((v) => v.variant)

    expect(variants).toContain(pickModelVariant('abc1234', 'volume'))
  })
})

describe('getModelScaleFactor', () => {
  const model = { variant: 'v', path: '/x.glb', sizeMeters: [0.1, 0.05, 0.03] as [number, number, number] }

  it('draws a size-10 sloper at its real 20 cm footprint', () => {
    expect(0.1 * getModelScaleFactor(model, 'sloper', 10)).toBeCloseTo(0.2, 5)
  })

  it.each(['jug', 'crimp', 'pinch', 'pocket'] as const)(
    'lifts a size-10 %s to the 19 cm legible floor, since its real size draws too small to see', (type) => {
      expect(0.1 * getModelScaleFactor(model, type, 10)).toBeCloseTo(0.19, 5)
    },
  )

  it('keeps a volume at the size it was modelled, scaled only by the hold size', () => {
    const volume = { variant: 'vol', path: '/v.glb', sizeMeters: [0.6, 0.56, 0.28] as [number, number, number] }

    expect(getModelScaleFactor(volume, 'volume', 10)).toBeCloseTo(1, 5)
    expect(getModelScaleFactor(volume, 'volume', 15)).toBeCloseTo(1.5, 5)
  })

  it('scales with the hold size', () => {
    expect(getModelScaleFactor(model, 'jug', 20)).toBeCloseTo(2 * getModelScaleFactor(model, 'jug', 10), 5)
  })
})

describe('measureModelCollisionBox', () => {
  const model = { variant: 'v', path: '/x.glb', sizeMeters: [0.1, 0.05, 0.03] as [number, number, number] }

  it('returns half-extents in cm proportional to the model aspect', () => {
    const box = measureModelCollisionBox(model, 'jug', 10)

    expect(box.halfW / box.halfH).toBeCloseTo(2, 5)
    expect(box.halfW).toBeGreaterThan(0)
  })

  it('swaps extents at 90 degrees rotation', () => {
    const base = measureModelCollisionBox(model, 'jug', 10)
    const rotated = measureModelCollisionBox(model, 'jug', 10, 90)

    expect(rotated.halfW).toBeCloseTo(base.halfH, 5)
    expect(rotated.halfH).toBeCloseTo(base.halfW, 5)
  })

  it('grows extents at 45 degrees rotation', () => {
    const base = measureModelCollisionBox(model, 'jug', 10)
    const rotated = measureModelCollisionBox(model, 'jug', 10, 45)

    expect(rotated.halfW).toBeGreaterThan(base.halfH)
    expect(rotated.halfW).toBeLessThanOrEqual(base.halfW + base.halfH)
  })
})

describe('measureModelCollisionBox for a volume (ADR-018)', () => {
  const volume = getModelVariant('volume', 'vol_tetra_tall')!

  it('carries the volume hull in cm, scaled like the geometry', () => {
    const box = measureModelCollisionBox(volume, 'volume', 100, 0)
    const scale = getModelScaleFactor(volume, 'volume', 100) * 100

    expect(box.hull).toBeDefined()
    expect(box.hull!.vertices[0][0]).toBeCloseTo(volume.hull!.vertices[0][0] * scale, 6)
    expect(box.hull!.vertices[0][2]).toBeCloseTo(volume.hull!.vertices[0][2] * scale, 6)
  })

  it('turns the hull the way the mesh turns', () => {
    const [x, y] = measureModelCollisionBox(volume, 'volume', 100, 0).hull!.vertices[0]
    const [tx, ty] = measureModelCollisionBox(volume, 'volume', 100, 90).hull!.vertices[0]

    expect(tx).toBeCloseTo(-y, 6)
    expect(ty).toBeCloseTo(x, 6)
  })

  it('hands back the same hull for the same model, size and turn, so a remeasure changes nothing', () => {
    expect(measureModelCollisionBox(volume, 'volume', 100, 30).hull)
      .toBe(measureModelCollisionBox(volume, 'volume', 100, 30).hull)
  })

  it('gives a hold that is not a volume no hull', () => {
    const jug = getModelVariants('jug')[0]

    expect(measureModelCollisionBox(jug, 'jug', 100, 0).hull).toBeUndefined()
  })
})
