import { describe, it, expect } from 'vitest'
import * as THREE from 'three'
import { buildSurfaceGeometry, FINISH_TILE_M, measureFootprint } from '../holdSurface'
import { CHALK_TILES_M, chalkTileFor, createTexturePool, FINISH_POOL_SIZE } from '../finishTextures'
import { getSurfaceConfig } from '../../config/holdFinishConfig'

/* A 10cm box standing off the wall: one face up, one down, four others */
const box = () => new THREE.BoxGeometry(0.1, 0.1, 0.1)

describe('buildSurfaceGeometry', () => {
  it('keeps every triangle and gives each one UVs', () => {
    const source = box()

    const { full } = buildSurfaceGeometry(source)

    expect(full.getAttribute('position').count).toBe(source.index!.count)
    expect(full.getAttribute('uv').count).toBe(full.getAttribute('position').count)
    expect(full.getAttribute('normal').count).toBe(full.getAttribute('position').count)
  })

  it('puts only the upward-facing side, in the hold\'s own frame, on the grip', () => {
    const { grip } = buildSurfaceGeometry(box())

    const ys = Array.from({ length: grip.getAttribute('position').count }, (_, i) => grip.getAttribute('position').getY(i))
    expect(ys).toHaveLength(6)
    ys.forEach((y) => expect(y).toBeCloseTo(0.05))
  })

  it('keeps the grip side when the hold turns, since the hold frame turns with it', () => {
    /* A hold turned half a turn: what was its top is now its bottom in the
       face's frame, but the geometry is still built in the hold's own frame */
    const geometry = box()
    const { grip } = buildSurfaceGeometry(geometry)
    const mesh = new THREE.Mesh(grip)
    mesh.rotation.z = Math.PI
    mesh.updateMatrixWorld()

    const world = new THREE.Vector3().fromBufferAttribute(grip.getAttribute('position'), 0).applyMatrix4(mesh.matrixWorld)
    expect(world.y).toBeCloseTo(-0.05)
  })

  it('scales UVs to real size, so a texture tile covers the same hold surface on every hold', () => {
    const { full } = buildSurfaceGeometry(box())

    const us = Array.from({ length: full.getAttribute('uv').count }, (_, i) => full.getAttribute('uv').getX(i))
    expect(Math.max(...us) - Math.min(...us)).toBeCloseTo(0.1 / FINISH_TILE_M)
  })
})

describe('finish texture pool', () => {
  it('stops drawing textures at the pool size however many holds ask', () => {
    let drawn = 0
    const pool = createTexturePool(() => ({ id: ++drawn }))

    for (let i = 0; i < 500; i += 1) {
      pool.get('grit', `hold_${i}`)
      pool.get('wood', `hold_${i}`)
      pool.get('chalk', `hold_${i}`)
    }

    expect(drawn).toBe(3 * FINISH_POOL_SIZE)
    expect(pool.size()).toBe(3 * FINISH_POOL_SIZE)
  })

  it('gives the same hold the same texture every time', () => {
    const pool = createTexturePool((kind, seed) => ({ kind, seed }))

    expect(pool.get('wood', 'abc123')).toBe(pool.get('wood', 'abc123'))
  })
})

describe('chalkTileFor', () => {
  it('fits the whole cloud field on a 15cm jug instead of a corner of it', () => {
    const tile = chalkTileFor(0.15)

    expect(tile).toBeGreaterThanOrEqual(0.15)
    expect(0.15 / tile).toBeGreaterThan(0.7)
  })

  it('never repeats the field across a volume', () => {
    expect(chalkTileFor(0.6)).toBeGreaterThanOrEqual(0.6)
    expect(chalkTileFor(1.15)).toBeGreaterThanOrEqual(1.15)
  })

  it('stops at the largest tile, so chalk textures stay a fixed set', () => {
    const tiles = new Set([0.01, 0.05, 0.15, 0.4, 0.9, 1.15, 3].map(chalkTileFor))

    expect(chalkTileFor(3)).toBe(CHALK_TILES_M.at(-1))
    tiles.forEach((tile) => expect(CHALK_TILES_M).toContain(tile))
  })
})

describe('measureFootprint', () => {
  it('is the larger on-wall side, ignoring how far the hold stands off', () => {
    expect(measureFootprint(new THREE.BoxGeometry(0.15, 0.09, 0.4))).toBeCloseTo(0.15)
  })
})

describe('getSurfaceConfig', () => {
  it('leaves a plain clean hold untextured', () => {
    expect(getSurfaceConfig('plain', false)).toEqual({ base: null, layers: [] })
  })

  it('grits only the grip side of a dual-tex hold', () => {
    expect(getSurfaceConfig('dualtex', false).layers).toEqual([expect.objectContaining({ part: 'grip', texture: 'grit' })])
  })

  it('chalks over any finish', () => {
    const textures = getSurfaceConfig('wood', true)

    expect(textures.base).toBe('wood')
    expect(textures.layers.map((layer) => layer.texture)).toEqual(['chalk', 'chalk'])
  })
})
