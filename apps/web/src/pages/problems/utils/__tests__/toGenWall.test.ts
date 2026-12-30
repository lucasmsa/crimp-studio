import { describe, expect, it } from 'vitest'
import { createRootFaceTree, faceMount } from '@crimp-studio/wall-geometry'
import type { Hold, Wall } from '@/stores/wallStore'
import { TNUT_PITCH_CM } from '@/pages/editor/components/WallCanvas3D/utils/seamSnap'
import { HOLD_FOOTPRINT_CM } from '@crimp-studio/route-gen'
import { holdGeometryConfigs } from '@/pages/editor/components/WallCanvas3D/config/holdGeometryConfig'
import { toGenWall } from '../toGenWall'

const nut = (k: number) => (k + 0.5) * TNUT_PITCH_CM

function wallAt(angle: number, holds: Omit<Hold, 'mount'>[]): Pick<Wall, 'faces' | 'holds'> {
  const faces = createRootFaceTree(400, 500, '#E8D5B7')
  faces.byId[faces.rootId] = { ...faces.byId[faces.rootId], angle }
  return { faces, holds: holds.map((hold) => ({ ...hold, mount: faceMount(faces.rootId) })) }
}

describe('toGenWall', () => {
  it('puts a hold on a vertical wall at its own u and v, in cm off the floor', () => {
    const wall = wallAt(0, [{ id: 'h1', type: 'crimp', u: nut(3), v: nut(10), size: 7 }])

    const [hold] = toGenWall(wall).holds

    expect(hold.id).toBe('h1')
    expect(hold.type).toBe('crimp')
    expect(hold.sizeCm).toBe(7)
    expect(hold.position[0]).toBeCloseTo(nut(3))
    expect(hold.position[1]).toBeCloseTo(nut(10))
    expect(hold.position[2]).toBeCloseTo(0)
    expect(hold.panelAngleDeg).toBeCloseTo(0)
  })

  it('leans a hold out over the floor on an overhang and reports the angle as positive', () => {
    const wall = wallAt(30, [{ id: 'h1', type: 'jug', u: 100, v: 200, size: 10 }])

    const [hold] = toGenWall(wall).holds

    expect(hold.position[1]).toBeCloseTo(200 * Math.cos(Math.PI / 6))
    expect(hold.position[2]).toBeCloseTo(100)
    expect(hold.panelAngleDeg).toBeCloseTo(30)
  })

  it('reports a slab as a negative angle', () => {
    const wall = wallAt(-15, [{ id: 'h1', type: 'sloper', u: 100, v: 100, size: 10 }])

    expect(toGenWall(wall).holds[0].panelAngleDeg).toBeCloseTo(-15)
  })

  it('leaves out a hold whose panel is gone', () => {
    const wall = wallAt(0, [{ id: 'h1', type: 'jug', u: 100, v: 100, size: 10 }])
    wall.holds.push({ id: 'lost', type: 'jug', u: 50, v: 50, size: 10, mount: faceMount('no-such-face') })

    expect(toGenWall(wall).holds.map((hold) => hold.id)).toEqual(['h1'])
  })

  it('sends every panel with its corners in cm and its angle, so a foot knows where the wall ends', () => {
    const { panels } = toGenWall(wallAt(30, []))

    expect(panels).toHaveLength(1)
    expect(panels![0].panelAngleDeg).toBeCloseTo(30)
    const corners = panels![0].outline
    expect(Math.max(...corners.map(([x]) => x))).toBeCloseTo(400)
    expect(Math.max(...corners.map(([, y]) => y))).toBeCloseTo(500 * Math.cos(Math.PI / 6))
    expect(Math.max(...corners.map(([, , z]) => z))).toBeCloseTo(250)
  })

  it('knows each hold type at the size the editor draws it', () => {
    expect(HOLD_FOOTPRINT_CM).toEqual(Object.fromEntries(Object.entries(holdGeometryConfigs).map(([type, { footprintCm }]) => [type, footprintCm])))
  })
})
