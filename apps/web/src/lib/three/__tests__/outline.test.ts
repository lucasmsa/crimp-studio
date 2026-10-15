// @vitest-environment node
/// <reference types="node" />
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { HOLD_EMBED_DEPTH } from '@crimp-studio/wall-geometry'
import { createOutlineGeometry } from '../outline'
import { holdModelVariants } from '@/pages/editor/components/WallCanvas3D/config/holdModelConfig.generated'
import { toonConfig } from '@/pages/editor/components/WallCanvas3D/config/sceneStyleConfig'
import { getModelScaleFactor } from '@/pages/editor/components/WallCanvas3D/utils/holdModels'
import { DEFAULT_HOLD_SIZE } from '@/pages/editor/components/WallCanvas3D/config/holdGeometryConfig'

const PUBLIC = resolve(__dirname, '../../../../public')
const THICKNESS = toonConfig.holdOutline
const BASE_EPSILON = 1e-4

function loadGeometry(path: string): Promise<THREE.BufferGeometry> {
  const file = readFileSync(resolve(PUBLIC, `.${path}`))
  const data = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)
  return new Promise((done, fail) =>
    new GLTFLoader().parse(data, '', (gltf) => {
      let geometry: THREE.BufferGeometry | null = null
      gltf.scene.traverse((child) => {
        if (!geometry && (child as THREE.Mesh).isMesh) geometry = (child as THREE.Mesh).geometry
      })
      if (geometry) done(geometry)
      else fail(new Error(`no mesh in ${path}`))
    }, fail),
  )
}

/**
 * Welded vertices on the base outline whose sides rise steeply outward: in
 * the mounting plane, touching side faces whose summed normal leans outward
 * by more than 45 degrees. Shallow sides and undercuts legitimately get a
 * thin stroke at the base, so they are left out.
 */
function steepBaseRimVertices(welded: THREE.BufferGeometry): number[] {
  const position = welded.getAttribute('position')
  const index = welded.index!.array
  const onBase = (i: number) => position.getZ(i) <= BASE_EPSILON
  const sideNormals = new Map<number, THREE.Vector3>()
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  const c = new THREE.Vector3()
  for (let f = 0; f < index.length; f += 3) {
    const corners = [index[f], index[f + 1], index[f + 2]]
    if (corners.every(onBase)) continue

    a.fromBufferAttribute(position, corners[0])
    b.fromBufferAttribute(position, corners[1])
    c.fromBufferAttribute(position, corners[2])
    const faceNormal = c.sub(b).cross(a.sub(b))
    for (const i of corners.filter(onBase)) {
      sideNormals.set(i, (sideNormals.get(i) ?? new THREE.Vector3()).add(faceNormal))
    }
  }
  return [...sideNormals]
    .filter(([, normal]) => {
      normal.normalize()
      return Math.hypot(normal.x, normal.y) > Math.SQRT1_2
    })
    .map(([i]) => i)
}

describe('createOutlineGeometry on volume models', () => {
  for (const model of holdModelVariants.volume ?? []) {
    it(`${model.variant}: the stroke stands out along the base where the sides rise steeply`, async () => {
      const geometry = (await loadGeometry(model.path)).clone()
      const scale = getModelScaleFactor(model, 'volume', DEFAULT_HOLD_SIZE)
      geometry.scale(scale, scale, scale)

      const bare = new THREE.BufferGeometry()
      bare.setAttribute('position', geometry.getAttribute('position').clone())
      if (geometry.index) bare.setIndex(geometry.index.clone())
      const welded = mergeVertices(bare, 1e-4)
      const hull = createOutlineGeometry(geometry, THICKNESS, { minZ: HOLD_EMBED_DEPTH + 0.002 })

      const before = welded.getAttribute('position')
      const after = hull.getAttribute('position')
      const rim = steepBaseRimVertices(welded)
      const thin = rim.filter((i) =>
        Math.hypot(after.getX(i) - before.getX(i), after.getY(i) - before.getY(i)) < THICKNESS * 0.5,
      )

      expect(rim.length).toBeGreaterThan(0)
      expect(thin.length / rim.length).toBeLessThan(0.05)
    })
  }
})
