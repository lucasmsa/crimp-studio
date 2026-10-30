import { describe, expect, it } from 'vitest'
import { contactShadingIntensity } from '../contactShadingFade'

describe('contactShadingIntensity', () => {
  it('rises from nothing to full over the fade and stays there', () => {
    const steps = [0, 50, 100, 150, 400].map((ms) => contactShadingIntensity(ms, 150, 4))

    expect(steps[0]).toBe(0)
    expect(steps[1]).toBeGreaterThan(0)
    expect(steps[2]).toBeGreaterThan(steps[1])
    expect(steps[3]).toBe(4)
    expect(steps[4]).toBe(4)
  })
})
