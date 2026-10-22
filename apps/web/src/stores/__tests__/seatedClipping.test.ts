// @vitest-environment node
/// <reference types="node" />
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { CM_TO_M, createRootFaceTree, faceMount, HOLD_EMBED_DEPTH, type Point2 } from '@crimp-studio/wall-geometry'
import type { Hold, HoldType } from '../wallStore'
import { planFittedFacetPlacement } from '../utils/holdPlacement'
import { measureHoldFootprint } from '@/pages/editor/components/WallCanvas3D/utils/holdFootprint'
import { getModelScaleFactor } from '@/pages/editor/components/WallCanvas3D/utils/holdModels'
import { volumeFacets } from '@/pages/editor/components/WallCanvas3D/utils/volumeFacets'
import { holdModelVariants, type HoldModelVariant } from '@/pages/editor/components/WallCanvas3D/config/holdModelConfig.generated'
import { holdGeometryConfigs } from '@/pages/editor/components/WallCanvas3D/config/holdGeometryConfig'

const PUBLIC = resolve(__dirname, '../../../public')
const FACES = createRootFaceTree(300, 500, '#E8D5B7')
/** How far a mesh may stray past its facet's edge or below its plane, cm: rounding, not a hang */
const TOLERANCE_CM = 0.05
const HOLD_TYPES: HoldType[] = ['jug', 'crimp', 'sloper', 'pinch', 'pocket']
const ROTATIONS = [0, 45]

/** A hold model's outline seen from the front, and how far below its back it reaches, at native scale */
async function outlineOf(model: HoldModelVariant): Promise<{ outline: Point2[]; lowest: number }> {
  const file = readFileSync(resolve(PUBLIC, `.${model.path}`))
  const gltf = await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), '')
  const points: Point2[] = []
  let lowest = Infinity
  gltf.scene.traverse((child) => {
    const mesh = child as THREE.Mesh
    if (!mesh.isMesh) return
    const position = mesh.geometry.getAttribute('position')
    for (let i = 0; i < position.count; i++) {
      points.push([position.getX(i), position.getY(i)])
      lowest = Math.min(lowest, position.getZ(i))
    }
  })
  return { outline: convexOutline(points), lowest }
}

function convexOutline(points: Point2[]): Point2[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const cross = (o: Point2, a: Point2, b: Point2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const half = (list: Point2[]) => {
    const chain: Point2[] = []
    for (const p of list) {
      while (chain.length >= 2 && cross(chain[chain.length - 2], chain[chain.length - 1], p) <= 0) chain.pop()
      chain.push(p)
    }
    return chain.slice(0, -1)
  }
  return [...half(sorted), ...half([...sorted].reverse())]
}

/** How far a point lies outside a counter-clockwise convex polygon, cm; zero or less inside */
function outside(polygon: readonly Point2[], [u, v]: Point2): number {
  let worst = -Infinity
  polygon.forEach(([au, av], index) => {
    const [bu, bv] = polygon[(index + 1) % polygon.length]
    const length = Math.hypot(bu - au, bv - av)
    if (length === 0) return
    worst = Math.max(worst, -((bu - au) * (v - av) - (bv - av) * (u - au)) / length)
  })
  return worst
}

const volumes = (holdModelVariants.volume ?? []).filter((model) => model.facets?.length)

describe('a hold on a volume facet stays on it (ADR-018, ADR-019)', () => {
  it.each(HOLD_TYPES)('keeps every %s model\'s whole outline on the facet, at its middle and against each edge, turned or not', async (type) => {
    const failures: string[] = []
    let attempts = 0
    let checked = 0
    for (const model of holdModelVariants[type] ?? []) {
      const { outline, lowest } = await outlineOf(model)
      const footprintAt = (size: number, rotation: number) => measureHoldFootprint(type, model.variant, size, rotation)

      for (const volumeModel of volumes) {
        const volume: Hold = {
          id: 'v', type: 'volume', variant: volumeModel.variant, mount: faceMount(FACES.rootId), u: 150, v: 250, size: 10,
          collisionBox: measureHoldFootprint('volume', volumeModel.variant, 10),
        }
        const wall = { faces: FACES, holds: [volume] }

        for (const facet of volumeFacets(volume)) {
          const aims: Point2[] = [[0, 0], ...facet.polygon.map((corner, index): Point2 => {
            const next = facet.polygon[(index + 1) % facet.polygon.length]
            return [(corner[0] + next[0]) / 2, (corner[1] + next[1]) / 2]
          })]
          for (const rotation of ROTATIONS) {
            for (const [aimU, aimV] of aims) {
              const plan = planFittedFacetPlacement(wall, 'v', facet.index, aimU, aimV, (size) => footprintAt(size, rotation), 10)!
              attempts++
              if (!plan.fits) continue
              checked++
              const scale = getModelScaleFactor(model, type, plan.size)
              const turn = THREE.MathUtils.degToRad(rotation)
              const stray = Math.max(...outline.map(([x, y]): number => outside(facet.polygon, [
                plan.u + ((x * Math.cos(turn) - y * Math.sin(turn)) * scale) / CM_TO_M,
                plan.v + ((x * Math.sin(turn) + y * Math.cos(turn)) * scale) / CM_TO_M,
              ])))
              /* The back sits at the embed depth below the facet, as on a panel */
              const sunk = -(lowest * scale + holdGeometryConfigs[type].zOffset - HOLD_EMBED_DEPTH) / CM_TO_M
              if (stray > TOLERANCE_CM || sunk > HOLD_EMBED_DEPTH / CM_TO_M + TOLERANCE_CM) {
                failures.push(`${model.variant} on ${volumeModel.variant}#${facet.index} at ${aimU.toFixed(0)},${aimV.toFixed(0)} turned ${rotation}: ${stray.toFixed(2)}cm past the edge, ${sunk.toFixed(2)}cm deep`)
              }
            }
          }
        }
      }
    }
    expect(failures.slice(0, 8), `${failures.length} placements hang off their facet`).toEqual([])
    /* Most placements land, so the sweep is not passing on what it skipped */
    expect(checked / attempts).toBeGreaterThan(0.8)
  }, 600_000)
})
