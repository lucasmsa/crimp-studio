import { describe, it, expect } from 'vitest'
import { createRootFaceTree, findWallOverlaps, outlineCentroid, resolveWallSurfaces } from '@crimp-studio/wall-geometry'
import { lookOf } from '@/stores/utils/holdLook'
import { volumeFamilyOf } from '@/pages/editor/config/volumeFamilies'
import type { Wall } from '@/stores/wallStore'
import { measureHoldFootprint } from '@/pages/editor/components/WallCanvas3D/utils/holdFootprint'
import {
  WALL_DOCUMENT_VERSION,
  fromDocument,
  parseDocument,
  summarise,
  toDocument,
} from '../document'
import { faceMount } from '@crimp-studio/wall-geometry'
import { mountedFaceId } from '@crimp-studio/wall-geometry'
import { wallPlacements } from '@/stores/utils/holdMounts'

const PANEL = '#E8D5B7'
const SAVED_AT = '2026-08-28T12:00:00.000Z'

function wall(): Wall {
  const faces = createRootFaceTree(300, 400, PANEL)
  return {
    id: 'wall_1',
    name: 'My Wall',
    width: 300,
    height: 400,
    faces,
    holds: [
      {
        id: 'hold_1',
        type: 'jug',
        mount: faceMount(faces.rootId),
        u: 100,
        v: 250,
        size: 10,
        variant: 'ch1_xs',
        rotation: 20,
        color: '#C1121C',
        collisionBox: { halfW: 1, halfH: 2, depth: 3 },
      },
    ],
    problems: [],
  }
}

const roundTrip = (source = wall()) =>
  parseDocument(JSON.stringify(toDocument(source, 'Cave Project', SAVED_AT)))

describe('toDocument', () => {
  it('writes down what was chosen', () => {
    const document = toDocument(wall(), 'Cave Project', SAVED_AT)

    expect(document).toMatchObject({
      version: WALL_DOCUMENT_VERSION,
      name: 'Cave Project',
      savedAt: SAVED_AT,
      wall: { width: 300, height: 400 },
    })
    expect(document.wall.holds[0]).toMatchObject({
      type: 'jug',
      u: 100,
      v: 250,
      size: 10,
      variant: 'ch1_xs',
      rotation: 20,
      color: '#C1121C',
    })
  })

  it('leaves the measured box behind', () => {
    const document = toDocument(wall(), 'Cave Project', SAVED_AT)

    expect(document.wall.holds[0]).not.toHaveProperty('collisionBox')
  })
})

describe('fromDocument', () => {
  it('measures every hold again for the models the app has now', () => {
    const parsed = roundTrip()
    if (!parsed.ok) throw new Error(parsed.reason)

    const restored = fromDocument(parsed.document)

    expect(restored.holds[0].collisionBox).toEqual(
      measureHoldFootprint('jug', 'ch1_xs', 10, 20),
    )
  })

  it('brings back the wall it was given', () => {
    const source = wall()
    const parsed = roundTrip(source)
    if (!parsed.ok) throw new Error(parsed.reason)

    const restored = fromDocument(parsed.document)

    expect(restored.faces).toEqual(source.faces)
    expect(restored.holds[0]).toMatchObject({ u: 100, v: 250, color: '#C1121C' })
  })
})

describe('parseDocument', () => {
  it('refuses something that is not JSON', () => {
    expect(parseDocument('{ not json')).toEqual({ ok: false, reason: 'unreadable' })
  })

  it('refuses JSON that is not a wall', () => {
    expect(parseDocument('{"hello":"world"}')).toEqual({ ok: false, reason: 'not-a-wall' })
  })

  it('refuses a wall written by a newer editor', () => {
    const document = toDocument(wall(), 'Cave Project', SAVED_AT)
    const ahead = JSON.stringify({ ...document, version: WALL_DOCUMENT_VERSION + 1 })

    expect(parseDocument(ahead)).toEqual({ ok: false, reason: 'future-version' })
  })

  it('refuses a face tree whose root is not in it', () => {
    const document = toDocument(wall(), 'Cave Project', SAVED_AT)
    document.wall.faces = { ...document.wall.faces, rootId: 'face_missing' }

    expect(parseDocument(JSON.stringify(document))).toEqual({
      ok: false,
      reason: 'not-a-wall',
    })
  })

  it('refuses a face hinged onto a parent that is not there', () => {
    const document = toDocument(wall(), 'Cave Project', SAVED_AT)
    const root = document.wall.faces.byId[document.wall.faces.rootId]
    document.wall.faces.byId.orphan = { ...root, id: 'orphan', parentId: 'gone' }

    expect(parseDocument(JSON.stringify(document))).toEqual({
      ok: false,
      reason: 'not-a-wall',
    })
  })

  it('refuses a hold of a type the editor does not have', () => {
    const document = toDocument(wall(), 'Cave Project', SAVED_AT)
    const holds = document.wall.holds as unknown as Record<string, unknown>[]
    holds[0].type = 'ladder'

    expect(parseDocument(JSON.stringify(document))).toEqual({
      ok: false,
      reason: 'not-a-wall',
    })
  })

  it.each([3, 31, 0])('refuses a hold of size %s, outside what the editor resizes to', (size) => {
    const document = toDocument(wall(), 'Cave Project', SAVED_AT)
    document.wall.holds[0].size = size

    expect(parseDocument(JSON.stringify(document))).toEqual({ ok: false, reason: 'not-a-wall' })
  })

  it.each([10 / 3, 30, 12.5])('takes a hold of size %s, inside that range', (size) => {
    const document = toDocument(wall(), 'Cave Project', SAVED_AT)
    document.wall.holds[0].size = size

    expect(parseDocument(JSON.stringify(document)).ok).toBe(true)
  })

  it('takes a wall it wrote itself', () => {
    const parsed = roundTrip()

    expect(parsed.ok).toBe(true)
  })

  it.each(['missing-side', 'toString', 'constructor', '__proto__'])('refuses a hold naming missing surface %s', (surfaceId) => {
    const document = toDocument(wall(), 'Cave Project', SAVED_AT)
    document.wall.holds[0].mount = faceMount(surfaceId)
    expect(parseDocument(JSON.stringify(document))).toEqual({ ok: false, reason: 'not-a-wall' })
  })

  it('refuses invalid shape parameters instead of silently flattening a prow', () => {
    const document = toDocument(wall(), 'Cave Project', SAVED_AT)
    Object.assign(document.wall.faces.byId[document.wall.faces.rootId], {
      shape: { depth: 50, tilt: 7 },
    })
    expect(parseDocument(JSON.stringify(document))).toEqual({ ok: false, reason: 'not-a-wall' })
  })
})

describe('summarise', () => {
  it('counts what the library row shows', () => {
    const document = toDocument(wall(), 'Cave Project', SAVED_AT)

    expect(summarise(document)).toEqual({
      id: 'wall_1',
      name: 'Cave Project',
      savedAt: SAVED_AT,
      faceCount: 1,
      holdCount: 1,
    })
  })
})

describe('summarise shaped panels', () => {
  it('counts a shaped panel once, not once per generated side', () => {
    const source = wall()
    source.faces.byId[source.faces.rootId].shape = { depth: -50, tilt: 0 }

    expect(summarise(toDocument(source, source.name, SAVED_AT)).faceCount).toBe(1)
  })
})

describe('version 3 shaped surfaces', () => {
  it('round trips shape parameters, side paint and side holds without resolved geometry or measurements', () => {
    const source = wall()
    const face = source.faces.byId[source.faces.rootId]
    const sideId = `${face.id}:side:1`
    face.shape = { depth: -50, tilt: 0, sideColors: { [sideId]: '#123456' } }
    const side = resolveWallSurfaces(source.faces).byId[sideId]
    const [u, v] = outlineCentroid(side.outline)
    source.holds[0] = { ...source.holds[0], mount: faceMount(side.id), u, v }

    const document = toDocument(source, source.name, SAVED_AT)
    const json = JSON.stringify(document)
    const parsed = parseDocument(json)
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) throw new Error(parsed.reason)
    const restored = fromDocument(parsed.document)
    expect(restored.faces).toEqual(source.faces)
    expect(restored.holds[0]).toMatchObject({ mount: faceMount(sideId), u, v })
    expect(resolveWallSurfaces(restored.faces).byId[sideId].color).toBe('#123456')
    expect(json).not.toContain('collisionBox')
    expect(json).not.toContain('transform')
    expect(json).not.toContain('shapePreview')
    expect(Object.keys(document.wall.faces.byId)).toEqual([face.id])
  })

  it('migrates version 2 without moving or renaming existing front holds', () => {
    const current = toDocument(wall(), 'Legacy', SAVED_AT)
    const holds = current.wall.holds.map(({ mount, ...hold }) => ({ ...hold, faceId: mountedFaceId({ mount })! }))
    const document = { ...current, version: 2, wall: { ...current.wall, holds } }
    const parsed = parseDocument(JSON.stringify(document))
    expect(parsed).toEqual({ ok: true, document: JSON.parse(JSON.stringify(current)), shapesChanged: 0 })
  })

  it('retains cached side paint on a flattened section, but refuses holds on its absent sides', () => {
    const source = wall()
    const face = source.faces.byId[source.faces.rootId]
    const sideId = `${face.id}:side:1`
    face.shape = { depth: 0, tilt: 0, sideColors: { [sideId]: '#123456' } }
    expect(roundTrip(source).ok).toBe(true)
    source.holds[0].mount = faceMount(sideId)
    expect(roundTrip(source)).toEqual({ ok: false, reason: 'not-a-wall' })
  })

  it.each([
    { depth: 201, tilt: 0 },
    { depth: 30, tilt: 61 },
    { depth: 0, tilt: 15 },
    { depth: 33, tilt: 0 },
    { depth: 30, lean: 20, tilt: 0 },
    { depth: 30, tilt: 0, sideColors: { foreign: '#123456' } },
  ])('refuses invalid shape metadata %j', (shape) => {
    const source = wall()
    source.faces.byId[source.faces.rootId].shape = shape
    expect(roundTrip(source)).toEqual({ ok: false, reason: 'not-a-wall' })
  })

  it('refuses a cyclic child reference before resolving surfaces', () => {
    const source = wall()
    source.faces.byId[source.faces.rootId].childIds = [source.faces.rootId]
    expect(roundTrip(source)).toEqual({ ok: false, reason: 'not-a-wall' })
  })

  it('refuses an array masquerading as the side paint map', () => {
    const source = wall()
    Object.assign(source.faces.byId[source.faces.rootId], {
      shape: { depth: 30, tilt: 0, sideColors: [] },
    })
    expect(roundTrip(source)).toEqual({ ok: false, reason: 'not-a-wall' })
  })
})

describe('hold styles (ADR-015)', () => {
  /* A wall as the editor wrote it before families and finishes existed */
  function savedBeforeStyles(): string {
    const faces = createRootFaceTree(300, 400, PANEL)
    return JSON.stringify({
      version: WALL_DOCUMENT_VERSION,
      id: 'old',
      name: 'Old Wall',
      savedAt: SAVED_AT,
      wall: {
        width: 300,
        height: 400,
        faces,
        holds: [
          { id: 'v1', type: 'volume', mount: faceMount(faces.rootId), u: 80, v: 120, size: 10, variant: 'vol_tetra_squat' },
          { id: 'v2', type: 'volume', mount: faceMount(faces.rootId), u: 220, v: 300, size: 10, variant: 'vol_rail_long', rotation: 90 },
          { id: 'j1', type: 'jug', mount: faceMount(faces.rootId), u: 250, v: 80, size: 10, variant: 'ch1_xs', color: '#C1121C' },
        ],
      },
    })
  }

  it('loads an older wall with Plywood volumes and plain, clean holds at the boxes they had', () => {
    const parsed = parseDocument(savedBeforeStyles())
    if (!parsed.ok) throw new Error(parsed.reason)

    const holds = fromDocument(parsed.document).holds

    expect(holds.filter((hold) => hold.type === 'volume').map((hold) => volumeFamilyOf(hold.variant))).toEqual(['plywood', 'plywood'])
    expect(holds.map((hold) => lookOf(hold))).toEqual([
      { color: undefined, finish: 'plain', chalk: false },
      { color: undefined, finish: 'plain', chalk: false },
      { color: '#C1121C', finish: 'plain', chalk: false },
    ])
    /* The Plywood rebuild kept each shape's box (60 x 56 x 28 cm, 34 x 115 x 17 cm) */
    const [squat, rail] = holds.map((hold) => hold.collisionBox!)
    expect([squat.halfW, squat.halfH, squat.depth].map((cm) => Math.round(cm * 100) / 100)).toEqual([30, 28, 28])
    expect(rail.halfW).toBeCloseTo(57.5)
    expect(findWallOverlaps(parsed.document.wall.faces, wallPlacements(holds))).toEqual([])
  })

  it('round trips a finish and chalk', () => {
    const source = wall()
    source.holds[0] = { ...source.holds[0], finish: 'dualtex', chalk: true }

    const parsed = parseDocument(JSON.stringify(toDocument(source, 'Cave Project', SAVED_AT)))
    if (!parsed.ok) throw new Error(parsed.reason)

    expect(parsed.document.wall.holds[0]).toMatchObject({ finish: 'dualtex', chalk: true })
  })

  it.each([
    ['an unknown finish', { finish: 'glitter' }],
    ['a finish that is not a string', { finish: 3 }],
    ['chalk that is not a flag', { chalk: 'yes' }],
  ])('refuses a hold with %s', (_label, change) => {
    const document = toDocument(wall(), 'Cave Project', SAVED_AT)
    Object.assign(document.wall.holds[0], change)

    expect(parseDocument(JSON.stringify(document))).toEqual({ ok: false, reason: 'not-a-wall' })
  })
})

describe('problems (ADR-026)', () => {
  const problem = {
    id: 'problem_1',
    name: 'Warm-up',
    color: '#C1121C',
    seed: 42,
    grade: 3,
    holds: [
      { holdId: 'hold_1', role: 'start' as const, hands: 2 as const },
      { holdId: 'hold_1', role: 'top' as const },
    ],
  }
  const withProblem = (): Wall => ({ ...wall(), problems: [problem] })

  it('writes problems down and reads them back', () => {
    const parsed = roundTrip(withProblem())

    expect(parsed.ok && fromDocument(parsed.document).problems).toEqual([problem])
  })

  it('loads a version 6 wall with no problems', () => {
    const document = toDocument(wall(), 'Cave Project', SAVED_AT)
    const { width, height, faces, holds } = document.wall
    const parsed = parseDocument(JSON.stringify({ ...document, version: 6, wall: { width, height, faces, holds } }))

    expect(parsed.ok && fromDocument(parsed.document).problems).toEqual([])
  })

  it('drops problem holds that name a hold not on the wall, and a problem left without a start', () => {
    const dangling = {
      ...problem,
      id: 'problem_2',
      holds: [{ holdId: 'gone', role: 'start' as const, hands: 1 as const }, { holdId: 'hold_1', role: 'top' as const }],
    }
    const extraHand = { ...problem, id: 'problem_3', holds: [...problem.holds, { holdId: 'gone', role: 'hand' as const }] }

    const parsed = roundTrip({ ...wall(), problems: [dangling, extraHand] })

    expect(parsed.ok && fromDocument(parsed.document).problems).toEqual([{ ...extraHand, holds: problem.holds }])
  })

  it('drops a malformed problem and keeps the wall', () => {
    const document = toDocument(withProblem(), 'Cave Project', SAVED_AT)
    const broken = { ...document, wall: { ...document.wall, problems: [{ id: 7, holds: 'no' }, ...document.wall.problems] } }

    const parsed = parseDocument(JSON.stringify(broken))

    expect(parsed.ok && fromDocument(parsed.document).problems).toEqual([problem])
  })
})
