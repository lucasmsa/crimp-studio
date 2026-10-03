import { describe, it, expect } from 'vitest'
import { inFamily, volumeFamilyOf, volumeShapeOf, volumeVariant } from '../volumeFamilies'
import { formatVariantLabel } from '../../utils/variantLabel'

describe('volume families', () => {
  it('reads the volume ids saved before families as Plywood', () => {
    expect(volumeFamilyOf('vol_tetra_tall')).toBe('plywood')
    expect(volumeFamilyOf('vol_box')).toBe('plywood')
  })

  it('tells the families apart by prefix', () => {
    expect(volumeFamilyOf('vol_glass_ramp')).toBe('fibreglass')
    expect(volumeFamilyOf('vol_macro_ramp')).toBe('macro')
    expect(volumeFamilyOf('ch1_xs')).toBeNull()
    expect(volumeFamilyOf(undefined)).toBeNull()
  })

  it('moves a shape between families', () => {
    expect(volumeShapeOf('vol_macro_tetra_squat')).toBe('tetra_squat')
    expect(inFamily('vol_tetra_squat', 'fibreglass')).toBe('vol_glass_tetra_squat')
    expect(inFamily('vol_glass_rail_long', 'plywood')).toBe('vol_rail_long')
    expect(volumeVariant('macro', 'box')).toBe('vol_macro_box')
  })

  it('names a shape the same in every family', () => {
    expect(formatVariantLabel('vol_macro_tetra_ridge')).toBe(formatVariantLabel('vol_tetra_ridge'))
    expect(formatVariantLabel('vol_glass_box')).toBe('BOX')
  })
})
