import type { FaceTree, HoldMount, PanelShape, Point2, WallFace } from '@crimp-studio/wall-geometry'
import { CM_TO_M, faceMount, findEdgeThrough, isConvexCCW, panelShapeParametersAreValid, pointToChild, rectOutline, resolveWallSurfaces, seamFrame, sideSurfaceId } from '@crimp-studio/wall-geometry'
import { HOLD_FINISHES } from '@/stores/wallStore'
import type { Hold, HoldFinish, HoldType, Problem, ProblemHold, Wall } from '@/stores/wallStore'
import { prunedProblems } from '@/stores/utils/problems'
import { measureHoldFootprint } from '@/pages/editor/components/WallCanvas3D/utils/holdFootprint'
import { DEFAULT_HOLD_SIZE, MAX_HOLD_SIZE, MIN_HOLD_SIZE } from '@/pages/editor/components/WallCanvas3D/config/holdGeometryConfig'
import { RETIRED_FACETS } from '@/pages/editor/config/retiredFacets'
import { migrateLeaningShapes, migrateLegacyShapes } from './migrateShapes'

/**
 * Bumped when the shape below changes in a way an older reader cannot handle.
 * 1: faces were rectangles with a named hinge. 2: faces carry an outline and
 * the index of the parent edge they hinge on (ADR-010). 3: parametric fronts,
 * painted generated sides, and hold faceIds referencing resolved surfaces.
 * 4: a hold names what it is bolted to, a surface or a volume's facet (ADR-018).
 * 5: recesses and prows are boxes, with a side lean in place of a front scale
 * and one side per edge instead of two triangles (ADR-021).
 * 6: boxes come from a kit: depth and tilt in fixed steps, sides square unless
 * they carry one of two lean presets (ADR-023).
 * 7: problems on the wall's holds, each with roles, a grade and a seed (ADR-026).
 */
export const WALL_DOCUMENT_VERSION = 7

/** The first version whose shapes come from the kit (ADR-023) */
const KIT_SHAPES_VERSION = 6

/** A hold as it is written down: what was chosen, never what was measured */
export interface SavedHold {
  id: string
  type: HoldType
  mount: HoldMount
  u: number
  v: number
  size: number
  rotation?: number
  color?: string
  /** Absent in walls saved before finishes, which read as plain (ADR-015) */
  finish?: HoldFinish
  chalk?: boolean
  variant?: string
}

export interface WallDocument {
  version: number
  id: string
  name: string
  /** ISO 8601, so a document sorts and reads without a parser */
  savedAt: string
  wall: {
    width: number
    height: number
    faces: FaceTree
    holds: SavedHold[]
    problems: Problem[]
  }
}

/** A hold as versions 1 to 3 wrote it: always on a surface, named by faceId */
type SavedHoldV3 = Omit<SavedHold, 'mount'> & { faceId: string }

interface WallDocumentV3 extends Omit<WallDocument, 'wall'> {
  wall: Omit<WallDocument['wall'], 'holds' | 'problems'> & { holds: SavedHoldV3[] }
}

/** What the library shows about a wall without opening it */
export interface WallSummary {
  id: string
  name: string
  savedAt: string
  faceCount: number
  holdCount: number
}

export type ParseResult =
  /* shapesChanged counts old shapes that could not be rebuilt as they were (ADR-021) */
  | { ok: true; document: WallDocument; shapesChanged: number }
  | { ok: false; reason: ParseFailure }

/** Why a saved wall was refused, for the message that says so */
export type ParseFailure = 'unreadable' | 'not-a-wall' | 'future-version'

const HOLD_TYPES: HoldType[] = ['jug', 'crimp', 'sloper', 'pinch', 'pocket', 'volume']

/**
 * A wall on its way to storage.
 *
 * Collision boxes are left behind. A box is measured from the hold's model, so
 * a stored one is wrong the moment that model is rescaled, and measuring it
 * again on the way back costs nothing (ADR-009).
 */
export function toDocument(wall: Wall, name: string, savedAt: string, id = wall.id): WallDocument {
  return {
    version: WALL_DOCUMENT_VERSION,
    id,
    name,
    savedAt,
    wall: {
      width: wall.width,
      height: wall.height,
      faces: wall.faces,
      holds: wall.holds.map(savedHold),
      problems: wall.problems,
    },
  }
}

/** A wall on its way back, with every hold measured for the models in the app now */
export function fromDocument(document: WallDocument): Wall {
  return {
    id: document.id,
    name: document.name,
    width: document.wall.width,
    height: document.wall.height,
    faces: document.wall.faces,
    holds: withoutRetiredFacets(document.wall.holds).map(restoredHold),
    problems: document.wall.problems,
  }
}

/**
 * Holds on a facet the generator once listed twice, moved onto the facet that
 * stays at the same spot on the volume (ADR-019). Without it such a hold has no
 * facet: it would be neither drawn nor in anyone's way.
 */
function withoutRetiredFacets(holds: SavedHold[]): SavedHold[] {
  const volumes = new Map(holds.filter((hold) => hold.type === 'volume').map((hold) => [hold.id, hold]))
  return holds.map((hold) => {
    if (hold.mount.kind !== 'volume') return hold
    const { volumeId, facet } = hold.mount
    const volume = volumes.get(volumeId)
    const retired = RETIRED_FACETS.find((entry) => entry.variant === volume?.variant && entry.facet === facet)
    if (!volume || !retired) return hold
    /* A volume's facets scale with its size, and so does the gap between the copies */
    const scale = volume.size / DEFAULT_HOLD_SIZE / CM_TO_M
    return {
      ...hold,
      mount: { kind: 'volume', volumeId, facet: retired.keptFacet },
      u: hold.u + retired.shift[0] * scale,
      v: hold.v + retired.shift[1] * scale,
    }
  })
}

/**
 * The wall as a string, for telling whether it has changed since it was last
 * written. Only what is saved counts, so moving the camera or selecting a hold
 * is not a change to the wall.
 */
export function signatureOf(wall: Wall): string {
  return JSON.stringify(toDocument(wall, wall.name, '').wall)
}

/**
 * Panels as built: a prow or recess is one panel however many sides it
 * generates, so the count is the structural tree, not the resolved surfaces.
 */
export function countPanels(faces: FaceTree): number {
  return Object.keys(faces.byId).length
}

export function summarise(document: WallDocument): WallSummary {
  return {
    id: document.id,
    name: document.name,
    savedAt: document.savedAt,
    faceCount: countPanels(document.wall.faces),
    holdCount: document.wall.holds.length,
  }
}

/**
 * Reads a saved wall, or says why it will not.
 *
 * All or nothing: a half-read wall is worse than a refused one, so anything
 * that does not parse or does not have the shape of a wall is turned away and
 * the wall on screen is left alone (ADR-009). A wall written by an older
 * editor is brought up to the current shape on the way in.
 */
export function parseDocument(raw: string): ParseResult {
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return { ok: false, reason: 'unreadable' }
  }

  if (!isWallEnvelope(value)) return { ok: false, reason: 'not-a-wall' }
  if (value.version > WALL_DOCUMENT_VERSION) return { ok: false, reason: 'future-version' }
  /* Problems came in with version 7; one that does not read is dropped, not the wall */
  const savedProblems = value.version >= 7 ? soundProblems((value.wall as Record<string, unknown>).problems) : []

  if (value.version === 1) {
    if (!isFaceTreeOf(value.wall.faces, isWallFaceV1)) return { ok: false, reason: 'not-a-wall' }
    value = migrateV1toV2(value as WallDocumentV1)
  }

  // The envelope survives each migration; only the face representation changes.
  if (!isWallEnvelope(value)) return { ok: false, reason: 'not-a-wall' }
  if (!isFaceTreeOf(value.wall.faces, isWallFaceV2)) return { ok: false, reason: 'not-a-wall' }
  const shapeIsSound = shapeCheckFor(value.version)
  if (!Object.values(value.wall.faces.byId).every(shapeIsSound)) return { ok: false, reason: 'not-a-wall' }
  const { document: shaped, shapesChanged } = toCurrentShapes(value as WallDocument | WallDocumentV3)
  const resolved = resolveWallSurfaces(shaped.wall.faces)
  if (Object.keys(resolved.byId).length !== resolved.surfaces.length ||
      !mountsAreSound(shaped.wall.holds, (surfaceId) => Object.hasOwn(resolved.byId, surfaceId))) {
    return { ok: false, reason: 'not-a-wall' }
  }
  const problems = prunedProblems(savedProblems, shaped.wall.holds)
  const document = { ...shaped, version: WALL_DOCUMENT_VERSION, wall: { ...shaped.wall, problems } }
  return { ok: true, document, shapesChanged }
}

/** Existing face IDs already name their fronts; no hold coordinates need remapping. */
function migrateV2toV3(document: WallDocumentV3): WallDocumentV3 {
  return { ...document, version: 3 }
}

/** Every hold of an older wall is on a surface; its faceId becomes a face mount, where it sits unchanged */
function migrateV3toV4(document: WallDocumentV3): WallDocument {
  const holds = document.wall.holds.map(({ faceId, ...hold }) => ({ ...hold, mount: faceMount(faceId) }))
  return { ...document, version: 4, wall: { ...document.wall, holds, problems: [] } }
}

/** Shapes rebuilt as boxes, and holds on the old triangle sides moved onto the new ones */
/** Shapes as each version wrote them, before they are brought up to the kit */
function shapeCheckFor(version: number): (face: WallFace) => boolean {
  if (version >= KIT_SHAPES_VERSION) return isKitShapeSound
  return version === 5 ? isLeaningShapeSound : isLegacyShapeSound
}

function toCurrentShapes(document: WallDocument | WallDocumentV3): { document: WallDocument; shapesChanged: number } {
  if (document.version >= KIT_SHAPES_VERSION) return { document: document as WallDocument, shapesChanged: 0 }
  if (document.version === 5) return withShapes(document as WallDocument, migrateLeaningShapes)
  const v4 = document.version === 4
    ? document as WallDocument
    : migrateV3toV4(document.version === 2 ? migrateV2toV3(document as WallDocumentV3) : document as WallDocumentV3)
  return withShapes(v4, migrateLegacyShapes)
}

/** Shapes rebuilt from the kit, holds on old sides moved with them (ADR-021, ADR-023) */
function withShapes(
  document: WallDocument,
  migrate: typeof migrateLegacyShapes,
): { document: WallDocument; shapesChanged: number } {
  const { faces, holds, shapesChanged } = migrate(document.wall.faces, document.wall.holds.map(restoredHold))
  return {
    document: { ...document, version: WALL_DOCUMENT_VERSION, wall: { ...document.wall, faces, holds: holds.map(savedHold) } },
    shapesChanged,
  }
}

/**
 * Every surface a hold names exists, and every hold on a volume names a volume
 * of this wall that is itself on a surface: one level deep (ADR-018).
 */
function mountsAreSound(holds: SavedHold[], surfaceExists: (id: string) => boolean): boolean {
  const volumesOnSurfaces = new Set(holds
    .filter((hold) => hold.type === 'volume' && hold.mount.kind === 'face')
    .map((hold) => hold.id))
  return holds.every(({ type, mount }) => mount.kind === 'face'
    ? surfaceExists(mount.faceId)
    : type !== 'volume' && volumesOnSurfaces.has(mount.volumeId))
}

function savedHold(hold: Hold): SavedHold {
  const { id, type, mount, u, v, size, rotation, color, finish, chalk, variant } = hold
  return { id, type, mount, u, v, size, rotation, color, finish, chalk, variant }
}

function restoredHold(hold: SavedHold): Hold {
  return {
    ...hold,
    collisionBox: measureHoldFootprint(hold.type, hold.variant, hold.size, hold.rotation),
  }
}

/* ---- Version 1: rectangular faces with a named hinge ---- */

interface WallFaceV1 {
  id: string
  parentId: string | null
  hinge?: 'bottom' | 'left' | null
  width: number
  height: number
  angle: number
  color: string
  childIds: string[]
}

interface WallDocumentV1 extends Omit<WallDocumentV3, 'wall'> {
  wall: Omit<WallDocumentV3['wall'], 'faces'> & {
    faces: { rootId: string; byId: Record<string, WallFaceV1> }
  }
}

/**
 * A version 1 wall in version 2 terms.
 *
 * A rectangle becomes its four corners. A face hinged 'bottom' sat on its
 * parent's top edge in the same frame, so it only gains the edge's index. A
 * face hinged 'left' sat on the parent's right edge with its frame unturned;
 * version 2 turns a frame to run down a vertical seam, so its corners and holds
 * are re-expressed and its holds turn with it. The world position of every
 * hold is unchanged, which is the one thing that has to survive.
 */
function migrateV1toV2(document: WallDocumentV1): WallDocumentV3 {
  const old = document.wall.faces.byId
  const byId: Record<string, WallFace> = {}
  /* Each face's old coordinates in its new frame, and the turn that took them there */
  const remap: Record<string, { map: (p: Point2) => Point2; turnDeg: number }> = {}

  const convert = (faceId: string) => {
    const face = old[faceId]
    const corners = rectOutline(face.width, face.height)

    if (face.parentId === null) {
      byId[faceId] = {
        id: face.id,
        parentId: null,
        seamEdge: null,
        outline: corners,
        angle: face.angle,
        color: face.color,
        childIds: face.childIds,
      }
      remap[faceId] = { map: (p) => p, turnDeg: 0 }
    } else {
      const parent = old[face.parentId]
      const parentNew = byId[face.parentId]
      const parentMap = remap[face.parentId].map

      /* The child's old frame sat at the parent's top-left or bottom-right
         corner with unturned axes; its hinge ran along the parent's whole top
         or right edge */
      const origin: Point2 = face.hinge === 'left' ? [parent.width, 0] : [0, parent.height]
      const edge: [Point2, Point2] =
        face.hinge === 'left'
          ? [
              [parent.width, 0],
              [parent.width, parent.height],
            ]
          : [
              [0, parent.height],
              [parent.width, parent.height],
            ]

      const seamEdge = findEdgeThrough(parentNew.outline, parentMap(edge[0]), parentMap(edge[1]))
      const frame = seamFrame(parentNew, seamEdge)
      const map = (p: Point2): Point2 =>
        pointToChild(frame, parentMap([origin[0] + p[0], origin[1] + p[1]]))

      const at = map([0, 0])
      const along = map([1, 0])
      const turnDeg = (Math.atan2(along[1] - at[1], along[0] - at[0]) * 180) / Math.PI

      byId[faceId] = {
        id: face.id,
        parentId: face.parentId,
        seamEdge,
        outline: corners.map(map),
        angle: face.angle,
        color: face.color,
        childIds: face.childIds,
      }
      remap[faceId] = { map, turnDeg }
    }

    face.childIds.forEach(convert)
  }
  convert(document.wall.faces.rootId)

  const holds = document.wall.holds.map((hold) => {
    const moved = remap[hold.faceId]
    if (!moved) return hold

    const [u, v] = moved.map([hold.u, hold.v])
    if (Math.abs(moved.turnDeg) < 1e-9) return { ...hold, u, v }

    /* The frame turned under the hold; the hold itself did not, so its stored
       rotation, which is read against the frame, gains the turn the old u axis
       now shows in the new frame */
    const rotation = (((hold.rotation ?? 0) + moved.turnDeg) % 360 + 360) % 360
    return { ...hold, u, v, rotation }
  })

  return {
    ...document,
    version: 2,
    wall: {
      ...document.wall,
      faces: { rootId: document.wall.faces.rootId, byId },
      holds,
    },
  }
}

/* ---- Shape checks ---- */

/** Everything about a saved wall except the shape of its faces, which is versioned */
function isWallEnvelope(
  value: unknown,
): value is (WallDocument | WallDocumentV3) & { wall: { faces: { rootId: string; byId: Record<string, unknown> } } } {
  if (!isRecord(value)) return false
  if (!Number.isInteger(value.version) || (value.version as number) < 1) return false
  if (typeof value.id !== 'string' || typeof value.name !== 'string') return false
  if (typeof value.savedAt !== 'string') return false

  const wall = value.wall
  if (!isRecord(wall)) return false
  if (!Number.isFinite(wall.width) || !Number.isFinite(wall.height) || (wall.width as number) <= 0 || (wall.height as number) <= 0) return false
  const isHold = (value.version as number) < 4 ? isSavedHoldV3 : isSavedHold
  if (!Array.isArray(wall.holds) || !wall.holds.every(isHold)) return false

  const faces = wall.faces
  return isRecord(faces) && typeof faces.rootId === 'string' && isRecord(faces.byId)
}

/** A tree, not a bag of faces: every id resolves and every parent is present */
function isFaceTreeOf<T extends { id: string; parentId: string | null; childIds: string[] }>(
  value: { rootId: string; byId: Record<string, unknown> },
  isFace: (face: unknown, byId: Record<string, unknown>) => face is T,
): boolean {
  const faces = Object.values(value.byId)
  if (!faces.every((face) => isFace(face, value.byId))) return false
  if (!(value.rootId in value.byId)) return false

  const byId = value.byId as Record<string, T>
  if (byId[value.rootId].parentId !== null) return false
  const visited = new Set<string>()
  const pending = [value.rootId]
  while (pending.length) {
    const id = pending.pop()!
    const face = byId[id]
    if (!face || face.id !== id || visited.has(id)) return false
    visited.add(id)
    for (const childId of face.childIds) {
      if (byId[childId]?.parentId !== id) return false
      pending.push(childId)
    }
  }
  return visited.size === faces.length
}

function isWallFaceBase(value: unknown): value is Record<string, unknown> & {
  id: string
  angle: number
  color: string
  childIds: string[]
  parentId: string | null
} {
  if (!isRecord(value)) return false
  if (typeof value.id !== 'string') return false
  if (!Number.isFinite(value.angle) || typeof value.color !== 'string') return false
  if (!Array.isArray(value.childIds) || !value.childIds.every((id) => typeof id === 'string')) {
    return false
  }

  return value.parentId === null || typeof value.parentId === 'string'
}

function isWallFaceV1(value: unknown): value is WallFaceV1 {
  if (!isWallFaceBase(value)) return false
  if (!Number.isFinite(value.width) || !Number.isFinite(value.height) || (value.width as number) <= 0 || (value.height as number) <= 0) return false

  return value.hinge === undefined || value.hinge === null || value.hinge === 'bottom' || value.hinge === 'left'
}

/** An outline of at least three points and, off the root, a seam that names one of the parent's edges */
function isWallFaceV2(value: unknown, byId: Record<string, unknown>): value is WallFace {
  if (!isWallFaceBase(value)) return false

  const outline = value.outline
  if (!Array.isArray(outline) || outline.length < 3 || !outline.every(isPoint)) return false
  if (!isConvexCCW(outline)) return false

  if (value.parentId === null) return value.seamEdge === null

  const parent = byId[value.parentId]
  const edges = isRecord(parent) && Array.isArray(parent.outline) ? parent.outline.length : 0
  return Number.isInteger(value.seamEdge) && (value.seamEdge as number) >= 0 && (value.seamEdge as number) < edges
}

function isKitShapeSound(face: WallFace): boolean {
  if (face.shape === undefined) return true
  const shape: unknown = face.shape
  if (!isRecord(shape) || !panelShapeParametersAreValid(shape as unknown as PanelShape)) return false
  return sideColorsAreSound(shape.sideColors, face.outline.map((_, edge) => sideSurfaceId(face.id, edge)))
}

/** Version 5: a box with leaning sides, sides painted one per edge */
function isLeaningShapeSound(face: WallFace): boolean {
  if (face.shape === undefined) return true
  const shape: unknown = face.shape
  if (!isRecord(shape) || ![shape.depth, shape.lean, shape.tilt].every(Number.isFinite)) return false
  return sideColorsAreSound(shape.sideColors, face.outline.map((_, edge) => sideSurfaceId(face.id, edge)))
}

/** Versions 3 and 4: a front scale instead of a lean, and paint per triangle */
function isLegacyShapeSound(face: WallFace): boolean {
  if (face.shape === undefined) return true
  const shape: unknown = face.shape
  if (!isRecord(shape) || !Number.isFinite(shape.depth) || !Number.isFinite(shape.taper) ||
      !Number.isFinite(shape.tilt) || (shape.taper as number) <= 0) return false
  return sideColorsAreSound(shape.sideColors, face.outline.flatMap((_, edge) => [0, 1].map((triangle) => `${face.id}:side:${edge}:${triangle}`)))
}

function sideColorsAreSound(sideColors: unknown, sideIds: string[]): boolean {
  if (sideColors === undefined) return true
  if (!isRecord(sideColors)) return false
  const allowed = new Set(sideIds)
  return Object.entries(sideColors).every(([id, color]) => allowed.has(id) && typeof color === 'string')
}

function isPoint(value: unknown): value is Point2 {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    Number.isFinite(value[0]) &&
    Number.isFinite(value[1])
  )
}

function isSavedHoldV3(value: unknown): value is SavedHoldV3 {
  return isRecord(value) && typeof value.faceId === 'string' && !('mount' in value) && isSavedHoldBody(value)
}

function isSavedHold(value: unknown): value is SavedHold {
  return isRecord(value) && isHoldMount(value.mount) && !('faceId' in value) && isSavedHoldBody(value)
}

function isHoldMount(value: unknown): value is HoldMount {
  if (!isRecord(value)) return false
  if (value.kind === 'face') return typeof value.faceId === 'string'
  return value.kind === 'volume' && typeof value.volumeId === 'string' &&
    Number.isInteger(value.facet) && (value.facet as number) >= 0
}

/** Everything a hold carries apart from where it is bolted */
function isSavedHoldBody(value: Record<string, unknown>): boolean {
  if (typeof value.id !== 'string') return false
  if (!HOLD_TYPES.includes(value.type as HoldType)) return false
  if (!Number.isFinite(value.u) || !Number.isFinite(value.v)) return false

  return Number.isFinite(value.size) && sizeIsInRange(value.size as number) &&
    (value.rotation === undefined || Number.isFinite(value.rotation)) &&
    (value.color === undefined || typeof value.color === 'string') &&
    (value.finish === undefined || HOLD_FINISHES.includes(value.finish as HoldFinish)) &&
    (value.chalk === undefined || typeof value.chalk === 'boolean') &&
    (value.variant === undefined || typeof value.variant === 'string')
}

/* A whisker of room at the ends, for a size written as 10/3 in another runtime */
const SIZE_SLACK = 1e-9

/** Within what the editor resizes a hold to (ADR-019) */
function sizeIsInRange(size: number): boolean {
  return size >= MIN_HOLD_SIZE - SIZE_SLACK && size <= MAX_HOLD_SIZE + SIZE_SLACK
}

const PROBLEM_ROLES: ProblemHold['role'][] = ['start', 'hand', 'foot', 'top']

function soundProblems(value: unknown): Problem[] {
  return Array.isArray(value) ? value.filter(isProblem) : []
}

function isProblem(value: unknown): value is Problem {
  return isRecord(value) && typeof value.id === 'string' && typeof value.name === 'string' &&
    typeof value.color === 'string' && Number.isFinite(value.seed) && Number.isFinite(value.grade) &&
    Array.isArray(value.holds) && value.holds.every(isProblemHold)
}

function isProblemHold(value: unknown): value is ProblemHold {
  return isRecord(value) && typeof value.holdId === 'string' &&
    PROBLEM_ROLES.includes(value.role as ProblemHold['role']) &&
    (value.hands === undefined || value.hands === 1 || value.hands === 2)
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
