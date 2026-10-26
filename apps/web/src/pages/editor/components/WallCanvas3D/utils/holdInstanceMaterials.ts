import * as THREE from 'three'
import { colors } from '@/lib/colors'
import { getToonGradientMap } from '@/lib/three/toon'
import { toonConfig } from '../config/sceneStyleConfig'
import type { BatchSpec } from './holdInstanceBatches'
import { patchFacetCue } from './facetCueShader'

const VERTEX_DECLARATIONS = /* glsl */ `
attribute vec4 instanceDiffuse;
attribute vec3 instanceEmissive;
flat varying vec4 vInstanceDiffuse;
flat varying vec3 vInstanceEmissive;
`

const VERTEX_COPY = /* glsl */ `
vInstanceDiffuse = instanceDiffuse;
vInstanceEmissive = instanceEmissive;
`

const FRAGMENT_DECLARATIONS = /* glsl */ `
flat varying vec4 vInstanceDiffuse;
flat varying vec3 vInstanceEmissive;
`

/**
 * Swaps the material's colour, emissive and opacity uniforms for per-instance
 * values. They travel as flat varyings, so every fragment of a hold reads the
 * exact value its single mesh had as a uniform, with no interpolation between.
 */
export function patchInstanceLook(shader: THREE.WebGLProgramParametersWithUniforms) {
  shader.vertexShader = replaceOnce(shader.vertexShader, '#include <common>', `#include <common>\n${VERTEX_DECLARATIONS}`)
  shader.vertexShader = replaceOnce(shader.vertexShader, '#include <begin_vertex>', `#include <begin_vertex>\n${VERTEX_COPY}`)
  shader.fragmentShader = replaceOnce(shader.fragmentShader, '#include <common>', `#include <common>\n${FRAGMENT_DECLARATIONS}`)
  shader.fragmentShader = replaceOnce(shader.fragmentShader, 'vec4 diffuseColor = vec4( diffuse, opacity );', 'vec4 diffuseColor = vInstanceDiffuse;')
  shader.fragmentShader = replaceOnce(shader.fragmentShader, 'vec3 totalEmissiveRadiance = emissive;', 'vec3 totalEmissiveRadiance = vInstanceEmissive;')
}

/** A batch's per-hold look, and the facet cue drawn over volumes (ADR-018) */
function patchHoldInstance(shader: THREE.WebGLProgramParametersWithUniforms) {
  patchInstanceLook(shader)
  patchFacetCue(shader)
}

function replaceOnce(source: string, find: string, replacement: string): string {
  if (!source.includes(find)) throw new Error(`Hold instancing: shader no longer contains "${find}"`)
  return source.replace(find, replacement)
}

/**
 * The material a batch draws with: the toon material each hold had, with its
 * per-hold uniforms moved to the instances, or the ink hull's basic material,
 * which is the same for every hold.
 */
export function createHoldInstanceMaterial(spec: BatchSpec): THREE.Material {
  if (spec.kind === 'outline') {
    return new THREE.MeshBasicMaterial({ color: colors.scene.outline, side: THREE.BackSide })
  }

  const material = new THREE.MeshToonMaterial({
    map: spec.map,
    gradientMap: getToonGradientMap(toonConfig.gradientSteps),
    transparent: spec.transparent,
  })
  if (spec.kind === 'layer') {
    /* Depth-equal triangles over the hold: the offset settles any rounding in
       the layer's favour, and a see-through layer must not hide what is under it */
    material.depthWrite = !spec.transparent
    material.polygonOffset = true
    material.polygonOffsetFactor = -1
    material.polygonOffsetUnits = -1
  }
  /* The same patch for every batch, so they share one compiled program */
  material.onBeforeCompile = patchHoldInstance
  return material
}
