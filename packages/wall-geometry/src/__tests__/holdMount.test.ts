import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import type { FaceTransforms } from '../faceTransform'
import {
  faceMount,
  facetFrameFromPolygon,
  holdSurfaceFrame,
  mountedFaceId,
  pointOnSurface,
  type FacetFrame,
  type MountedHold,
} from '../holdMount'

const flatWall: FaceTransforms = {
  root: { position: new THREE.Vector3(0, 0, 0), quaternion: new THREE.Quaternion() },
}

/* A facet standing straight out of the volume's model frame: origin 10cm up the
   wall and 20cm proud of it, its plane facing up the wall (+Y) */
const upFacet: FacetFrame = {
  origin: new THREE.Vector3(0, 0.1, 0.2),
  quaternion: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2),
}

function volume(u: number, v: number, rotation = 0): MountedHold {
  return { id: 'vol', mount: faceMount('root'), u, v, rotation }
}

const mounted: MountedHold = { id: 'crimp', mount: { kind: 'volume', volumeId: 'vol', facet: 0 }, u: 5, v: 0 }

function frameOn(volumeHold: MountedHold, facetOf: () => FacetFrame | undefined = () => upFacet) {
  const holds = new Map([[volumeHold.id, volumeHold], [mounted.id, mounted]])
  return holdSurfaceFrame(mounted, flatWall, holds, facetOf)
}

function expectClose(actual: THREE.Vector3, expected: [number, number, number]) {
  expect(actual.x).toBeCloseTo(expected[0], 6)
  expect(actual.y).toBeCloseTo(expected[1], 6)
  expect(actual.z).toBeCloseTo(expected[2], 6)
}

describe('holdSurfaceFrame', () => {
  it('puts a face-mounted hold at its (u, v) on the face, in the face orientation', () => {
    const hold: MountedHold = { id: 'jug', mount: faceMount('root'), u: 50, v: 120, rotation: 30 }

    const frame = holdSurfaceFrame(hold, flatWall, new Map([[hold.id, hold]]))

    expectClose(frame!.position, [0.5, 1.2, 0])
    expect(frame!.quaternion.equals(new THREE.Quaternion())).toBe(true)
  })

  it('carries a hold on a volume facet through the volume, then the facet', () => {
    const frame = frameOn(volume(100, 200))

    /* Volume bolt at (1, 2, 0); facet origin (0, 0.1, 0.2) from it; then 5cm
       along the facet's own x, which is the wall's x */
    expectClose(frame!.position, [1.05, 2.1, 0.2])
    expectClose(new THREE.Vector3(0, 0, 1).applyQuaternion(frame!.quaternion), [0, 1, 0])
  })

  it('follows its volume when the volume moves', () => {
    const before = frameOn(volume(100, 200))!.position
    const after = frameOn(volume(130, 150))!.position

    expectClose(after.clone().sub(before), [0.3, -0.5, 0])
  })

  it('turns with its volume about the volume bolt', () => {
    const frame = frameOn(volume(100, 200, 90))

    /* A quarter turn about the wall normal takes the facet's (0.05, 0.1) offset
       from the bolt to (-0.1, 0.05), and its normal from +Y to -X */
    expectClose(frame!.position, [0.9, 2.05, 0.2])
    expectClose(new THREE.Vector3(0, 0, 1).applyQuaternion(frame!.quaternion), [-1, 0, 0])
  })

  it('has no frame when its volume, the facet or the face is missing', () => {
    expect(holdSurfaceFrame(mounted, flatWall, new Map([[mounted.id, mounted]]), () => upFacet)).toBeUndefined()
    expect(frameOn(volume(100, 200), () => undefined)).toBeUndefined()

    const lost: MountedHold = { id: 'jug', mount: faceMount('gone'), u: 0, v: 0 }
    expect(holdSurfaceFrame(lost, flatWall, new Map([[lost.id, lost]]))).toBeUndefined()
  })

  it('mounts one level deep: a hold on a volume that is itself on a volume has no frame', () => {
    const outer = volume(100, 200)
    const inner: MountedHold = { id: 'inner', mount: { kind: 'volume', volumeId: 'vol', facet: 0 }, u: 0, v: 0 }
    const top: MountedHold = { id: 'top', mount: { kind: 'volume', volumeId: 'inner', facet: 0 }, u: 0, v: 0 }
    const holds = new Map([[outer.id, outer], [inner.id, inner], [top.id, top]])

    expect(holdSurfaceFrame(top, flatWall, holds, () => upFacet)).toBeUndefined()
  })
})

describe('pointOnSurface', () => {
  it('offsets along the frame, not the world', () => {
    const frame = frameOn(volume(100, 200))!

    expectClose(pointOnSurface(frame, 0, 0, 0.03), [1.05, 2.13, 0.2])
  })
})

describe('mountedFaceId', () => {
  it('names the face for a face mount and nothing for a volume mount', () => {
    expect(mountedFaceId({ mount: faceMount('root') })).toBe('root')
    expect(mountedFaceId(mounted)).toBeUndefined()
  })
})

describe('facetFrameFromPolygon', () => {
  it('centres the frame on the polygon, faces its normal and keeps u level', () => {
    const frame = facetFrameFromPolygon(
      [0, 0.6, 0.8],
      [[-0.1, -0.08, 0.06], [0.1, -0.08, 0.06], [0.1, 0.08, -0.06], [-0.1, 0.08, -0.06]],
      2,
    )

    expectClose(frame.origin, [0, 0, 0])
    expectClose(new THREE.Vector3(0, 0, 1).applyQuaternion(frame.quaternion), [0, 0.6, 0.8])
    expectClose(new THREE.Vector3(1, 0, 0).applyQuaternion(frame.quaternion), [1, 0, 0])
  })

  it('scales the origin with the volume', () => {
    const frame = facetFrameFromPolygon([0, 0, 1], [[0.1, 0.1, 0.2], [0.3, 0.1, 0.2], [0.2, 0.3, 0.2]], 1.5)

    expectClose(frame.origin, [0.3, 0.25, 0.3])
  })

  it("falls back to the model's up direction for u when the facet faces sideways", () => {
    const frame = facetFrameFromPolygon([1, 0, 0], [[0, -0.1, 0], [0, 0.1, 0], [0, 0, 0.1]], 1)

    expectClose(new THREE.Vector3(0, 0, 1).applyQuaternion(frame.quaternion), [1, 0, 0])
    expect(Math.abs(new THREE.Vector3(1, 0, 0).applyQuaternion(frame.quaternion).x)).toBeLessThan(1e-9)
  })
})
