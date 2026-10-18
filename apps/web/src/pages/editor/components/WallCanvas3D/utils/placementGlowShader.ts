import * as THREE from 'three'
import { PLACEMENT_GLOW } from '../config/placementGlowConfig'
import { BOLT_PITCH_M } from './placementGlow'
import { TNUTS_PER_PANEL } from './wallTexture'

/**
 * Uniforms every wall panel's material shares, so one write from the pointer
 * reaches every panel at once and the glow runs across seams and bends in
 * world space. At rest the strengths are 0 and the shader skips the work.
 */
export const PLACEMENT_GLOW_UNIFORMS = {
  uGlowStrength: { value: 0 },
  uGlowCenter: { value: new THREE.Vector3() },
  uGlowRadius: { value: PLACEMENT_GLOW.radiusBolts * BOLT_PITCH_M },
  uTargetBolt: { value: new THREE.Vector3() },
  uRingStrength: { value: 0 },
  uRingCenter: { value: new THREE.Vector3() },
  uRingAxisX: { value: new THREE.Vector3(1, 0, 0) },
  uRingAxisY: { value: new THREE.Vector3(0, 1, 0) },
  uRingRadius: { value: 0.1 },
  uGlowInk: { value: new THREE.Color(PLACEMENT_GLOW.ink) },
  uRingColor: { value: new THREE.Color(PLACEMENT_GLOW.ink) },
}

const VERTEX_DECLARATIONS = /* glsl */ `
varying vec3 vGlowWorld;
`

const VERTEX_BODY = /* glsl */ `
vGlowWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
`

const FRAGMENT_DECLARATIONS = /* glsl */ `
varying vec3 vGlowWorld;
uniform float uGlowStrength;
uniform vec3 uGlowCenter;
uniform float uGlowRadius;
uniform vec3 uTargetBolt;
uniform float uRingStrength;
uniform vec3 uRingCenter;
uniform vec3 uRingAxisX;
uniform vec3 uRingAxisY;
uniform float uRingRadius;
uniform vec3 uGlowInk;
uniform vec3 uRingColor;
`

/* T-nuts come from the texture's own grid (TNUTS_PER_PANEL cells per tile),
   so a lit bolt sits exactly on a drawn one on every panel. Sizes have a floor
   of a few pixels, or a lit bolt and the ring vanish at the default framing */
const FRAGMENT_BODY = /* glsl */ `
#ifdef USE_MAP
if (uGlowStrength > 0.001 || uRingStrength > 0.001) {
  float metresPerPixel = length(fwidth(vGlowWorld));
  vec2 cell = fract(vMapUv * ${TNUTS_PER_PANEL.toFixed(1)}) - 0.5;
  float fromBolt = length(cell) * ${BOLT_PITCH_M.toFixed(5)};
  float reach = 1.0 - smoothstep(uGlowRadius * 0.45, uGlowRadius, distance(vGlowWorld, uGlowCenter));
  float onTarget = 1.0 - step(${BOLT_PITCH_M.toFixed(5)} * 0.5, distance(vGlowWorld, uTargetBolt));
  float lit = max(reach, onTarget);
  float boltRadius = max(mix(0.008, ${PLACEMENT_GLOW.litBoltRadiusM.toFixed(4)}, lit), metresPerPixel * 2.2 * lit);
  float bolt = 1.0 - smoothstep(boltRadius - metresPerPixel, boltRadius + metresPerPixel, fromBolt);
  diffuseColor.rgb = mix(diffuseColor.rgb, uGlowInk, bolt * lit * uGlowStrength * ${PLACEMENT_GLOW.darken.toFixed(2)});

  vec3 fromRing = vGlowWorld - uRingCenter;
  vec2 onRing = vec2(dot(fromRing, uRingAxisX), dot(fromRing, uRingAxisY));
  float offPlane = abs(dot(fromRing, normalize(cross(uRingAxisX, uRingAxisY))));
  float ringDistance = abs(length(onRing) - uRingRadius) / max(metresPerPixel, 1e-5);
  float ring = 1.0 - smoothstep(1.0, 2.0, ringDistance);
  float dash = step(0.5, fract(atan(onRing.y, onRing.x) / 6.28318 * ${PLACEMENT_GLOW.ringDashes.toFixed(1)}));
  ring *= dash * (1.0 - step(0.02, offPlane));
  diffuseColor.rgb = mix(diffuseColor.rgb, uRingColor, ring * uRingStrength);
}
#endif
`

/** Stable key so every patched wall material shares one compiled program */
export function placementGlowCacheKey(): string {
  return 'placement-glow'
}

/** Patches a wall panel material (toon or standard) with the empty-wall glow */
export function patchPlacementGlow(shader: Parameters<THREE.Material['onBeforeCompile']>[0]): void {
  Object.assign(shader.uniforms, PLACEMENT_GLOW_UNIFORMS)

  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${VERTEX_DECLARATIONS}`)
    .replace('#include <project_vertex>', `#include <project_vertex>\n${VERTEX_BODY}`)

  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${FRAGMENT_DECLARATIONS}`)
    .replace('#include <map_fragment>', `#include <map_fragment>\n${FRAGMENT_BODY}`)
}
