import { describe, expect, it } from 'vitest'
import { boxFront, createRootFaceTree, frontSize, resolveWallSurfaces, sheetUp } from '@crimp-studio/wall-geometry'
import type { FaceTree } from '@crimp-studio/wall-geometry'
import { parseDocument } from '../document'
import chainedWall from '@/pages/editor/components/WallCanvas3D/utils/__tests__/fixtures/chainedWallAtHeightLimit.json'

const PANEL = '#F6F4F0'

interface LegacyHold { id: string; type: string; mount: { kind: 'face'; faceId: string }; u: number; v: number; size: number }

/** A version 4 document as the editor wrote it before ADR-021 */
function version4(faces: FaceTree, holds: LegacyHold[] = []): string {
  return JSON.stringify({ version: 4, id: 'wall', name: 'Wall', savedAt: '2026-10-28T00:00:00.000Z', wall: { width: 400, height: 500, faces, holds } })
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

/** Across the hinge: a tilted front is a trapezoid, and the old width carries over where it hinges */
function frontWidth(faces: FaceTree, faceId: string): number {
  const face = faces.byId[faceId]
  const up = sheetUp(faces, faceId)
  return frontSize(boxFront(face.outline, up, { ...face.shape!, tilt: 0 })!, up).width
}

const jug = (faceId: string, u: number, v: number): LegacyHold =>
  ({ id: `hold-${u}-${v}`, type: 'jug', mount: { kind: 'face', faceId }, u, v, size: 10 })

describe('parseDocument, given a version 4 wall with shaped panels (ADR-021)', () => {
  it('keeps a shape that fits the box rules: same depth, same front width, same tilt', () => {
    const { document, shapesChanged } = loaded(version4(rootWithShape({ depth: -40, taper: 0.8, tilt: 3 })))
    const faces = document.wall.faces

    expect(document.version).toBe(5)
    expect(faces.byId[faces.rootId].shape).toMatchObject({ depth: -40, tilt: 3 })
    expect(frontWidth(faces, faces.rootId)).toBeCloseTo(320, 0)
    expect(shapesChanged).toBe(0)
  })

  it('clamps a cave to the depth of a frame, leaning as far as a side may, and counts it as changed', () => {
    const { document, shapesChanged } = loaded(version4(rootWithShape({ depth: -200, taper: 0.46, tilt: 0 })))
    const faces = document.wall.faces

    expect(faces.byId[faces.rootId].shape?.depth).toBe(-60)
    // 46% of 400 cm is 184 cm; at 60 cm deep the steepest lean (60 deg) stops at 400 - 2 * 60 * tan 60
    expect(frontWidth(faces, faces.rootId)).toBeCloseTo(400 - 120 * Math.tan(Math.PI / 3), 0)
    expect(shapesChanged).toBe(1)
  })

  it('loads a shape that cannot be built flat, keeping its paint', () => {
    const faces = rootWithShape({ depth: 50, taper: 1, tilt: 45, sideColors: { 'face_root:side:1:0': '#123456' } })
    const raw = version4(faces).replaceAll('face_root', faces.rootId)

    const { document, shapesChanged } = loaded(raw)

    expect(document.wall.faces.byId[faces.rootId].shape).toEqual({ depth: 0, lean: 0, tilt: 0, sideColors: { [`${faces.rootId}:side:1`]: '#123456' } })
    expect(shapesChanged).toBe(1)
  })

  it('moves paint from the two triangles of a side to the side, the first triangle winning', () => {
    const faces = createRootFaceTree(400, 500, PANEL)
    const id = faces.rootId
    faces.byId[id] = { ...faces.byId[id], shape: { depth: -40, taper: 0.8, tilt: 0, sideColors: { [`${id}:side:2:1`]: '#222222', [`${id}:side:2:0`]: '#111111', [`${id}:side:3:1`]: '#333333' } } as never }

    const { document } = loaded(version4(faces))

    expect(document.wall.faces.byId[id].shape?.sideColors).toEqual({ [`${id}:side:2`]: '#111111', [`${id}:side:3`]: '#333333' })
  })

  it('moves a hold on an old side triangle onto the new side for that edge, where it sat', () => {
    const faces = rootWithShape({ depth: 50, taper: 1, tilt: 0 })
    const id = faces.rootId

    const { document } = loaded(version4(faces, [jug(`${id}:side:1:0`, 250, 25)]))

    const [hold] = document.wall.holds
    expect(hold.mount).toEqual({ kind: 'face', faceId: `${id}:side:1` })
    expect(hold.u).toBeCloseTo(250)
    expect(hold.v).toBeCloseTo(25)
  })

  it('puts a hold from a side that went away onto its panel, and keeps front holds where they were', () => {
    const faces = rootWithShape({ depth: 50, taper: 1, tilt: 45 })
    const id = faces.rootId

    const { document } = loaded(version4(faces, [jug(`${id}:side:0:0`, 200, 25), jug(id, 120, 300)]))

    expect(document.wall.holds.map((hold) => hold.mount)).toEqual([{ kind: 'face', faceId: id }, { kind: 'face', faceId: id }])
    expect(document.wall.holds[0].u).toBeCloseTo(200)
    expect(document.wall.holds[1]).toMatchObject({ u: 120, v: 300 })
    expect(Object.keys(resolveWallSurfaces(document.wall.faces).byId)).toEqual([id])
  })

  it('loads the reviewed wall with its recess flat: its tilted front cannot be built as a box', () => {
    const raw = JSON.stringify({ version: 4, id: 'chained', name: 'Chained', savedAt: '2026-10-29T00:00:00.000Z', wall: { ...chainedWall, holds: [] } })

    const { document, shapesChanged } = loaded(raw)

    expect(document.wall.faces.byId.face_cq2ix4y.shape).toEqual({ depth: 0, lean: 0, tilt: 0 })
    expect(shapesChanged).toBe(1)
  })

  it('reads a version 5 wall as it is', () => {
    const faces = createRootFaceTree(400, 500, PANEL)
    faces.byId[faces.rootId].shape = { depth: -40, lean: 20, tilt: 5 }
    const raw = JSON.stringify({ version: 5, id: 'wall', name: 'Wall', savedAt: '2026-10-29T00:00:00.000Z', wall: { width: 400, height: 500, faces, holds: [] } })

    expect(loaded(raw)).toEqual({ ok: true, document: JSON.parse(raw), shapesChanged: 0 })
  })

  it('refuses a version 5 wall whose shape breaks the box ranges', () => {
    const faces = rootWithShape({ depth: -90, lean: 20, tilt: 0 })
    const raw = JSON.stringify({ version: 5, id: 'wall', name: 'Wall', savedAt: '2026-10-29T00:00:00.000Z', wall: { width: 400, height: 500, faces, holds: [] } })

    expect(parseDocument(raw)).toEqual({ ok: false, reason: 'not-a-wall' })
  })
})
