import * as THREE from 'three'
import { colors } from '@/lib/colors'
import { shadeHatchConfig as hatch } from '../config/sceneStyleConfig'
import { patchPlacementGlow, placementGlowCacheKey } from './placementGlowShader'

/** Shared by every panel material, so the ink is one value for the whole wall */
export const SHADE_HATCH_UNIFORMS = {
  uHatchInk: { value: new THREE.Color(colors.scene.outline) },
}

const f = (n: number) => n.toFixed(4)

/* Runs on the lit colour, just before the toon shader writes it. Shade is the
   lit colour against the plywood's own colour, so a dark panel paint is not
   mistaken for shadow. vGlowWorld comes from the placement glow's patch */
const FRAGMENT_BODY = /* glsl */ `
{
  vec3 toLuma = vec3(0.2126, 0.7152, 0.0722);
  float shade = dot(outgoingLight, toLuma) / max(dot(diffuseColor.rgb, toLuma), 1e-3);
  float weight = 1.0 - smoothstep(${f(hatch.shadeFull)}, ${f(hatch.shadeStart)}, shade);
  float across = dot(vGlowWorld, normalize(vec3(1.0, 1.0, 0.35))) / ${f(hatch.pitchM)};
  float perPixel = fwidth(across);
  float legible = 1.0 - smoothstep(${f(hatch.fadeStart)}, ${f(hatch.fadeEnd)}, perPixel);
  float halfWidth = ${f(hatch.maxHalfWidth)} * weight;
  float line = 1.0 - smoothstep(halfWidth - perPixel, halfWidth + perPixel, abs(fract(across) - 0.5));
  vec3 inked = mix(outgoingLight, uHatchInk, ${f(hatch.inkShare)});
  outgoingLight = mix(outgoingLight, inked, line * step(0.01, weight) * ${f(hatch.strength)} * legible);
}
`

/**
 * The editor's toon panels: the placement glow, then ink hatching in shade
 * (ADR-022). The hatching reads the glow's world position, so it goes second.
 */
export function patchWallMaterial(shader: Parameters<THREE.Material['onBeforeCompile']>[0]): void {
  patchPlacementGlow(shader)
  Object.assign(shader.uniforms, SHADE_HATCH_UNIFORMS)
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform vec3 uHatchInk;')
    .replace('#include <opaque_fragment>', `${FRAGMENT_BODY}\n#include <opaque_fragment>`)
}

/** One compiled program for every hatched panel, apart from the glow-only ones */
export function wallMaterialCacheKey(): string {
  return `${placementGlowCacheKey()}+shade-hatch`
}
