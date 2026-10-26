import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createRootFaceTree } from '../faceTree'
import { computeFaceTransforms } from '../faceTransform'
import type { FacetFrame } from '../holdMount'
import type { HoldPlacement, VolumeSeat } from '../wallSolids'
import { holdSolid } from '../wallSolids'
import { findHoldObstruction, findHoldObstructions, holdPlacementIsClear } from '../wallLegality'
import { discFitsOutline, footprintFitsOutline, seatedFootprintRadius } from '../resolvedSurfaces'
import { PANEL, RECT, attach } from './builders'

/** A 60cm square volume, 20cm deep, colliding as its own box-shaped hull */
const boxVolume = (faceId: string, u = 200, v = 250, rotation = 0): HoldPlacement => ({
  id: 'volume',
  faceId,
  u,
  v,
  collisionBox: {
    halfW: 30,
    halfH: 30,
    depth: 20,
    hull: {
      vertices: [
        [-30, -30, 0], [30, -30, 0], [30, 30, 0], [-30, 30, 0],
        [-30, -30, 20], [30, -30, 20], [30, 30, 20], [-30, 30, 20],
      ],
      faces: [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]],
    },
  },
  ...(rotation ? { rotation } : {}),
})

/** The volume's top, facing out of the wall, 25cm each way from its middle */
const TOP: FacetFrame = { origin: new THREE.Vector3(0, 0, 0.2), quaternion: new THREE.Quaternion() }
const TOP_POLYGON: [number, number][] = [[-25, -25], [25, -25], [25, 25], [-25, 25]]

/* The volume's +X side: facing along the wall's x. Its own x runs up the wall's
   y and its y away from the wall, as facetFrameFromPolygon lays a side facet */
const SIDE: FacetFrame = {
  origin: new THREE.Vector3(0.3, 0, 0.1),
  quaternion: new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0)),
  ),
}
const SIDE_POLYGON: [number, number][] = [[-25, -8], [25, -8], [25, 8], [-25, 8]]

function seat(volume: HoldPlacement, facet: FacetFrame, polygon: [number, number][]): VolumeSeat {
  return { volume: { id: volume.id, u: volume.u, v: volume.v, rotation: (volume as { rotation?: number }).rotation }, facet, polygon }
}

/** A 10cm hold on a facet of the volume, (u, v) cm from the facet's middle */
function seated(volume: HoldPlacement, u: number, v: number, facet = TOP, polygon = TOP_POLYGON, id = `seated_${u}_${v}`): HoldPlacement {
  return { id, faceId: volume.faceId, u, v, collisionBox: { halfW: 5, halfH: 5, depth: 6, reach: 5 }, seat: seat(volume, facet, polygon) }
}

const centre = (vertices: THREE.Vector3[]) =>
  vertices.reduce((sum, point) => sum.add(point), new THREE.Vector3()).divideScalar(vertices.length)

describe('a hold seated on a volume facet (ADR-018)', () => {
  it('stands on the facet, out along its normal', () => {
    const wall = createRootFaceTree(400, 500, PANEL)
    const volume = boxVolume(wall.rootId)
    const transform = computeFaceTransforms(wall)[wall.rootId]

    const solid = holdSolid(seated(volume, 10, 0), transform).solid

    /* Volume bolt at (2, 2.5); the top 20cm proud; the hold 10cm along it and
       standing 6cm deep, centred a hair over half of that off the facet */
    const middle = centre(solid.vertices)
    expect(middle.x).toBeCloseTo(2.1, 6)
    expect(middle.y).toBeCloseTo(2.5, 6)
    expect(middle.z).toBeCloseTo(0.2 + 0.001 + 0.03, 6)
  })

  it('turns with its volume', () => {
    const wall = createRootFaceTree(400, 500, PANEL)
    const transform = computeFaceTransforms(wall)[wall.rootId]

    const middle = centre(holdSolid(seated(boxVolume(wall.rootId, 200, 250, 90), 10, 0), transform).solid.vertices)

    expect(middle.x).toBeCloseTo(2, 6)
    expect(middle.y).toBeCloseTo(2.6, 6)
  })

  it('rides the panel the volume is bolted to', () => {
    const base = createRootFaceTree(400, 200, PANEL)
    const roof = attach(base, base.rootId, RECT.top, 500, 90)
    const volume = boxVolume(roof.id)
    const transform = computeFaceTransforms(roof.tree)[roof.id]

    const middle = centre(holdSolid(seated(volume, 0, 0), transform).solid.vertices)
    const bolt = new THREE.Vector3(2, 2.5, 0).applyQuaternion(transform.quaternion).add(transform.position)
    const out = new THREE.Vector3(0, 0, 0.231).applyQuaternion(transform.quaternion)

    expect(middle.distanceTo(bolt.add(out))).toBeLessThan(1e-6)
  })

  it('does not collide with the volume it is bolted to', () => {
    const wall = createRootFaceTree(400, 500, PANEL)
    const volume = boxVolume(wall.rootId)
    /* Sunk 3cm into the volume, so only the exemption lets it through */
    const sunk: FacetFrame = { origin: new THREE.Vector3(0, 0, 0.17), quaternion: new THREE.Quaternion() }
    const onIt = seated(volume, 0, 0, sunk)
    const someOtherVolume = { ...volume, id: 'other' }

    expect(holdPlacementIsClear(wall, [volume], onIt)).toBe(true)
    /* Negative control: the same spot on another volume's facet, measured
       against this one, is a collision */
    expect(holdPlacementIsClear(wall, [volume], { ...onIt, seat: seat(someOtherVolume, sunk, TOP_POLYGON) })).toBe(false)
  })

  it('collides with the panel under its volume like anything else', () => {
    const wall = createRootFaceTree(400, 500, PANEL)
    const volume = boxVolume(wall.rootId)
    /* A facet frame sunk behind the wall's surface puts the hold in the plywood */
    const behind: FacetFrame = { origin: new THREE.Vector3(0, 0, -0.05), quaternion: new THREE.Quaternion() }

    expect(holdPlacementIsClear(wall, [volume], seated(volume, 0, 0, behind))).toBe(false)
  })

  it('keeps its whole footprint on the facet', () => {
    const wall = createRootFaceTree(400, 500, PANEL)
    const volume = boxVolume(wall.rootId)

    expect(holdPlacementIsClear(wall, [volume], seated(volume, 20, 0))).toBe(true)
    expect(holdPlacementIsClear(wall, [volume], seated(volume, 21, 0))).toBe(false)
  })

  it('can be asked only what it runs into, leaving its seat on the facet aside', () => {
    const wall = createRootFaceTree(400, 500, PANEL)
    const volume = boxVolume(wall.rootId)
    const overhanging = seated(volume, 21, 0, TOP, TOP_POLYGON, 'over')
    const neighbour = seated(volume, 12, 0, TOP, TOP_POLYGON, 'near')

    expect(findHoldObstructions(wall, [volume, overhanging], ['over']).get('over')).toEqual({ clear: false, holdIds: [] })
    expect(findHoldObstructions(wall, [volume, overhanging], ['over'], { collisionsOnly: true }).get('over')).toEqual({ clear: true, holdIds: [] })
    expect(findHoldObstructions(wall, [volume, overhanging, neighbour], ['over'], { collisionsOnly: true }).get('over'))
      .toEqual({ clear: false, holdIds: ['near'] })
  })

  it('keeps the build gap from another hold on the same facet, and names it', () => {
    const wall = createRootFaceTree(400, 500, PANEL)
    const volume = boxVolume(wall.rootId)
    const first = seated(volume, -8, 0, TOP, TOP_POLYGON, 'first')

    /* 0.5cm of air between the two, then 2.5cm */
    expect(findHoldObstruction(wall, [volume, first], seated(volume, 2.5, 0))).toEqual({ clear: false, holdIds: ['first'] })
    expect(findHoldObstruction(wall, [volume, first], seated(volume, 4.5, 0))).toEqual({ clear: true, holdIds: [] })
  })

  it('stands in the way of a hold on the wall beside the volume', () => {
    const wall = createRootFaceTree(400, 500, PANEL)
    const volume = boxVolume(wall.rootId)
    const onTheSide = seated(volume, 0, 0, SIDE, SIDE_POLYGON, 'side')
    const beside = (v: number): HoldPlacement => ({ id: 'beside', faceId: wall.rootId, u: 237, v, collisionBox: { halfW: 5, halfH: 5, depth: 10 } })

    expect(holdPlacementIsClear(wall, [volume, onTheSide], beside(250))).toBe(false)
    /* Negative control: the same spot without the seated hold is open */
    expect(holdPlacementIsClear(wall, [volume], beside(250))).toBe(true)
    expect(holdPlacementIsClear(wall, [volume, onTheSide], beside(300))).toBe(true)
  })
})

describe('footprintFitsOutline', () => {
  const square: [number, number][] = [[0, 0], [10, 0], [10, 10], [0, 10]]

  it('takes a footprint wholly inside a counter-clockwise outline', () => {
    expect(footprintFitsOutline(square, 5, 5, { halfW: 5, halfH: 5 })).toBe(true)
  })

  it('refuses one that crosses an edge', () => {
    expect(footprintFitsOutline(square, 5.5, 5, { halfW: 5, halfH: 5 })).toBe(false)
  })
})

describe('the disc a seated hold takes up', () => {
  const triangle: [number, number][] = [[0, 0], [30, 0], [0, 30]]

  it('is how far the outline reaches from the bolt, the radius its ring draws', () => {
    expect(seatedFootprintRadius({ halfW: 9.5, halfH: 7.5, reach: 9.9 })).toBe(9.9)
  })

  it('reaches the box\'s corners when the outline was never measured, so the outline is inside it', () => {
    expect(seatedFootprintRadius({ halfW: 3, halfH: 4 })).toBe(5)
  })

  it('fits a triangle near its corner where the square around it would not', () => {
    expect(discFitsOutline(triangle, 8, 8, 8)).toBe(true)
    expect(footprintFitsOutline(triangle, 8, 8, { halfW: 8, halfH: 8 })).toBe(false)
  })

  it('refuses a disc that crosses an edge', () => {
    expect(discFitsOutline(triangle, 8, 8, 8.1)).toBe(false)
    expect(discFitsOutline(triangle, 3.9, 10, 4)).toBe(false)
  })

  it('collides as a disc on its facet, so the corners of its box are free', () => {
    const wall = createRootFaceTree(400, 500, PANEL)
    const volume = boxVolume(wall.rootId)
    const hold = { ...seated(volume, 0, 0, TOP, TOP_POLYGON, 'hold'), collisionBox: { halfW: 10, halfH: 10, depth: 6, reach: 10 } }
    const inTheBoxCorner = { ...seated(volume, 10.5, 10.5, TOP, TOP_POLYGON, 'corner'), collisionBox: { halfW: 1.5, halfH: 1.5, depth: 6, reach: 1.5 } }

    expect(holdPlacementIsClear(wall, [volume, hold], inTheBoxCorner)).toBe(true)
    expect(holdPlacementIsClear(wall, [volume, hold], { ...inTheBoxCorner, u: 7, v: 7 })).toBe(false)
  })
})
