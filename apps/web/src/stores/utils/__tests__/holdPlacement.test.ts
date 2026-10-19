import { beforeEach, describe, expect, it } from 'vitest'
import { createRootFaceTree } from '@crimp-studio/wall-geometry'
import { createDefaultWall, useWallStore } from '@/stores/wallStore'
import type { CollisionBox, Hold, Wall } from '@/stores/wallStore'
import { planHoldPlacement } from '../holdPlacement'
import { faceMount } from '@crimp-studio/wall-geometry'

const BOX: CollisionBox = { halfW: 6, halfH: 6, depth: 4 }

function wall(holds: Hold[] = []): Wall {
  return { id: 'w', name: 'Wall', width: 300, height: 400, faces: createRootFaceTree(300, 400, '#E8D5B7'), holds }
}

function hold(id: string, faceId: string, u: number, v: number): Hold {
  return { id, type: 'jug', mount: faceMount(faceId), u, v, size: 10, collisionBox: BOX }
}

describe('planHoldPlacement', () => {
  it('fits on bare plywood, where the click was', () => {
    const empty = wall()

    const plan = planHoldPlacement(empty, empty.faces.rootId, 150, 200, BOX)

    expect(plan).toEqual({ u: 150, v: 200, fits: true })
  })

  it('has no room on top of another hold', () => {
    const base = wall()
    const taken = { ...base, holds: [hold('a', base.faces.rootId, 150, 200)] }

    const plan = planHoldPlacement(taken, taken.faces.rootId, 152, 201, BOX)

    expect(plan?.fits).toBe(false)
  })

  it('lands inside the panel when the click is at its edge, as the hold will', () => {
    const empty = wall()

    const plan = planHoldPlacement(empty, empty.faces.rootId, 1, 200, BOX)

    expect(plan?.u).toBeGreaterThanOrEqual(BOX.halfW)
    expect(plan?.fits).toBe(true)
  })

  it('says nothing about a face the wall does not have', () => {
    expect(planHoldPlacement(wall(), 'nope', 10, 10, BOX)).toBeNull()
  })
})

describe('addHold agrees with planHoldPlacement', () => {
  beforeEach(() => {
    useWallStore.getState().replaceWall(createDefaultWall())
    useWallStore.setState({ selectedHoldType: 'jug', variantByType: { jug: 'ch1_xs' } })
  })

  it('refuses where the plan has no room and places where it has', () => {
    const store = useWallStore.getState
    const faceId = store().wall.faces.rootId
    store().addHold(faceId, 150, 200)
    const footprint = store().wall.holds[0].collisionBox!

    const blocked = planHoldPlacement(store().wall, faceId, 151, 200, footprint)
    store().addHold(faceId, 151, 200)
    expect(blocked?.fits).toBe(false)
    expect(store().wall.holds).toHaveLength(1)

    const open = planHoldPlacement(store().wall, faceId, 60, 60, footprint)
    store().addHold(faceId, 60, 60)
    expect(open?.fits).toBe(true)
    expect(store().wall.holds).toHaveLength(2)
  })
})
