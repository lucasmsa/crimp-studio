import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { colors } from '@/lib/colors'
import { PLACEMENT_GLOW_UNIFORMS } from '../placementGlowShader'
import { patchWallMaterial, SHADE_HATCH_UNIFORMS, wallMaterialCacheKey } from '../shadeHatchShader'

function toonShader() {
  const toon = THREE.ShaderLib.toon
  return { uniforms: THREE.UniformsUtils.clone(toon.uniforms), vertexShader: toon.vertexShader, fragmentShader: toon.fragmentShader }
}

describe('patchWallMaterial', () => {
  it('hatches the lit colour just before the toon shader writes it, after the glow', () => {
    const shader = toonShader()

    patchWallMaterial(shader as never)

    const fragment = shader.fragmentShader
    const glow = fragment.indexOf('uGlowStrength > 0.001')
    const hatch = fragment.indexOf('mix(outgoingLight, uHatchInk')
    const write = fragment.indexOf('#include <opaque_fragment>')
    const lit = fragment.indexOf('vec3 outgoingLight =')
    expect(glow).toBeGreaterThan(-1)
    expect(hatch).toBeGreaterThan(lit)
    expect(hatch).toBeLessThan(write)
    expect(fragment).toContain('uniform vec3 uHatchInk;')
    expect(shader.vertexShader).toContain('vGlowWorld')
  })

  it('shares one ink, the outline colour, across every panel, with the glow uniforms', () => {
    const first = toonShader()
    const second = toonShader()

    patchWallMaterial(first as never)
    patchWallMaterial(second as never)

    expect(first.uniforms.uHatchInk).toBe(SHADE_HATCH_UNIFORMS.uHatchInk)
    expect(second.uniforms.uHatchInk).toBe(first.uniforms.uHatchInk)
    expect(first.uniforms.uGlowStrength).toBe(PLACEMENT_GLOW_UNIFORMS.uGlowStrength)
    expect(`#${SHADE_HATCH_UNIFORMS.uHatchInk.value.getHexString()}`.toUpperCase()).toBe(colors.scene.outline.toUpperCase())
  })

  it('keeps hatched panels in their own compiled program', () => {
    expect(wallMaterialCacheKey()).toBe('placement-glow+shade-hatch')
  })
})
