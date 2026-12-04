import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { holdDragAnchors, projectHoldDrag, normalizeSelectionRectangle, selectionDragAnchors, selectVisibleHoldAtPoint, selectVisibleHoldCenters } from '../holdBoxSelection'
import { faceMount } from '@crimp-studio/wall-geometry'
import type { Hold } from '@/stores/wallStore'
import { seatedBoltWorld } from '../seatedHolds'
import { volumeFacets } from '../volumeFacets'
import { HOLD_PROXY_LAYERS } from '../holdProxy'
import { TNUT_PITCH_CM } from '../seamSnap'

const canvasSize = { width: 800, height: 600 }
const fullRectangle = { start: { x: 0, y: 0 }, end: { x: 800, y: 600 } }

function cameraFrom(z = 10) {
  const camera = new THREE.PerspectiveCamera(60, 4 / 3, 0.1, 100)
  camera.position.z = z
  camera.lookAt(0, 0, 0)
  return camera
}

function hold(x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), new THREE.MeshBasicMaterial())
  mesh.position.set(x, y, z)
  mesh.raycast = () => undefined
  return mesh
}

function select(
  holdMeshes: ReadonlyMap<string, THREE.Mesh>,
  panelMeshes: Iterable<THREE.Mesh> = [],
  rectangle = fullRectangle,
  camera: THREE.Camera = cameraFrom(),
) {
  return selectVisibleHoldCenters({ rectangle, camera, canvasSize, holdMeshes, panelMeshes })
}

describe('screen rectangle hold selection', () => {
  it('normalizes a reverse drag for the selection overlay', () => {
    expect(normalizeSelectionRectangle({ start: { x: 450, y: 350 }, end: { x: 100, y: 120 } }))
      .toEqual({ left: 100, top: 120, width: 350, height: 230 })
  })

  it('includes a center on the boundary even when the hold extends outside', () => {
    const meshes = new Map([['center', hold()], ['left', hold(-2)], ['right', hold(2)]])

    expect(select(meshes, [], { start: { x: 400, y: 300 }, end: { x: 400, y: 300 } }))
      .toEqual(['center'])
    expect(select(meshes, [], { start: { x: 500, y: 400 }, end: { x: 300, y: 200 } }))
      .toEqual(['center'])
  })

  it('excludes a hold whose edge enters the box but whose center stays outside', () => {
    expect(select(new Map([['outside', hold(0.3)]]), [], {
      start: { x: 380, y: 280 }, end: { x: 410, y: 320 },
    })).toEqual([])
  })

  it('rejects centers outside the viewport, behind the camera, or outside its clip planes', () => {
    const near = hold(0, 0, 9.95)
    near.scale.setScalar(0.01)
    const meshes = new Map([
      ['visible', hold()], ['offscreen', hold(20)], ['behind', hold(0, 0, 11)],
      ['near', near], ['far', hold(0, 0, -100)],
    ])

    expect(select(meshes, [], { start: { x: -10000, y: -10000 }, end: { x: 10000, y: 10000 } }))
      .toEqual(['visible'])
  })

  it('selects the front hold but excludes a hold hidden by the actual wall slab', () => {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(8, 8, 0.2), new THREE.MeshBasicMaterial())

    expect(select(new Map([['front', hold(-1, 0, 0.4)], ['back', hold(1, 0, -0.4)]]), [wall]))
      .toEqual(['front'])
    expect(select(new Map([['front', hold(-1, 0, 0.4)], ['back', hold(1, 0, -0.4)]]), [wall], fullRectangle, cameraFrom(-10)))
      .toEqual(['back'])
  })

  it('uses real hold geometry for occlusion even when event raycasting is disabled', () => {
    expect(select(new Map([['back', hold()], ['front', hold(0, 0, 1)]]))).toEqual(['front'])
  })

  it('does not let padded hit-area children occlude other holds', () => {
    const left = hold(-1)
    left.add(new THREE.Mesh(new THREE.SphereGeometry(2), new THREE.MeshBasicMaterial()))

    expect(select(new Map([['left', left], ['right', hold(1)]]))).toEqual(['left', 'right'])
  })

  it('selects a ring when its center ray misses its mesh, unless a nearer surface covers it', () => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.1, 12, 24), new THREE.MeshBasicMaterial())
    const wall = new THREE.Mesh(new THREE.BoxGeometry(8, 8, 0.1), new THREE.MeshBasicMaterial())
    wall.position.z = -0.2

    expect(select(new Map([['ring', ring]]), [wall])).toEqual(['ring'])
    wall.position.z = 0.2
    expect(select(new Map([['ring', ring]]), [wall])).toEqual([])
  })

  it('selects a hold whose bolt hole shows the hole floor behind the wall face', () => {
    const rim = new THREE.TorusGeometry(0.5, 0.15, 12, 24).translate(0, 0, 0.15)
    const holeFloor = new THREE.CircleGeometry(0.12, 12).translate(0, 0, -0.02)
    const bolted = new THREE.Mesh(mergeGeometries([rim, holeFloor])!, new THREE.MeshBasicMaterial())
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.MeshBasicMaterial())

    expect(select(new Map([['bolted', bolted]]), [wall])).toEqual(['bolted'])
    wall.position.z = 0.4
    expect(select(new Map([['bolted', bolted]]), [wall])).toEqual([])
  })

  it('uses geometry centers and current parent transforms, rotation, and scale', () => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.6, 0.2), new THREE.MeshBasicMaterial())
    mesh.geometry.translate(1, 0, 0)
    mesh.scale.set(2, 1, 0.5)
    const parent = new THREE.Group()
    parent.position.set(0, -2, 0)
    parent.rotation.z = Math.PI / 2
    parent.add(mesh)

    expect(select(new Map([['transformed', mesh]]), [], {
      start: { x: 395, y: 295 }, end: { x: 405, y: 305 },
    })).toEqual(['transformed'])
  })

  it('selects a hold rotated onto a side panel from an oblique camera', () => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.2), new THREE.MeshBasicMaterial())
    mesh.rotation.y = Math.PI / 2
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.1, 8, 8), new THREE.MeshBasicMaterial())
    wall.position.x = -0.2
    const camera = cameraFrom()
    camera.position.set(8, 2, 3)
    camera.lookAt(0, 0, 0)

    expect(select(new Map([['side', mesh]]), [wall], fullRectangle, camera)).toEqual(['side'])
  })

  it('ignores invisible meshes and invisible parents as selections or occluders', () => {
    const hidden = hold(0, 0, 1)
    const parent = new THREE.Group()
    parent.visible = false
    parent.add(hidden)
    const wall = new THREE.Mesh(new THREE.BoxGeometry(8, 8, 0.2), new THREE.MeshBasicMaterial())
    wall.position.z = 2
    wall.visible = false

    expect(select(new Map([['hidden', hidden], ['visible', hold()]]), [wall])).toEqual(['visible'])
  })

  it('does not select zero-scale entering holds or holds under a zero-scale parent', () => {
    const entering = hold(-1)
    entering.scale.setScalar(0)
    const child = hold()
    const parent = new THREE.Group()
    parent.position.x = 1
    parent.scale.setScalar(0)
    parent.add(child)
    const holdMeshes = new Map([['entering', entering], ['child', child]])

    expect(select(holdMeshes)).toEqual([])
    expect(selectVisibleHoldAtPoint({ point: { x: 400, y: 300 }, camera: cameraFrom(),
      canvasSize, holdMeshes, panelMeshes: [],
    })).toBeNull()

    entering.scale.setScalar(1)
    parent.scale.setScalar(1)
    expect(select(holdMeshes)).toEqual(['entering', 'child'])
  })

  it('supports orthographic cameras', () => {
    const camera = new THREE.OrthographicCamera(-4, 4, 3, -3, 0.1, 100)
    camera.position.z = 10
    camera.lookAt(0, 0, 0)

    expect(select(new Map([['center', hold()], ['outside', hold(2)]]), [], {
      start: { x: 390, y: 290 }, end: { x: 410, y: 310 },
    }, camera)).toEqual(['center'])
  })

  it('returns no selection for an unmeasured canvas or empty geometry', () => {
    expect(select(new Map([['empty', new THREE.Mesh(new THREE.BufferGeometry())]]))).toEqual([])
    expect(selectVisibleHoldCenters({ rectangle: fullRectangle, camera: cameraFrom(),
      canvasSize: { width: 0, height: 0 }, holdMeshes: new Map([['center', hold()]]), panelMeshes: [],
    })).toEqual([])
  })
})

describe('screen point hold selection', () => {
  it('selects the actual hold edge without requiring the center under the pointer', () => {
    expect(selectVisibleHoldAtPoint({ point: { x: 412, y: 300 }, camera: cameraFrom(), canvasSize,
      holdMeshes: new Map([['hold', hold()]]), panelMeshes: [],
    })).toBe('hold')
  })

  it('returns the nearest hold and refuses a hold behind a wall', () => {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(8, 8, 0.1), new THREE.MeshBasicMaterial())
    wall.position.z = 2
    const options = { point: { x: 400, y: 300 }, camera: cameraFrom(), canvasSize,
      holdMeshes: new Map([['back', hold()], ['front', hold(0, 0, 1)]]), panelMeshes: [],
    }

    expect(selectVisibleHoldAtPoint(options)).toBe('front')
    expect(selectVisibleHoldAtPoint({ ...options, panelMeshes: [wall] })).toBeNull()
  })

  it('picks a hold tapped dead on its bolt hole', () => {
    const face = new THREE.RingGeometry(0.05, 0.5, 24).translate(0, 0, 0.1)
    const holeFloor = new THREE.CircleGeometry(0.05, 12).translate(0, 0, -0.02)
    const bolted = new THREE.Mesh(mergeGeometries([face, holeFloor])!, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.MeshBasicMaterial())
    const options = { camera: cameraFrom(), canvasSize, holdMeshes: new Map([['bolted', bolted]]), panelMeshes: [wall] }

    expect(selectVisibleHoldAtPoint({ ...options, point: { x: 400, y: 300 } })).toBe('bolted')
  })

  it('does not select empty space, padded hit areas, or points outside the canvas', () => {
    const mesh = hold()
    mesh.add(new THREE.Mesh(new THREE.SphereGeometry(2), new THREE.MeshBasicMaterial()))
    const options = { camera: cameraFrom(), canvasSize, holdMeshes: new Map([['hold', mesh]]), panelMeshes: [] }

    expect(selectVisibleHoldAtPoint({ ...options, point: { x: 450, y: 300 } })).toBeNull()
    expect(selectVisibleHoldAtPoint({ ...options, point: { x: -1, y: 300 } })).toBeNull()
    expect(selectVisibleHoldAtPoint({ ...options, point: { x: 400, y: 300 }, canvasSize: { width: 0, height: 0 } })).toBeNull()
  })
})

describe('screen-space group movement', () => {
  it('transfers each anchor independently to an angled panel while keeping screen spacing', () => {
    const camera = cameraFrom()
    const left = new THREE.Mesh(new THREE.PlaneGeometry(2, 4), new THREE.MeshBasicMaterial())
    left.position.x = -1
    const right = new THREE.Mesh(new THREE.PlaneGeometry(3, 4), new THREE.MeshBasicMaterial())
    right.position.set(1.4, 0, 0.5)
    right.rotation.y = -0.3
    const panels = new Map([['left', left], ['right', right]])
    const originals = [{ id: 'a', faceId: 'left', u: -50, v: -50 }, { id: 'b', faceId: 'left', u: 60, v: 50 }]
    const anchors = holdDragAnchors(originals, panels, camera, canvasSize)
    /* A drag that is a whole-nut slide on the left panel (eight across, one up),
       so 'a', which stays there, is not rounded off the cursor (ADR-025) */
    left.updateMatrixWorld()
    const onLeft = (u: number, v: number) => {
      const projected = new THREE.Vector3(u * 0.01, v * 0.01, 0).applyMatrix4(left.matrixWorld).project(camera)
      return { x: (projected.x + 1) * canvasSize.width / 2, y: (1 - projected.y) * canvasSize.height / 2 }
    }
    const from = onLeft(originals[0].u, originals[0].v)
    const to = onLeft(originals[0].u + 8 * TNUT_PITCH_CM, originals[0].v + TNUT_PITCH_CM)
    const delta = { x: to.x - from.x, y: to.y - from.y }
    const candidates = projectHoldDrag(anchors, delta, panels, camera, canvasSize)
    expect(candidates.map((candidate) => candidate.faceId)).toEqual(['left', 'right'])
    expect(candidates.every((candidate) => candidate.onWall)).toBe(true)
    for (let i = 0; i < candidates.length; i++) {
      const candidate = candidates[i]
      const projected = new THREE.Vector3(candidate.u * 0.01, candidate.v * 0.01, 0)
        .applyMatrix4(panels.get(candidate.faceId)!.matrixWorld).project(camera)
      expect((projected.x + 1) * canvasSize.width / 2).toBeCloseTo(anchors[i].screen.x + delta.x)
      expect((1 - projected.y) * canvasSize.height / 2).toBeCloseTo(anchors[i].screen.y + delta.y)
    }
  })

  it('slides holds that stay on one angled panel rigidly, keeping their real spacing', () => {
    const camera = cameraFrom(4)
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(6, 4), new THREE.MeshBasicMaterial())
    panel.rotation.y = 0.7
    panel.updateMatrixWorld()
    const panels = new Map([['panel', panel]])
    const originals = [{ id: 'a', faceId: 'panel', u: -60, v: 0 }, { id: 'b', faceId: 'panel', u: 30, v: 20 }]
    const anchors = holdDragAnchors(originals, panels, camera, canvasSize)

    const candidates = projectHoldDrag(anchors, { x: 90, y: 30 }, panels, camera, canvasSize)

    expect(candidates.every((candidate) => candidate.faceId === 'panel' && candidate.onWall)).toBe(true)
    expect(candidates[1].u - candidates[0].u).toBeCloseTo(90)
    expect(candidates[1].v - candidates[0].v).toBeCloseTo(20)
    expect(candidates[0].u).not.toBeCloseTo(-60)
  })

  it('keeps an off-wall preview on its original plane without clamping it', () => {
    const camera = cameraFrom()
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial())
    const panels = new Map([['panel', panel]])
    const anchors = holdDragAnchors([{ id: 'a', faceId: 'panel', u: 0, v: 0 }], panels, camera, canvasSize)
    const [candidate] = projectHoldDrag(anchors, { x: 200, y: 0 }, panels, camera, canvasSize)
    expect(candidate.onWall).toBe(false)
    expect(candidate.u).toBeGreaterThan(100)
    expect(candidate.v).toBeCloseTo(0)
    expect(projectHoldDrag(anchors, { x: 0, y: 0 }, panels, camera, canvasSize)[0]).toMatchObject({ u: 0, v: 0, onWall: true })
  })

  it('uses the nearest front and refuses to mount on a slab edge', () => {
    const camera = cameraFrom()
    const back = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshBasicMaterial())
    const slab = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 0.2), new THREE.MeshBasicMaterial())
    slab.rotation.y = Math.PI / 2
    slab.position.z = 1
    const panels = new Map([['back', back], ['slab', slab]])
    const anchors = holdDragAnchors([{ id: 'a', faceId: 'back', u: 0, v: 0 }], panels, camera, canvasSize)
    expect(projectHoldDrag(anchors, { x: 0, y: 0 }, panels, camera, canvasSize)[0].onWall).toBe(false)
  })
})

describe('holds drawn by instanced batches', () => {
  it('selects a stand-in that only lives on the proxy layer, by box and by tap', () => {
    const proxy = hold()
    proxy.layers.mask = HOLD_PROXY_LAYERS.mask

    expect(select(new Map([['batched', proxy]]))).toEqual(['batched'])
    expect(selectVisibleHoldAtPoint({ point: { x: 400, y: 300 }, camera: cameraFrom(), canvasSize, holdMeshes: new Map([['batched', proxy]]), panelMeshes: [] }))
      .toBe('batched')
  })

  it('still skips a mesh on some other layer the camera does not draw', () => {
    const elsewhere = hold()
    elsewhere.layers.set(5)

    expect(select(new Map([['hidden', elsewhere]]))).toEqual([])
  })
})


describe('a group drag with holds on volumes (ADR-018)', () => {
  const box: Hold = { id: 'box', type: 'volume', variant: 'vol_box', mount: faceMount('panel'), u: 0, v: 0, size: 10 }
  const outward = (facet: ReturnType<typeof volumeFacets>[number]) => new THREE.Vector3(0, 0, 1).applyQuaternion(facet.frame.quaternion).z
  const TOP = volumeFacets(box).reduce((best, facet) => (outward(facet) > outward(best) ? facet : best)).index
  const seated: Hold = { id: 'seated', type: 'crimp', mount: { kind: 'volume', volumeId: 'box', facet: TOP }, u: 0, v: 0, size: 10 }
  const wall: Hold = { id: 'wall', type: 'crimp', mount: faceMount('panel'), u: 150, v: 0, size: 10 }
  const holds = [box, seated, wall]

  function scene() {
    const camera = cameraFrom(4)
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(6, 4), new THREE.MeshBasicMaterial())
    panel.updateMatrixWorld()
    return { camera, panels: new Map([['panel', panel]]) }
  }

  const screenOf = (point: THREE.Vector3, camera: THREE.Camera) => {
    const projected = point.clone().project(camera)
    return { x: (projected.x + 1) * canvasSize.width / 2, y: (1 - projected.y) * canvasSize.height / 2 }
  }

  it('anchors a hold on a facet at its bolt, and none for a hold whose volume is selected too', () => {
    const { camera, panels } = scene()
    const bolt = seatedBoltWorld(box, TOP, 0, 0, panels.get('panel')!.matrixWorld)!

    const loose = selectionDragAnchors(holds, ['wall', 'seated'], panels, camera, canvasSize)!
    const riding = selectionDragAnchors(holds, ['box', 'seated'], panels, camera, canvasSize)!

    expect(loose.map((anchor) => [anchor.id, Boolean(anchor.seated)])).toEqual([['wall', false], ['seated', true]])
    expect(loose[1].screen.x).toBeCloseTo(screenOf(bolt, camera).x)
    expect(loose[1].screen.y).toBeCloseTo(screenOf(bolt, camera).y)
    expect(riding.map((anchor) => anchor.id)).toEqual(['box'])
  })

  it('anchors nothing while the panel under a member has not mounted', () => {
    const { camera } = scene()

    expect(selectionDragAnchors(holds, ['wall', 'seated'], new Map(), camera, canvasSize)).toBeNull()
  })

  it('seats a wall member on the facet in front of the plywood under it', () => {
    const { camera, panels } = scene()
    const anchors = selectionDragAnchors(holds, ['wall'], panels, camera, canvasSize)!
    const target = screenOf(seatedBoltWorld(box, TOP, 0, 0, panels.get('panel')!.matrixWorld)!, camera)
    const delta = { x: target.x - anchors[0].screen.x, y: target.y - anchors[0].screen.y }

    const [position] = projectHoldDrag(anchors, delta, panels, camera, canvasSize, [box])

    expect(position).toMatchObject({ id: 'wall', faceId: 'panel', onWall: true, seat: { volumeId: 'box', facet: TOP } })
    expect(position.u).toBeCloseTo(0, 3)
    expect(position.v).toBeCloseTo(0, 3)
  })

  it('takes a facet member off its volume onto the plywood beside it, and back where it was', () => {
    const { camera, panels } = scene()
    const anchors = selectionDragAnchors(holds, ['seated'], panels, camera, canvasSize)!
    const beside = screenOf(new THREE.Vector3(1.5, 0, 0), camera)

    const [off] = projectHoldDrag(anchors, { x: beside.x - anchors[0].screen.x, y: beside.y - anchors[0].screen.y }, panels, camera, canvasSize, [box])
    const [still] = projectHoldDrag(anchors, { x: 0, y: 0 }, panels, camera, canvasSize, [box])

    expect(off).toMatchObject({ faceId: 'panel', onWall: true })
    expect(off.seat).toBeUndefined()
    expect(off.u).toBeCloseTo(150, 0)
    expect(still).toMatchObject({ seat: { volumeId: 'box', facet: TOP } })
    expect(still.u).toBeCloseTo(0, 3)
    expect(still.v).toBeCloseTo(0, 3)
  })

  it('never seats a member on a volume the same drag moves', () => {
    const { camera, panels } = scene()
    const anchors = selectionDragAnchors(holds, ['wall', 'box'], panels, camera, canvasSize)!
    const target = screenOf(seatedBoltWorld(box, TOP, 0, 0, panels.get('panel')!.matrixWorld)!, camera)
    const delta = { x: target.x - anchors[0].screen.x, y: target.y - anchors[0].screen.y }

    const positions = projectHoldDrag(anchors, delta, panels, camera, canvasSize, [])

    expect(positions.every((position) => position.seat === undefined)).toBe(true)
  })
})
