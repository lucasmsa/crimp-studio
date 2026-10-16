import { describe, expect, it } from 'vitest'
import { HOLD_FINISHES } from '@/stores/wallStore'
import { holdModelVariants } from '@/pages/editor/components/WallCanvas3D/config/holdModelConfig.generated'
import { CHALK_THUMB_URL, familyThumbUrl, finishThumbUrl, modelThumbUrl } from '@/pages/editor/utils/holdThumbs'
import { VOLUME_FAMILIES } from '@/pages/editor/config/volumeFamilies'
import { buildThumbCatalog, shotDensities, shotFromQuery, shotToQuery } from '../thumbCatalog'

const fileOf = (url: string) => url.split('/').pop()!.replace('.webp', '')

describe('buildThumbCatalog', () => {
  it('bakes every picture the hold card asks for, once', () => {
    const files = buildThumbCatalog().map((shot) => shot.file)
    const wanted = [
      ...Object.values(holdModelVariants).flatMap((variants) => variants!.map(({ variant }) => fileOf(modelThumbUrl(variant)))),
      ...HOLD_FINISHES.map((finish) => fileOf(finishThumbUrl(finish))),
      fileOf(CHALK_THUMB_URL),
      ...VOLUME_FAMILIES.map((family) => fileOf(familyThumbUrl(family))),
    ]

    expect(new Set(files).size).toBe(files.length)
    expect([...files].sort()).toEqual([...wanted].sort())
  })

  it('round-trips a shot through the studio address', () => {
    const shot = buildThumbCatalog().find((entry) => entry.file === 'chalk')!

    expect(shotFromQuery(`?${shotToQuery(shot)}`)).toEqual(shot)
    expect(shotFromQuery('?type=jug')).toBeNull()
  })

  it('bakes model tiles for 1x to 3x screens and texture dots once', () => {
    const catalog = buildThumbCatalog()

    expect(shotDensities(catalog.find((shot) => shot.file === 'model-vol_box')!)).toEqual([1, 2, 3])
    expect(shotDensities(catalog.find((shot) => shot.file === 'chalk')!)).toEqual([1])
  })
})
