import * as THREE from 'three'
import { FACET_CUE } from '../config/facetCueConfig'
import { PLACEMENT_GLOW } from '../config/placementGlowConfig'
import { PLACEMENT_GLOW_UNIFORMS } from './placementGlowShader'

/**
 * Uniforms every hold material shares for the facet a click would bolt a hold
 * to (ADR-018): its frame in the world and its flat part, plus which cue draws
 * it. The ring itself is the wall's (PLACEMENT_GLOW_UNIFORMS), so it is the
 * same ring on a panel and on a volume. At rest the strength is 0 and the
 * shader skips the work.
 */
export const FACET_CUE_UNIFORMS = {
  uFacetStrength: { value: 0 },
  uFacetCue: { value: 0 },
  uFacetOrigin: { value: new THREE.Vector3() },
  uFacetAxisX: { value: new THREE.Vector3(1, 0, 0) },
  uFacetAxisY: { value: new THREE.Vector3(0, 1, 0) },
  uFacetNormal: { value: new THREE.Vector3(0, 0, 1) },
  uFacetCorners: { value: Array.from({ length: FACET_CUE.maxCorners }, () => new THREE.Vector2()) },
  uFacetCount: { value: 0 },
  uFacetInk: { value: new THREE.Color(PLACEMENT_GLOW.ink) },
  uFacetHalo: { value: new THREE.Color(FACET_CUE.halo) },
}

const VERTEX_DECLARATIONS = /* glsl */ `
varying vec3 vCueWorld;
`

const VERTEX_BODY = /* glsl */ `
#ifdef USE_INSTANCING
vCueWorld = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
#else
vCueWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
#endif
`

const FRAGMENT_DECLARATIONS = /* glsl */ `
varying vec3 vCueWorld;
uniform float uRingStrength;
uniform vec3 uRingCenter;
uniform vec3 uRingAxisX;
uniform vec3 uRingAxisY;
uniform float uRingRadius;
uniform vec3 uRingColor;
uniform float uFacetStrength;
uniform int uFacetCue;
uniform vec3 uFacetOrigin;
uniform vec3 uFacetAxisX;
uniform vec3 uFacetAxisY;
uniform vec3 uFacetNormal;
uniform vec2 uFacetCorners[${FACET_CUE.maxCorners}];
uniform int uFacetCount;
uniform vec3 uFacetInk;
uniform vec3 uFacetHalo;
`

/* Only while a facet is aimed at: the ring is the wall's ring, drawn on
   whatever hold surface lies in its plane, so on a volume it lands on the facet
   itself, and a ring aimed at the wall leaves the holds beside it alone. The
   tint and the outline test the fragment against the facet's flat part in the
   facet's own frame */
const FRAGMENT_BODY = /* glsl */ `
if (uFacetStrength > 0.001) {
  float metresPerPixel = max(length(fwidth(vCueWorld)), 1e-5);

  vec3 fromRing = vCueWorld - uRingCenter;
  vec2 onRing = vec2(dot(fromRing, uRingAxisX), dot(fromRing, uRingAxisY));
  float offRing = abs(dot(fromRing, normalize(cross(uRingAxisX, uRingAxisY))));
  float ringDistance = abs(length(onRing) - uRingRadius) / metresPerPixel;
  float dash = step(0.5, fract(atan(onRing.y, onRing.x) / 6.28318 * ${PLACEMENT_GLOW.ringDashes.toFixed(1)}));
  float onRingPlane = 1.0 - step(0.02, offRing);
  float ring = (1.0 - smoothstep(1.0, 2.0, ringDistance)) * dash * onRingPlane;
  /* A volume can be any gym colour, and ink or red on a dark or saturated one
     is under 3:1, so the dashes sit on a pale halo that reads on all of them */
  float ringHalo = (1.0 - smoothstep(2.5, 3.5, ringDistance)) * dash * onRingPlane;
  diffuseColor.rgb = mix(diffuseColor.rgb, uFacetHalo, ringHalo * uRingStrength);

  vec3 fromFacet = vCueWorld - uFacetOrigin;
  if (uFacetCue > 0 && abs(dot(fromFacet, uFacetNormal)) <${FACET_CUE.onPlaneM.toFixed(4)}) {
    vec2 p = vec2(dot(fromFacet, uFacetAxisX), dot(fromFacet, uFacetAxisY));
    float inside = 1.0;
    float edgeDistance = 1e9;
    float along = 0.0;
    for (int i = 0; i < ${FACET_CUE.maxCorners}; i++) {
      if (i >= uFacetCount) break;
      vec2 a = uFacetCorners[i];
      vec2 b = uFacetCorners[i + 1 == uFacetCount ? 0 : i + 1];
      vec2 edge = b - a;
      vec2 toP = p - a;
      if (edge.x * toP.y - edge.y * toP.x < 0.0) inside = 0.0;
      float t = clamp(dot(toP, edge) / max(dot(edge, edge), 1e-12), 0.0, 1.0);
      float distance = length(toP - edge * t);
      if (distance < edgeDistance) {
        edgeDistance = distance;
        along = t * length(edge);
      }
    }
    if (uFacetCue == 1) {
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), inside * ${FACET_CUE.tint.toFixed(2)} * uFacetStrength);
    } else if (uFacetCue == 2) {
      float line = 1.0 - smoothstep(1.0, 2.0, edgeDistance / metresPerPixel);
      float lineHalo = 1.0 - smoothstep(2.5, 3.5, edgeDistance / metresPerPixel);
      float period = ${(FACET_CUE.dashPx + FACET_CUE.gapPx).toFixed(1)};
      float onDash = step(fract(along / metresPerPixel / period), ${(FACET_CUE.dashPx / (FACET_CUE.dashPx + FACET_CUE.gapPx)).toFixed(4)});
      diffuseColor.rgb = mix(diffuseColor.rgb, uFacetHalo, lineHalo * onDash * uFacetStrength);
      diffuseColor.rgb = mix(diffuseColor.rgb, uFacetInk, line * onDash * uFacetStrength);
    }
  }

  diffuseColor.rgb = mix(diffuseColor.rgb, uRingColor, ring * uRingStrength);
}
`

/** Patches a hold material (a batch's or a hold's own) with the facet cue */
export function patchFacetCue(shader: Parameters<THREE.Material['onBeforeCompile']>[0]): void {
  shader.uniforms.uRingStrength = PLACEMENT_GLOW_UNIFORMS.uRingStrength
  shader.uniforms.uRingCenter = PLACEMENT_GLOW_UNIFORMS.uRingCenter
  shader.uniforms.uRingAxisX = PLACEMENT_GLOW_UNIFORMS.uRingAxisX
  shader.uniforms.uRingAxisY = PLACEMENT_GLOW_UNIFORMS.uRingAxisY
  shader.uniforms.uRingRadius = PLACEMENT_GLOW_UNIFORMS.uRingRadius
  shader.uniforms.uRingColor = PLACEMENT_GLOW_UNIFORMS.uRingColor
  Object.assign(shader.uniforms, FACET_CUE_UNIFORMS)

  shader.vertexShader = replaceOnce(shader.vertexShader, '#include <common>', `#include <common>\n${VERTEX_DECLARATIONS}`)
  shader.vertexShader = replaceOnce(shader.vertexShader, '#include <project_vertex>', `#include <project_vertex>\n${VERTEX_BODY}`)
  shader.fragmentShader = replaceOnce(shader.fragmentShader, '#include <common>', `#include <common>\n${FRAGMENT_DECLARATIONS}`)
  shader.fragmentShader = replaceOnce(shader.fragmentShader, '#include <color_fragment>', `#include <color_fragment>\n${FRAGMENT_BODY}`)
}

function replaceOnce(source: string, find: string, replacement: string): string {
  if (!source.includes(find)) throw new Error(`Facet cue: shader no longer contains "${find}"`)
  return source.replace(find, replacement)
}
