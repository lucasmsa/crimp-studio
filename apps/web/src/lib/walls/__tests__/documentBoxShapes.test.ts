import { describe, expect, it } from 'vitest'
import { createRootFaceTree, resolveWallSurfaces } from '@crimp-studio/wall-geometry'
import type { FaceTree } from '@crimp-studio/wall-geometry'
import { WALL_DOCUMENT_VERSION, parseDocument } from '../document'
import chainedWall from '@/pages/editor/components/WallCanvas3D/utils/__tests__/fixtures/chainedWallAtHeightLimit.json'

const PANEL = '#F6F4F0'

interface SavedFaceHold { id: string; type: string; mount: { kind: 'face'; faceId: string }; u: number; v: number; size: number }

/** A document as the editor wrote it at `version` */
function saved(version: number, faces: FaceTree, holds: SavedFaceHold[] = []): string {
  return JSON.stringify({ version, id: 'wall', name: 'Wall', savedAt: '2026-10-28T00:00:00.000Z', wall: { width: 400, height: 500, faces, holds } })
}

function rootWithShape(shape: Record<string, unknown>): FaceTree {
  const faces = createRootFaceTree(400, 500, PANEL)
  faces.byId[faces.rootId] = { ...faces.byId[faces.rootId], shape: shape as never }
  return faces
}

function loaded(raw: string) {
  const result = parseDocument(raw)
  if (!result.ok) throw new Error(`refused: ${result.reason}`)
  return result
}

const jug = (faceId: string, u: number, v: number): SavedFaceHold =>
  ({ id: `hold-${u}-${v}`, type: 'jug', mount: { kind: 'face', faceId }, u, v, size: 10 })

describe('parseDocument, given a version 4 wall with shaped panels', () => {
  it('keeps a shape already on the kit, at the current version', () => {
    const { document, shapesChanged } = loaded(saved(4, rootWithShape({ depth: -40, taper: 1, tilt: 0 })))
    const faces = document.wall.faces

    expect(document.version).toBe(WALL_DOCUMENT_VERSION)
    expect(faces.byId[faces.rootId].shape).toEqual({ depth: -40, tilt: 0 })
    expect(shapesChanged).toBe(0)
  })

  it('rounds a cave onto the kit, its front taking the whole opening, and counts it as changed', () => {
    const { document, shapesChanged } = loaded(saved(4, rootWithShape({ depth: -200, taper: 0.46, tilt: 0 })))
    const faces = document.wall.faces

    expect(faces.byId[faces.rootId].shape).toEqual({ depth: -60, tilt: 0 })
    expect(resolveWallSurfaces(faces).byId[faces.rootId].outline).toEqual(faces.byId[faces.rootId].outline)
    expect(shapesChanged).toBe(1)
  })

  it('loads a shape that cannot be built flat, keeping its paint', () => {
    const faces = rootWithShape({ depth: 50, taper: 1, tilt: 45, sideColors: { 'face_root:side:1:0': '#123456' } })
    const raw = saved(4, faces).replaceAll('face_root', faces.rootId)

    const { document, shapesChanged } = loaded(raw)

    expect(document.wall.faces.byId[faces.rootId].shape).toEqual({ depth: 0, tilt: 0, sideColors: { [`${faces.rootId}:side:1`]: '#123456' } })
    expect(shapesChanged).toBe(1)
  })

  it('moves paint from the two triangles of a side to the side, the first triangle winning', () => {
    const faces = createRootFaceTree(400, 500, PANEL)
    const id = faces.rootId
    faces.byId[id] = { ...faces.byId[id], shape: { depth: -40, taper: 0.8, tilt: 0, sideColors: { [`${id}:side:2:1`]: '#222222', [`${id}:side:2:0`]: '#111111', [`${id}:side:3:1`]: '#333333' } } as never }

    const { document } = loaded(saved(4, faces))

    expect(document.wall.faces.byId[id].shape?.sideColors).toEqual({ [`${id}:side:2`]: '#111111', [`${id}:side:3`]: '#333333' })
  })

  it('moves a hold on an old side triangle onto the new side for that edge, where it sat', () => {
    const faces = rootWithShape({ depth: 50, taper: 1, tilt: 0 })
    const id = faces.rootId

    const { document } = loaded(saved(4, faces, [jug(`${id}:side:1:0`, 250, 25)]))

    const [hold] = document.wall.holds
    expect(hold.mount).toEqual({ kind: 'face', faceId: `${id}:side:1` })
    expect(hold.u).toBeCloseTo(250)
    expect(hold.v).toBeCloseTo(25)
  })

  it('puts a hold from a side that went away onto its panel, and keeps front holds where they were', () => {
    const faces = rootWithShape({ depth: 50, taper: 1, tilt: 45 })
    const id = faces.rootId

    const { document } = loaded(saved(4, faces, [jug(`${id}:side:0:0`, 200, 25), jug(id, 120, 300)]))

    expect(document.wall.holds.map((hold) => hold.mount)).toEqual([{ kind: 'face', faceId: id }, { kind: 'face', faceId: id }])
    expect(document.wall.holds[0].u).toBeCloseTo(200)
    expect(document.wall.holds[1]).toMatchObject({ u: 120, v: 300 })
    expect(Object.keys(resolveWallSurfaces(document.wall.faces).byId)).toEqual([id])
  })

  it('loads the reviewed wall with its recess flat: 60 cm in and tilted 25 degrees top in, an 8 m front passes the frame', () => {
    const raw = JSON.stringify({ version: 4, id: 'chained', name: 'Chained', savedAt: '2026-10-29T00:00:00.000Z', wall: { ...chainedWall, holds: [] } })

    const { document, shapesChanged } = loaded(raw)

    expect(document.wall.faces.byId.face_cq2ix4y.shape).toEqual({ depth: 0, tilt: 0 })
    expect(shapesChanged).toBe(1)
  })
})

describe('parseDocument, given a version 5 wall with leaning boxes (ADR-023)', () => {
  it('rounds depth, tilt and lean onto the kit, counting the change', () => {
    const { document, shapesChanged } = loaded(saved(5, rootWithShape({ depth: -47, lean: 27, tilt: 2 })))
    const faces = document.wall.faces

    expect(document.version).toBe(WALL_DOCUMENT_VERSION)
    expect(faces.byId[faces.rootId].shape).toEqual({ depth: -45, tilt: 0, lean: 30 })
    expect(shapesChanged).toBe(1)
  })

  it('stands a slight lean square, the front growing to the opening', () => {
    const { document, shapesChanged } = loaded(saved(5, rootWithShape({ depth: -40, lean: 5, tilt: 0 })))
    const faces = document.wall.faces

    expect(faces.byId[faces.rootId].shape).toEqual({ depth: -40, tilt: 0 })
    expect(resolveWallSurfaces(faces).byId[faces.rootId].outline).toEqual(faces.byId[faces.rootId].outline)
    expect(shapesChanged).toBe(1)
  })

  it('keeps a square box with kit sizes as it was', () => {
    const { document, shapesChanged } = loaded(saved(5, rootWithShape({ depth: -40, lean: 0, tilt: 0 })))

    expect(document.wall.faces.byId[document.wall.faces.rootId].shape).toEqual({ depth: -40, tilt: 0 })
    expect(shapesChanged).toBe(0)
  })

  it('moves a hold onto its panel when its 2 cm side rounds away, instead of refusing the wall', () => {
    const faces = rootWithShape({ depth: 2, lean: 0, tilt: 0 })
    const id = faces.rootId

    const { document, shapesChanged } = loaded(saved(5, faces, [jug(`${id}:side:1`, 250, 1)]))

    expect(document.wall.faces.byId[id].shape).toEqual({ depth: 0, tilt: 0 })
    expect(document.wall.holds[0].mount).toEqual({ kind: 'face', faceId: id })
    expect(shapesChanged).toBe(1)
  })

  it('keeps a hold on a side where it was on that side', () => {
    const faces = rootWithShape({ depth: 50, lean: 0, tilt: 0 })
    const id = faces.rootId

    const { document } = loaded(saved(5, faces, [jug(`${id}:side:1`, 250, 25)]))

    expect(document.wall.holds[0]).toMatchObject({ mount: { kind: 'face', faceId: `${id}:side:1` } })
    expect(document.wall.holds[0].u).toBeCloseTo(250)
    expect(document.wall.holds[0].v).toBeCloseTo(25)
  })
})

describe('parseDocument, given a version 6 wall', () => {
  it('reads it as it is, at the current version with no problems (ADR-026)', () => {
    const raw = saved(6, rootWithShape({ depth: -40, tilt: 0 }))
    const written = JSON.parse(raw)

    expect(loaded(raw)).toEqual({
      ok: true,
      document: { ...written, version: WALL_DOCUMENT_VERSION, wall: { ...written.wall, problems: [] } },
      shapesChanged: 0,
    })
  })

  it.each([{ depth: -43, tilt: 0 }, { depth: -40, tilt: 7 }, { depth: -40, lean: 20, tilt: 0 }])('refuses a shape off the kit %j', (shape) => {
    expect(parseDocument(saved(6, rootWithShape(shape)))).toEqual({ ok: false, reason: 'not-a-wall' })
  })
})
