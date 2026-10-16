/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { HOLD_FINISHES } from '@/stores/wallStore'
import { FAMILY_GLYPHS, FINISH_GLYPHS } from '../holdGlyphs'
import { VOLUME_FAMILIES } from '../volumeFamilies'

const channel = (value: number) => {
  const c = value / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((at) => channel(parseInt(hex.slice(at, at + 2), 16)))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a: string, b: string) => {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y)
  return (light + 0.05) / (dark + 0.05)
}

/* Vitest stubs CSS imports, so the theme tokens are read from the file itself */
const css = readFileSync(resolve(__dirname, '../../../../index.css'), 'utf8')

/* The outline is currentColor: the button's text, idle or selected, in either theme */
function outlineColors(): string[] {
  const block = (selector: string) => css.slice(css.indexOf(selector), css.indexOf('}', css.indexOf(selector)))
  const token = (text: string, name: string) => text.match(new RegExp(`--${name}:\\s*(#[0-9A-Fa-f]{6})`))![1]
  return [':root {', '.dark, [data-theme="dark"] {'].flatMap((selector) => {
    const text = block(selector)
    return [token(text, 'foreground'), token(text, 'primary-foreground')]
  })
}

const allGlyphs = [...Object.values(FAMILY_GLYPHS), ...Object.values(FINISH_GLYPHS)]

describe('hold card glyphs', () => {
  it('draws every volume family, every finish and chalk', () => {
    expect(Object.keys(FAMILY_GLYPHS).sort()).toEqual([...VOLUME_FAMILIES].sort())
    expect(Object.keys(FINISH_GLYPHS).sort()).toEqual([...HOLD_FINISHES, 'chalk'].sort())
  })

  it('outlines every glyph in the button text colour, so the selected state flips it', () => {
    for (const layers of allGlyphs) {
      expect(layers.some((layer) => layer.stroke === 'currentColor' && layer.width > 0)).toBe(true)
    }
  })

  it('fills every material so its outline clears 3:1 in every theme and state', () => {
    const outlines = outlineColors()
    /* The first layer of every glyph is its material; the marks drawn over it are detail */
    const fills = new Set(allGlyphs.map((layers) => layers[0].fill))

    expect(outlines).toHaveLength(4)
    expect([...fills].every((fill) => fill.startsWith('#'))).toBe(true)
    for (const fill of fills) {
      for (const outline of outlines) {
        expect(contrast(fill, outline), `${fill} under ${outline}`).toBeGreaterThanOrEqual(3)
      }
    }
  })
})
