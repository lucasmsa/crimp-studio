import { describe, expect, it } from 'vitest'
import { holdModelVariants } from '@/pages/editor/components/WallCanvas3D/config/holdModelConfig.generated'
import { modelThumbUrl } from '@/pages/editor/utils/holdThumbs'
import { buildThumbCatalog, shotDensities, shotFromQuery, shotToQuery } from '../thumbCatalog'

const fileOf = (url: string) => url.split('/').pop()!.replace('.webp', '')

describe('buildThumbCatalog', () => {
  it('bakes every picture the hold card asks for, once', () => {
    const files = buildThumbCatalog().map((shot) => shot.file)
    const wanted = Object.values(holdModelVariants).flatMap((variants) => variants!.map(({ variant }) => fileOf(modelThumbUrl(variant))))

    expect(new Set(files).size).toBe(files.length)
    expect([...files].sort()).toEqual([...wanted].sort())
  })

  it('round-trips a shot through the studio address', () => {
    const shot = { ...buildThumbCatalog().find((entry) => entry.file === 'model-vol_box')!, finish: 'dualtex' as const, chalk: true }

    expect(shotFromQuery(`?${shotToQuery(shot)}`)).toEqual(shot)
    expect(shotFromQuery('?type=jug')).toBeNull()
  })

  it('bakes every tile for 1x to 3x screens', () => {
    expect(shotDensities()).toEqual([1, 2, 3])
  })
})
