import { describe, expect, it } from 'vitest'
import { modelTileColumns } from '../utils/holdThumbs'

describe('modelTileColumns', () => {
  it('lays four models out as one row, so none sits alone on a second row', () => {
    expect(modelTileColumns(4)).toBe(4)
  })

  it('keeps three columns for six models, two full rows', () => {
    expect(modelTileColumns(6)).toBe(3)
  })

  it('never leaves a lone tile on the last row for the counts the packs ship', () => {
    for (const count of [4, 6]) {
      const columns = modelTileColumns(count)

      expect(count % columns).toBe(0)
    }
  })
})
