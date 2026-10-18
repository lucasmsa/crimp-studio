import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type { HoldSurfaceLayer } from '../../hooks/useHoldSurface'
import { holdInstanceSlots } from '../holdInstanceSlots'
import { createHoldInstanceMaterial, patchInstanceLook } from '../holdInstanceMaterials'

const geometry = new THREE.BoxGeometry()
const outline = new THREE.BoxGeometry()
const grit = new THREE.Texture()
const chalk = new THREE.Texture()

const layers: HoldSurfaceLayer[] = [
  { key: 'grit-grip-0', part: 'grip', geometry, map: grit, tinted: true, opacity: 1 },
  { key: 'chalk-full-1', part: 'full', geometry, map: chalk, tinted: false, opacity: 0.3 },
  { key: 'chalk-grip-2', part: 'grip', geometry, map: chalk, tinted: false, opacity: 0.8 },
]

function slots(fade = 1, color: THREE.ColorRepresentation = '#25E712') {
  return holdInstanceSlots({
    geometry, map: null, layers, outline, color, emissive: '#ffffff', emissiveIntensity: 0.25, opacity: 1, fade,
  })
}

describe('holdInstanceSlots', () => {
  it('asks for the body, the ink hull and every layer, as HoldMesh drew them', () => {
    expect(slots().map((slot) => slot.spec.kind)).toEqual(['body', 'outline', 'layer', 'layer', 'layer'])
  })

  it('tints grit with the hold and keeps chalk white', () => {
    const [, , gritSlot, haze] = slots()

    expect(gritSlot.look.diffuse.getHexString()).toBe('25e712')
    expect(haze.look.diffuse.getHexString()).toBe('ffffff')
  })

  it('fades chalk on an unfocused panel and leaves grit opaque', () => {
    const [, , gritSlot, haze, heavy] = slots(0.55)

    expect(gritSlot.look.opacity).toBe(1)
    expect(gritSlot.spec.transparent).toBe(false)
    expect(haze.look.opacity).toBeCloseTo(0.3 * 0.55)
    expect(heavy.look.opacity).toBeCloseTo(0.8 * 0.55)
  })

  it('puts the heavy grip chalk after the haze, and nothing else out of order', () => {
    expect(slots().map((slot) => slot.spec.order)).toEqual([0, 0, 0, 0, 1])
  })

  it('carries a refusal red through body and tinted layers alike', () => {
    const [bodySlot, , gritSlot] = slots(1, '#EF4444')

    expect(bodySlot.look.diffuse.getHexString()).toBe('ef4444')
    expect(gritSlot.look.diffuse.getHexString()).toBe('ef4444')
  })
})

describe('hold instance materials', () => {
  it('reads colour, emissive and opacity from the instance in the toon shader', () => {
    const shader = {
      vertexShader: THREE.ShaderLib.toon.vertexShader,
      fragmentShader: THREE.ShaderLib.toon.fragmentShader,
    } as THREE.WebGLProgramParametersWithUniforms

    patchInstanceLook(shader)

    expect(shader.vertexShader).toContain('vInstanceDiffuse = instanceDiffuse;')
    expect(shader.fragmentShader).toContain('vec4 diffuseColor = vInstanceDiffuse;')
    expect(shader.fragmentShader).toContain('vec3 totalEmissiveRadiance = vInstanceEmissive;')
    expect(shader.fragmentShader).toContain('flat varying vec4 vInstanceDiffuse;')
  })

  it('fails loudly if three renames a line it replaces', () => {
    const shader = { vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '#include <common>' } as THREE.WebGLProgramParametersWithUniforms

    expect(() => patchInstanceLook(shader)).toThrow(/no longer contains/)
  })

  it('gives layers the polygon offset and depth rules HoldSurfaceLayers had', () => {
    const haze = createHoldInstanceMaterial({ kind: 'layer', geometry, map: chalk, transparent: true, order: 0 })
    const gritLayer = createHoldInstanceMaterial({ kind: 'layer', geometry, map: grit, transparent: false, order: 0 })
    const hull = createHoldInstanceMaterial({ kind: 'outline', geometry: outline, map: null, transparent: false, order: 0 })

    expect(haze.transparent && !haze.depthWrite && haze.polygonOffset && haze.polygonOffsetFactor === -1).toBe(true)
    expect(gritLayer.depthWrite).toBe(true)
    expect(hull.side).toBe(THREE.BackSide)
    expect(hull).toBeInstanceOf(THREE.MeshBasicMaterial)
  })
})
