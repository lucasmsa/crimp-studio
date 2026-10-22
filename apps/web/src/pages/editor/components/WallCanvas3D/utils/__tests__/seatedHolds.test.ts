import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { CM_TO_M, HOLD_EMBED_DEPTH, faceMount } from '@crimp-studio/wall-geometry'
import type { Hold } from '@/stores/wallStore'
import { riderAt, riderUnderPress, seatedBoltWorld, seatedHoldGroups, volumeModelMatrix, volumeModelOrigin } from '../seatedHolds'
import { facetUnderRay } from '../facetHit'
import { volumeFacet, volumeFacets } from '../volumeFacets'

const volume = (id: string, u: number, v: number, rotation?: number): Hold =>
  ({ id, type: 'volume', variant: 'vol_box', mount: faceMount('root'), u, v, size: 10, ...(rotation ? { rotation } : {}) })
const onFacet = (id: string, volumeId: string, facet: number): Hold =>
  ({ id, type: 'crimp', mount: { kind: 'volume', volumeId, facet }, u: 2, v: 3, size: 10 })

describe('seatedHoldGroups', () => {
  it('groups holds by volume and facet, under each volume where it stands and how it is turned', () => {
    const groups = seatedHoldGroups(
      [volume('a', 100, 200, 90), volume('b', 50, 50)],
      [onFacet('one', 'a', 0), onFacet('two', 'a', 0), onFacet('three', 'a', 1)],
    )

    expect(groups).toHaveLength(1)
    expect(groups[0].volumeId).toBe('a')
    expect(groups[0].position).toEqual([1, 2, -HOLD_EMBED_DEPTH])
    expect(groups[0].rotationZ).toBeCloseTo(Math.PI / 2, 9)
    expect(groups[0].facets.map((facet) => [facet.index, facet.holds.map((hold) => hold.id)])).toEqual([
      [0, ['one', 'two']],
      [1, ['three']],
    ])
    expect(groups[0].facets[0].frame).toBe(volumeFacet(volume('a', 0, 0), 0)!.frame)
  })

  it('leaves out a hold whose facet the volume does not have', () => {
    expect(seatedHoldGroups([volume('a', 0, 0)], [onFacet('lost', 'a', 99)])).toEqual([])
  })

  it('leaves out holds on panels and holds on volumes that are not here', () => {
    const onPanel: Hold = { id: 'jug', type: 'jug', mount: faceMount('root'), u: 0, v: 0, size: 10 }

    expect(seatedHoldGroups([volume('a', 0, 0)], [onPanel, onFacet('elsewhere', 'b', 0)])).toEqual([])
  })
})

describe('riderAt', () => {
  const sized = (hold: Hold, u: number, v: number): Hold => ({ ...hold, u, v, collisionBox: { halfW: 9, halfH: 6, depth: 4, reach: 9 } })

  it('picks the hold on that facet whose ring covers the press, the nearest when two do', () => {
    const holds = [volume('a', 0, 0), sized(onFacet('near', 'a', 2), 0, 0), sized(onFacet('far', 'a', 2), 12, 0), sized(onFacet('other', 'a', 3), 5, 0)]

    expect(riderAt(holds, 'a', 2, 5, 0)?.id).toBe('near')
    expect(riderAt(holds, 'a', 2, 8.9, 0)?.id).toBe('far')
  })

  it('finds none past the ring, on another facet, or on another volume', () => {
    const holds = [volume('a', 0, 0), sized(onFacet('one', 'a', 2), 0, 0)]

    expect(riderAt(holds, 'a', 2, 9.1, 0)).toBeUndefined()
    expect(riderAt(holds, 'a', 3, 0, 0)).toBeUndefined()
    expect(riderAt(holds, 'b', 2, 0, 0)).toBeUndefined()
  })
})

describe('riderUnderPress', () => {
  /* The box's top faces straight out of the wall, so a straight-on press lands where it looks */
  const boxVolume = volume('box', 0, 0)
  const topFacet = volumeFacets(boxVolume).find((facet) => new THREE.Vector3(0, 0, 1).applyQuaternion(facet.frame.quaternion).z > 0.99)!
  const rider: Hold = { ...onFacet('crimp', 'box', topFacet.index), u: 0, v: 0, collisionBox: { halfW: 9, halfH: 6, depth: 4 } }
  const holds = [boxVolume, rider]

  /** The volume's hit area, under the group that stands it on the panel, as HoldMesh draws it */
  function volumeHitArea() {
    const placement = new THREE.Group()
    placement.position.set(...volumeModelOrigin(boxVolume))
    const hitArea = new THREE.Mesh()
    hitArea.userData = { holdId: 'box' }
    placement.add(hitArea)
    placement.updateMatrixWorld(true)
    return hitArea
  }
  /** A straight-on press at (u, v) cm on the top facet */
  function pressAt(u: number, v: number) {
    const point = new THREE.Vector3(u * CM_TO_M, v * CM_TO_M, 0)
      .applyQuaternion(topFacet.frame.quaternion)
      .add(topFacet.frame.origin)
      .add(new THREE.Vector3(...volumeModelOrigin(boxVolume)))
    return new THREE.Ray(point.clone().setZ(5), new THREE.Vector3(0, 0, -1))
  }
  const riderHitArea = () => {
    const mesh = new THREE.Mesh()
    mesh.userData = { holdId: 'crimp', ridesOn: 'box' }
    return mesh
  }

  it('takes a press that passes through a bolted hold\'s own hit area as a press on that hold, past its ring', () => {
    const hitArea = volumeHitArea()

    const pressed = riderUnderPress(holds, 'box', {
      ray: pressAt(11, 0),
      object: hitArea,
      intersections: [{ object: hitArea }, { object: riderHitArea() }],
    })

    expect(pressed).toBe('crimp')
  })

  it('leaves a press that misses every bolted hold to the volume', () => {
    const hitArea = volumeHitArea()

    expect(riderUnderPress(holds, 'box', { ray: pressAt(20, 0), object: hitArea, intersections: [{ object: hitArea }] })).toBeUndefined()
  })

  it('ignores a hit area of a hold on another volume', () => {
    const hitArea = volumeHitArea()
    const elsewhere = new THREE.Mesh()
    elsewhere.userData = { holdId: 'other', ridesOn: 'another' }

    expect(riderUnderPress(holds, 'box', { ray: pressAt(20, 0), object: hitArea, intersections: [{ object: hitArea }, { object: elsewhere }] })).toBeUndefined()
  })
})

describe('seatedBoltWorld', () => {
  it('puts a hold on a turned volume where a ray at it finds the same facet and spot', () => {
    const turned = volume('box', 40, 60, 30)
    const panelWorld = new THREE.Matrix4().makeRotationX(0.3).setPosition(1, 2, 0.5)
    const facet = volumeFacets(turned)[0]
    const bolt = seatedBoltWorld(turned, facet.index, 1.5, -1, panelWorld)!
    const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(
      new THREE.Quaternion().setFromRotationMatrix(volumeModelMatrix(turned, panelWorld)).multiply(facet.frame.quaternion))
    const ray = new THREE.Ray(bolt.clone().addScaledVector(normal, 2), normal.clone().negate())

    const hit = facetUnderRay(ray, volumeModelMatrix(turned, panelWorld), volumeFacets(turned))

    expect(hit?.index).toBe(facet.index)
    expect(hit?.u).toBeCloseTo(1.5, 6)
    expect(hit?.v).toBeCloseTo(-1, 6)
  })

  it('finds no bolt on a facet the volume does not have', () => {
    expect(seatedBoltWorld(volume('box', 0, 0), 99, 0, 0, new THREE.Matrix4())).toBeUndefined()
  })
})
