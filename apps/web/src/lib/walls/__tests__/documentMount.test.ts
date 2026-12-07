import { describe, expect, it } from 'vitest'
import { fromDocument, parseDocument, toDocument, WALL_DOCUMENT_VERSION } from '../document'
import V3 from './fixtures/wall-v3.json?raw'

/* Written by the version 3 editor (toDocument at a4833be) on a cut wall: a jug on
   the root, a volume and a crimp on the upper panel */

function parsed(raw: string) {
  const result = parseDocument(raw)
  if (!result.ok) throw new Error(`refused: ${result.reason}`)
  return result.document
}

/** The version 3 wall with the crimp moved onto facet 2 of the volume */
function withCrimpOnVolume(mount: unknown = { kind: 'volume', volumeId: volumeId(), facet: 2 }) {
  const document = parsed(V3)
  const holds = document.wall.holds.map((hold) =>
    hold.type === 'crimp' ? { ...hold, mount, u: 4, v: -3 } : hold)
  return JSON.stringify({ ...document, wall: { ...document.wall, holds } })
}

function volumeId(): string {
  return (JSON.parse(V3).wall.holds as { id: string; type: string }[]).find((hold) => hold.type === 'volume')!.id
}

describe('parseDocument, given a version 3 wall', () => {
  it('brings it up to the current version', () => {
    expect(WALL_DOCUMENT_VERSION).toBe(7)
    expect(parsed(V3).version).toBe(7)
  })

  it('turns every hold faceId into a face mount and keeps where it sits', () => {
    const before = JSON.parse(V3).wall.holds as { id: string; faceId: string; u: number; v: number }[]

    const after = parsed(V3).wall.holds

    expect(after.map((hold) => ({ id: hold.id, mount: hold.mount, u: hold.u, v: hold.v }))).toEqual(
      before.map((hold) => ({ id: hold.id, mount: { kind: 'face', faceId: hold.faceId }, u: hold.u, v: hold.v })))
    expect(after.every((hold) => !('faceId' in hold))).toBe(true)
  })

  it('refuses a version 3 hold on a surface the wall does not have', () => {
    const document = JSON.parse(V3)
    document.wall.holds[0].faceId = 'nowhere'

    expect(parseDocument(JSON.stringify(document))).toEqual({ ok: false, reason: 'not-a-wall' })
  })
})

describe('a version 4 wall with a hold on a volume', () => {
  it('reads back through save and load with the mount unchanged', () => {
    const wall = fromDocument(parsed(withCrimpOnVolume()))

    const again = fromDocument(parsed(JSON.stringify(toDocument(wall, 'Board night', '2026-10-18T12:00:00.000Z'))))

    const crimp = again.holds.find((hold) => hold.type === 'crimp')!
    expect(crimp.mount).toEqual({ kind: 'volume', volumeId: volumeId(), facet: 2 })
    expect([crimp.u, crimp.v]).toEqual([4, -3])
  })

  it('refuses a mount on a volume the wall does not have', () => {
    expect(parseDocument(withCrimpOnVolume({ kind: 'volume', volumeId: 'gone', facet: 0 })))
      .toEqual({ ok: false, reason: 'not-a-wall' })
  })

  it('refuses a mount on a hold that is not a volume', () => {
    const jug = (JSON.parse(V3).wall.holds as { id: string; type: string }[]).find((hold) => hold.type === 'jug')!.id

    expect(parseDocument(withCrimpOnVolume({ kind: 'volume', volumeId: jug, facet: 0 })))
      .toEqual({ ok: false, reason: 'not-a-wall' })
  })

  it('refuses a facet that is not a whole number from zero', () => {
    for (const facet of [-1, 1.5, '2']) {
      expect(parseDocument(withCrimpOnVolume({ kind: 'volume', volumeId: volumeId(), facet })))
        .toEqual({ ok: false, reason: 'not-a-wall' })
    }
  })

  it('refuses a volume mounted on a volume, which ADR-018 rules out', () => {
    const document = JSON.parse(withCrimpOnVolume())
    const volume = document.wall.holds.find((hold: { type: string }) => hold.type === 'volume')
    document.wall.holds.push({ ...volume, id: 'second-volume', mount: { kind: 'volume', volumeId: volume.id, facet: 0 } })

    expect(parseDocument(JSON.stringify(document))).toEqual({ ok: false, reason: 'not-a-wall' })
  })

  it('refuses a version 4 hold that still names a faceId instead of a mount', () => {
    const document = parsed(V3)
    const holds = document.wall.holds.map(({ mount, ...hold }) =>
      ({ ...hold, faceId: mount.kind === 'face' ? mount.faceId : '' }))

    expect(parseDocument(JSON.stringify({ ...document, wall: { ...document.wall, holds } })))
      .toEqual({ ok: false, reason: 'not-a-wall' })
  })
})

describe('fromDocument, given a hold on a facet the generator listed twice (ADR-019)', () => {
  /** The version 3 wall's volume as a Fibre SQUAT at `size`, with the crimp on `facet` at (4, -3) */
  function squatWithCrimpOn(facet: number, size = 10) {
    const document = parsed(withCrimpOnVolume({ kind: 'volume', volumeId: volumeId(), facet }))
    const holds = document.wall.holds.map((hold) =>
      hold.type === 'volume' ? { ...hold, variant: 'vol_glass_tetra_squat', size } : hold)
    return fromDocument({ ...document, wall: { ...document.wall, holds } })
  }
  const crimpOf = (wall: ReturnType<typeof fromDocument>) => wall.holds.find((hold) => hold.type === 'crimp')!

  it('moves a hold on the retired copy onto the facet that stays, where it was on the volume', () => {
    const crimp = crimpOf(squatWithCrimpOn(6))

    expect(crimp.mount).toEqual({ kind: 'volume', volumeId: volumeId(), facet: 4 })
    expect(crimp.u).toBeCloseTo(4 + 0.257, 6)
    expect(crimp.v).toBeCloseTo(-3 + 0.318, 6)
  })

  it('scales the shift with the volume', () => {
    const crimp = crimpOf(squatWithCrimpOn(6, 20))

    expect(crimp.u).toBeCloseTo(4 + 0.514, 6)
    expect(crimp.v).toBeCloseTo(-3 + 0.636, 6)
  })

  it('leaves a hold on any other facet as saved', () => {
    const crimp = crimpOf(squatWithCrimpOn(4))

    expect(crimp).toMatchObject({ mount: { kind: 'volume', volumeId: volumeId(), facet: 4 }, u: 4, v: -3 })
  })
})
