import type { Hold } from '@/stores/wallStore'
import type { FaceTree, PanelShape, Point2, SeamFrame, WallFace } from '@crimp-studio/wall-geometry'
import {
  MIN_FACE_SIZE,
  computeFaceTransforms,
  edgeOf,
  faceLocalToWorld,
  findEdgeThrough,
  getFace,
  hingeSegment,
  isConvexCCW,
  minWidthAcross,
  outlineArea,
  panelShapeIsActive,
  pointToChild,
  pointToParent,
  seamFrame,
  sheetUp,
  sideSurfaceId,
  validatePanelShape,
} from '@crimp-studio/wall-geometry'
import { clampHoldToFace } from './holdBounds'
import { holdsMountedOn, isOnFace, onFace, wallPlacements, withoutOrphanedMounts } from '@/stores/utils/holdMounts'

/** A straight seam between two points on a face's border, in the face's frame */
export interface Seam {
  a: Point2
  b: Point2
}

/**
 * Why a seam cannot be cut. The last four are a prow's or recess's (ADR-023):
 * the box would not fit its smaller piece, a side carrying holds would lose its
 * edge, the seam was drawn on a side, or the front is tilted.
 */
export type CutRefusal = 'too-small' | 'child-in-the-way' | 'holds-in-the-way' | 'shaped' | 'side-holds' | 'box-side' | 'tilted'

export interface CutCheck {
  ok: boolean
  reason?: CutRefusal
  /** Holds the seam would pass through, so the UI can point at them */
  blockingHoldIds: string[]
  /** Panels whose hinge the seam would split, so the UI can point at them */
  blockingFaceIds: string[]
}

export interface CutResult {
  tree: FaceTree
  holds: Hold[]
  newFaceId: string
}

/** The two pieces a seam makes of a face, in the face's frame. The near one keeps the face */
export interface Split {
  near: Point2[]
  far: Point2[]
  nearIsLeft: boolean
}

/** What a trim would take off a face, so a drag can show it going before the release */
export interface TrimPreview {
  /** The far piece, in the face's frame */
  offcut: Point2[]
  /** Panels hinged on the offcut, and everything hinged on those */
  leavingFaceIds: string[]
  /** Holds on the offcut, or on a leaving panel */
  leavingHoldIds: string[]
}

export interface TrimResult {
  tree: FaceTree
  holds: Hold[]
  /** The plywood that left, in the kept face's frame, for the drawing of it falling */
  offcut: Point2[]
  /** The holds that were bolted to the offcut itself, where they sat before the cut */
  offcutHolds: Hold[]
}

const EPSILON = 1e-6

/** Closer than this to the anchor, in cm, the cursor gives the seam no direction */
const MIN_DRAW_CM = 1

const createFaceId = () => `face_${Math.random().toString(36).substring(2, 9)}`

export const IDENTITY: SeamFrame = { origin: [0, 0], u: [1, 0], v: [0, 1] }

/* 2D helpers, all in one face's frame */
const subtract = (p: Point2, q: Point2): Point2 => [p[0] - q[0], p[1] - q[1]]
const dot = (p: Point2, q: Point2) => p[0] * q[0] + p[1] * q[1]
const cross = (p: Point2, q: Point2) => p[0] * q[1] - p[1] * q[0]
const samePoint = (p: Point2, q: Point2) =>
  Math.abs(p[0] - q[0]) < EPSILON && Math.abs(p[1] - q[1]) < EPSILON

/** Distance from the seam's line, positive to its left */
function sideOf(seam: Seam, point: Point2): number {
  const along = subtract(seam.b, seam.a)
  return cross(along, subtract(point, seam.a)) / Math.hypot(along[0], along[1])
}

/** The part of a convex outline on one side of the seam, the seam included */
function clipToSide(outline: Point2[], seam: Seam, keepLeft: boolean): Point2[] {
  const sign = keepLeft ? 1 : -1
  const kept: Point2[] = []

  for (let i = 0; i < outline.length; i++) {
    const [p, q] = edgeOf(outline, i)
    const dp = sign * sideOf(seam, p)
    const dq = sign * sideOf(seam, q)

    if (dp >= -EPSILON) pushDistinct(kept, p)
    if ((dp > EPSILON && dq < -EPSILON) || (dp < -EPSILON && dq > EPSILON)) {
      const t = dp / (dp - dq)
      pushDistinct(kept, [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t])
    }
  }

  return kept
}

function pushDistinct(points: Point2[], point: Point2): void {
  if (points.some((known) => samePoint(known, point))) return
  points.push(point)
}

/** The edge whose endpoints are the seam's, in either order, or -1 */
function edgeMatching(outline: Point2[], p: Point2, q: Point2): number {
  return outline.findIndex((_, i) => {
    const [a, b] = edgeOf(outline, i)
    return (samePoint(a, p) && samePoint(b, q)) || (samePoint(a, q) && samePoint(b, p))
  })
}

/** Whether the seam cuts through the inside of an edge, rather than missing it or meeting its end */
function seamCrossesEdge(seam: Seam, edge: [Point2, Point2]): boolean {
  const r = subtract(seam.b, seam.a)
  const s = subtract(edge[1], edge[0])
  const denominator = cross(r, s)
  if (Math.abs(denominator) < EPSILON) return false

  const offset = subtract(edge[0], seam.a)
  const alongSeam = cross(offset, s) / denominator
  const alongEdge = cross(offset, r) / denominator

  return alongEdge > EPSILON && alongEdge < 1 - EPSILON && alongSeam > -EPSILON && alongSeam < 1 + EPSILON
}

/** Whether the seam passes through a hold's box, touching its border not counted */
function seamHitsHold(seam: Seam, hold: Hold): boolean {
  const box = hold.collisionBox
  if (!box) return false

  const direction = subtract(seam.b, seam.a)
  const centre: Point2 = [hold.u, hold.v]
  const half: Point2 = [box.halfW, box.halfH]
  let enter = 0
  let leave = 1

  for (const axis of [0, 1] as const) {
    const low = centre[axis] - half[axis]
    const high = centre[axis] + half[axis]
    if (Math.abs(direction[axis]) < EPSILON) {
      if (seam.a[axis] <= low + EPSILON || seam.a[axis] >= high - EPSILON) return false
      continue
    }
    const at = (seam.a[axis] - low) / -direction[axis]
    const to = (seam.a[axis] - high) / -direction[axis]
    enter = Math.max(enter, Math.min(at, to))
    leave = Math.min(leave, Math.max(at, to))
    if (enter >= leave - EPSILON) return false
  }

  return true
}

/** A frame given inside another, expressed in the outer frame's parent */
export function frameToParent(outer: SeamFrame, inner: SeamFrame): SeamFrame {
  const turn = (d: Point2): Point2 => [
    d[0] * outer.u[0] + d[1] * outer.v[0],
    d[0] * outer.u[1] + d[1] * outer.v[1],
  ]
  return { origin: pointToParent(outer, inner.origin), u: turn(inner.u), v: turn(inner.v) }
}

/**
 * Re-expresses a face and its holds from one frame to another, both given in a
 * shared frame. A child whose seam edge kept its line but moved its end sees
 * its numbers shift; its world position does not.
 */
function rebase(
  face: WallFace,
  holds: Hold[],
  from: SeamFrame,
  to: SeamFrame,
  changes: Pick<WallFace, 'parentId' | 'seamEdge'>,
): { face: WallFace; holds: Hold[] } {
  const map = (p: Point2): Point2 => pointToChild(to, pointToParent(from, p))
  const moved = { ...face, ...changes, outline: face.outline.map(map) }

  return {
    face: moved,
    holds: holds.map((hold) => {
      if (!isOnFace(hold, face.id)) return hold
      const [u, v] = map([hold.u, hold.v])
      return { ...hold, u, v }
    }),
  }
}

/**
 * Which side of the seam keeps the face. The piece holding the hinge end that
 * is lowest in the world, ties broken toward the seam's start: the floor pin
 * never moves, an arete cut level keeps its foot, and a root cut upright keeps
 * its left half.
 */
function nearSideIsLeft(tree: FaceTree, face: WallFace, seam: Seam): boolean {
  const transform = computeFaceTransforms(tree)[face.id]
  const { from, to } = hingeSegment(face)
  const ends: Point2[] = [
    [from, 0],
    [to, 0],
  ]
  const byHeight = ends
    .map((end) => ({ end, height: faceLocalToWorld(transform, end[0], 0).y }))
    .sort((p, q) => p.height - q.height || p.end[0] - q.end[0])

  for (const { end } of byHeight) {
    const side = sideOf(seam, end)
    if (Math.abs(side) > EPSILON) return side > 0
  }
  return true
}

/** The seam's two border points, from a point on its line and its direction, or null if it misses the face */
function chordThrough(outline: Point2[], point: Point2, direction: Point2): Seam | null {
  const hits: { t: number; at: Point2 }[] = []

  for (let i = 0; i < outline.length; i++) {
    const [a, b] = edgeOf(outline, i)
    const edge = subtract(b, a)
    const denominator = cross(direction, edge)
    if (Math.abs(denominator) < EPSILON) continue

    const offset = subtract(a, point)
    const alongEdge = cross(offset, direction) / denominator
    if (alongEdge < -EPSILON || alongEdge > 1 + EPSILON) continue

    const t = cross(offset, edge) / denominator
    hits.push({ t, at: [a[0] + edge[0] * alongEdge, a[1] + edge[1] * alongEdge] })
  }

  if (hits.length < 2) return null
  hits.sort((p, q) => p.t - q.t)
  const first = hits[0].at
  const last = hits[hits.length - 1].at
  return samePoint(first, last) ? null : { a: first, b: last }
}

/**
 * The seam a drag draws: the line through where the panel was pressed and where
 * the cursor is now, run out to the panel's border both ways. Neither end has to
 * land on an edge, and until the cursor has left the anchor there is no line.
 */
export function seamThrough(outline: Point2[], anchor: Point2, toward: Point2): Seam | null {
  const direction = subtract(toward, anchor)
  if (Math.hypot(direction[0], direction[1]) < MIN_DRAW_CM) return null
  return chordThrough(outline, anchor, direction)
}

/** How a seam runs on the plywood, in degrees: 0 is level, 90 upright, folded to [0, 180) */
export function seamAngleDeg(tree: FaceTree, faceId: string, seam: Seam): number {
  const up = sheetUp(tree, faceId)
  const right: Point2 = [up[1], 0 - up[0]]
  const direction = subtract(seam.b, seam.a)
  const degrees = (Math.atan2(dot(direction, up), dot(direction, right)) * 180) / Math.PI
  return ((degrees % 180) + 180) % 180
}

export function splitFace(tree: FaceTree, face: WallFace, seam: Seam): Split {
  const left = clipToSide(face.outline, seam, true)
  const right = clipToSide(face.outline, seam, false)
  const nearIsLeft = nearSideIsLeft(tree, face, seam)
  return nearIsLeft ? { near: left, far: right, nearIsLeft } : { near: right, far: left, nearIsLeft }
}

function pieceExists(piece: Point2[]): boolean {
  return piece.length >= 3 && outlineArea(piece) > EPSILON
}

function pieceIsUsable(piece: Point2[]): boolean {
  return pieceExists(piece) && minWidthAcross(piece) >= MIN_FACE_SIZE
}

/**
 * The part of the parent's edge a child actually hangs from, in the parent's
 * frame. A child cut level after being hinged upright keeps a hinge shorter
 * than the edge, and a seam through the rest of that edge misses it.
 */
function childHinge(parent: WallFace, child: WallFace): [Point2, Point2] {
  const frame = seamFrame(parent, child.seamEdge!)
  const { from, to } = hingeSegment(child)
  return [pointToParent(frame, [from, 0]), pointToParent(frame, [to, 0])]
}

/** The face's children whose hinge the seam would split */
function childrenInTheWay(tree: FaceTree, face: WallFace, seam: Seam): string[] {
  return face.childIds.filter((childId) => seamCrossesEdge(seam, childHinge(face, getFace(tree, childId))))
}

function holdsInTheWay(holds: Hold[], faceId: string, seam: Seam): string[] {
  return holds.filter((hold) => isOnFace(hold, faceId) && seamHitsHold(seam, hold)).map((hold) => hold.id)
}

const REFUSED = (reason: CutRefusal, blockingHoldIds: string[] = [], blockingFaceIds: string[] = []): CutCheck => ({
  ok: false,
  reason,
  blockingHoldIds,
  blockingFaceIds,
})

const CLEAR: CutCheck = { ok: true, blockingHoldIds: [], blockingFaceIds: [] }

/**
 * A cut is legal when both pieces stay usable, no child hinges on an edge the
 * seam would cut through, and it does not pass through a hold. Real holds do
 * not span a bend, so the hold rule keeps the "one hold, one face" invariant.
 */
export function canCutAlong(
  tree: FaceTree,
  holds: Hold[],
  faceId: string,
  seam: Seam | null,
): CutCheck {
  if (!seam) return REFUSED('too-small')

  const face = getFace(tree, faceId)
  const { near, far } = splitFace(tree, face, seam)
  if (!pieceIsUsable(near) || !pieceIsUsable(far)) return REFUSED('too-small')
  const blockingFaceIds = childrenInTheWay(tree, face, seam)
  if (blockingFaceIds.length > 0) return REFUSED('child-in-the-way', [], blockingFaceIds)

  const blockingHoldIds = holdsInTheWay(holds, faceId, seam)
  if (blockingHoldIds.length > 0) return REFUSED('holds-in-the-way', blockingHoldIds)

  return boxCutRefusal(tree, holds, face, seam) ?? CLEAR
}

/**
 * A trim is legal when the piece that stays is usable and the seam does not
 * pass through a hold. The offcut may be any size and may carry panels and
 * holds, and a panel whose hinge the seam runs through goes with it too: the
 * offcut is leaving either way (ADR-011, amended).
 */
export function canTrimAlong(
  tree: FaceTree,
  holds: Hold[],
  faceId: string,
  seam: Seam | null,
): CutCheck {
  if (!seam) return REFUSED('too-small')

  const face = getFace(tree, faceId)
  const { near, far } = splitFace(tree, face, seam)
  if (!pieceIsUsable(near) || !pieceExists(far)) return REFUSED('too-small')

  const blockingHoldIds = holdsInTheWay(holds, faceId, seam)
  if (blockingHoldIds.length > 0) return REFUSED('holds-in-the-way', blockingHoldIds)

  return boxCutRefusal(tree, holds, face, seam) ?? CLEAR
}

/**
 * A prow or recess cut through keeps its box on the near piece, rebuilt on the
 * smaller opening, so the cut is refused when that box no longer fits, when a
 * side carrying holds would lose its edge, or when the front is tilted: a
 * tilted front is not laid out in the panel's own frame (ADR-023).
 */
function boxCutRefusal(tree: FaceTree, holds: Hold[], face: WallFace, seam: Seam): CutCheck | null {
  if (!panelShapeIsActive(face.shape)) return null
  if (face.shape!.tilt !== 0) return REFUSED('tilted')
  const { near } = splitFace(tree, face, seam)
  const { lostHoldIds } = boxOnNearPiece(face, near, holds)
  if (lostHoldIds.length > 0) return REFUSED('side-holds', lostHoldIds)
  const cut = cutFaceAlong(tree, holds, face.id, seam)
  const kept = validatePanelShape(cut.tree, wallPlacements(cut.holds), face.id, cut.tree.byId[face.id].shape!)
  return kept.clear ? null : REFUSED('shaped')
}

/**
 * The box rebuilt on the near piece: each side's paint and holds follow it to
 * the edge it now runs along, a hold shifted by however much of the edge's
 * start the seam took away. A side whose whole edge went with the far piece
 * has no edge to stand on, so its holds are reported as lost.
 */
function boxOnNearPiece(face: WallFace, near: Point2[], holds: Hold[]): { shape: PanelShape; holds: Hold[]; lostHoldIds: string[] } {
  const moved = new Map<number, { edge: number; shift: number }>()
  edgesAlong(face.outline, near).forEach((old, edge) => {
    if (old < 0) return
    const [from] = edgeOf(face.outline, old)
    moved.set(old, { edge, shift: Math.hypot(near[edge][0] - from[0], near[edge][1] - from[1]) })
  })
  const sideOf = (surfaceId: string) => sideEdge(face.id, surfaceId)

  const shape = face.shape!
  const sideColors = Object.fromEntries(Object.entries(shape.sideColors ?? {}).flatMap(([id, color]) => {
    const to = moved.get(sideOf(id) ?? -1)
    return to ? [[sideSurfaceId(face.id, to.edge), color]] : []
  }))
  const lostHoldIds: string[] = []
  const carried = holds.map((hold) => {
    const old = hold.mount.kind === 'face' ? sideOf(hold.mount.faceId) : null
    if (old === null) return hold
    const to = moved.get(old)
    if (!to) {
      lostHoldIds.push(hold.id)
      return hold
    }
    return onFace(hold, sideSurfaceId(face.id, to.edge), hold.u - to.shift, hold.v)
  })
  const recipe: PanelShape = { depth: shape.depth, tilt: shape.tilt, ...(shape.lean !== undefined && { lean: shape.lean }) }
  return { shape: Object.keys(sideColors).length ? { ...recipe, sideColors } : recipe, holds: carried, lostHoldIds }
}

/** The side edge a resolved side surface of this panel stands on, or null for anything else */
function sideEdge(ownerId: string, surfaceId: string): number | null {
  const prefix = `${ownerId}:side:`
  return surfaceId.startsWith(prefix) ? Number(surfaceId.slice(prefix.length)) : null
}

/** For each edge of a piece, the edge of the original outline it runs along, or -1 for the seam */
function edgesAlong(outline: Point2[], piece: Point2[]): number[] {
  return piece.map((start, edge) => {
    const end = piece[(edge + 1) % piece.length]
    return outline.findIndex((_, index) => {
      const [a, b] = edgeOf(outline, index)
      return liesOn(start, a, b) && liesOn(end, a, b)
    })
  })
}

/** Whether a point lies on the segment from a to b, within a rounding of the cut */
function liesOn(point: Point2, a: Point2, b: Point2): boolean {
  const du = b[0] - a[0]
  const dv = b[1] - a[1]
  const lengthSq = du * du + dv * dv
  const along = ((point[0] - a[0]) * du + (point[1] - a[1]) * dv) / lengthSq
  const off = Math.abs(du * (point[1] - a[1]) - dv * (point[0] - a[0])) / Math.sqrt(lengthSq)
  return off < 1e-4 && along > -1e-6 && along < 1 + 1e-6
}

function descendants(tree: FaceTree, faceId: string): string[] {
  return [faceId, ...getFace(tree, faceId).childIds.flatMap((childId) => descendants(tree, childId))]
}

/** Everything a trim along this seam would take off the wall */
export function trimPreview(tree: FaceTree, holds: Hold[], faceId: string, seam: Seam): TrimPreview {
  const face = getFace(tree, faceId)
  const { far, nearIsLeft } = splitFace(tree, face, seam)
  const onOffcut = (point: Point2) => (sideOf(seam, point) > EPSILON) !== nearIsLeft

  /* A child goes when its hinge is on the offcut, or when the seam runs
     through its hinge: half a hinge is no hinge, and the offcut is leaving */
  const leavingFaceIds = face.childIds.flatMap((childId) => {
    const hinge = childHinge(face, getFace(tree, childId))
    const [p, q] = hinge
    const goes = seamCrossesEdge(seam, hinge) || onOffcut([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2])
    return goes ? descendants(tree, childId) : []
  })
  const leaving = new Set(leavingFaceIds)

  const onLeavingPlywood = holds.filter((hold) => hold.mount.kind === 'face' &&
    (leaving.has(hold.mount.faceId) || (hold.mount.faceId === faceId && onOffcut([hold.u, hold.v]))))
  /* A volume on the offcut takes the holds bolted to it (ADR-018) */
  const leavingHoldIds = [...onLeavingPlywood, ...holdsMountedOn(new Set(onLeavingPlywood.map((hold) => hold.id)), holds)]
    .map((hold) => hold.id)

  return { offcut: far, leavingFaceIds, leavingHoldIds }
}

/**
 * Splits a face in two along a seam. The near piece keeps the face, its hinge
 * and its angle, so the floor pin never moves; the far piece becomes a new
 * child hinged on the seam, flush with its parent until it is angled. Children
 * of the face follow whichever piece still carries the edge they hinge on.
 */
export function cutFaceAlong(tree: FaceTree, holds: Hold[], faceId: string, seam: Seam): CutResult {
  const face = getFace(tree, faceId)
  const { near: nearOutline, far: farInFace, nearIsLeft } = splitFace(tree, face, seam)

  const newFaceId = createFaceId()
  const farSeam = edgeMatching(nearOutline, seam.a, seam.b)
  const box = panelShapeIsActive(face.shape) ? boxOnNearPiece(face, nearOutline, holds) : null
  const near: WallFace = { ...face, outline: nearOutline, childIds: [], ...(box && { shape: box.shape }) }
  const farFrame = seamFrame(near, farSeam)
  const far: WallFace = {
    id: newFaceId,
    parentId: faceId,
    seamEdge: farSeam,
    outline: startAtHinge(farInFace.map((p) => pointToChild(farFrame, p))),
    angle: 0,
    /* A cut splits one painted panel, so both halves keep the paint */
    color: face.color,
    childIds: [],
  }

  const byId: Record<string, WallFace> = { ...tree.byId, [faceId]: near, [newFaceId]: far }
  const nearChildren: string[] = []
  const farChildren: string[] = []
  let nextHolds = box ? box.holds : holds

  for (const childId of face.childIds) {
    const child = getFace(tree, childId)
    const [p, q] = childHinge(face, child)
    const oldFrame = seamFrame(face, child.seamEdge!)

    const onNear = findEdgeThrough(nearOutline, p, q)
    if (onNear >= 0) {
      const moved = rebase(child, nextHolds, oldFrame, seamFrame(near, onNear), {
        parentId: faceId,
        seamEdge: onNear,
      })
      byId[childId] = moved.face
      nextHolds = moved.holds
      nearChildren.push(childId)
      continue
    }

    const onFar = findEdgeThrough(far.outline, pointToChild(farFrame, p), pointToChild(farFrame, q))
    const moved = rebase(child, nextHolds, oldFrame, frameToParent(farFrame, seamFrame(far, onFar)), {
      parentId: newFaceId,
      seamEdge: onFar,
    })
    byId[childId] = moved.face
    nextHolds = moved.holds
    farChildren.push(childId)
  }

  byId[faceId] = { ...near, childIds: [...nearChildren, newFaceId] }
  byId[newFaceId] = { ...far, childIds: farChildren }

  nextHolds = nextHolds.map((hold) => {
    if (!isOnFace(hold, faceId)) return hold

    const at: Point2 = [hold.u, hold.v]
    const onLeft = sideOf(seam, at) > EPSILON
    if (onLeft === nearIsLeft) return clampOnto(hold, nearOutline)

    const [u, v] = pointToChild(farFrame, at)
    return clampOnto(onFace(hold, newFaceId, u, v), far.outline)
  })

  return { tree: { rootId: tree.rootId, byId }, holds: nextHolds, newFaceId }
}

/**
 * Cuts a face along a seam and throws the far piece away, with every panel
 * hinged on it or cut through by the seam, and every hold bolted to any of
 * them. The piece with the hinge stays; undo is what brings the rest back
 * (ADR-011, ADR-012).
 */
export function trimFaceAlong(tree: FaceTree, holds: Hold[], faceId: string, seam: Seam): TrimResult {
  const face = getFace(tree, faceId)
  const { far } = splitFace(tree, face, seam)

  /* The leaving panels come off first, so the cut only has to place the
     children that stay */
  const leaving = new Set(trimPreview(tree, holds, faceId, seam).leavingFaceIds)
  const stripped: FaceTree = {
    rootId: tree.rootId,
    byId: Object.fromEntries(
      Object.entries(tree.byId)
        .filter(([id]) => !leaving.has(id))
        .map(([id, kept]) => [
          id,
          id === faceId ? { ...kept, childIds: kept.childIds.filter((child) => !leaving.has(child)) } : kept,
        ]),
    ),
  }
  const remaining = holds.filter((hold) => hold.mount.kind !== 'face' || !leaving.has(hold.mount.faceId))

  const cut = cutFaceAlong(stripped, remaining, faceId, seam)
  const byId: Record<string, WallFace> = { ...cut.tree.byId }
  delete byId[cut.newFaceId]
  byId[faceId] = {
    ...byId[faceId],
    childIds: byId[faceId].childIds.filter((id) => id !== cut.newFaceId),
  }

  const onOffcut = cut.holds.filter((hold) => isOnFace(hold, cut.newFaceId))
  const movedToOffcut = new Set(
    [...onOffcut, ...holdsMountedOn(new Set(onOffcut.map((hold) => hold.id)), cut.holds)].map((hold) => hold.id),
  )

  return {
    tree: { rootId: tree.rootId, byId },
    holds: withoutOrphanedMounts(cut.holds.filter((hold) => !movedToOffcut.has(hold.id))),
    offcut: far,
    offcutHolds: holds.filter((hold) => movedToOffcut.has(hold.id)),
  }
}

/** Rotates an outline so it starts where its hinge does, which is easier to read and to test */
function startAtHinge(outline: Point2[]): Point2[] {
  let start = 0
  for (let i = 1; i < outline.length; i++) {
    const [u, v] = outline[i]
    const [su, sv] = outline[start]
    if (v < sv - EPSILON || (Math.abs(v - sv) < EPSILON && u < su)) start = i
  }
  return [...outline.slice(start), ...outline.slice(0, start)]
}

/** Whether a face can be merged back into its parent: its seam spans the parent's whole edge and the union stays convex */
export function canMergeIntoParent(tree: FaceTree, faceId: string): boolean {
  return mergedOutline(tree, getFace(tree, faceId)) !== null
}

/**
 * Gives a face's surface back to its parent, undoing a cut rather than
 * destroying plywood. The merged face's holds and children come along.
 *
 * Refused, leaving the tree as it is, when the face no longer spans the whole
 * edge it hinges on or the union would not be convex: a later cut has made an
 * L of the pair, and the tree cannot hold one.
 */
export function mergeFaceIntoParent(
  tree: FaceTree,
  holds: Hold[],
  faceId: string,
): { tree: FaceTree; holds: Hold[] } {
  const face = getFace(tree, faceId)
  if (!face.parentId || face.seamEdge === null) return { tree, holds }

  const merged = mergedOutline(tree, face)
  if (!merged) return { tree, holds }

  const parent = getFace(tree, face.parentId)
  const frame = seamFrame(parent, face.seamEdge)
  const mergedParent: WallFace = { ...parent, outline: merged, childIds: [] }

  const byId: Record<string, WallFace> = { ...tree.byId, [parent.id]: mergedParent }
  delete byId[faceId]
  const children: string[] = []
  let nextHolds = holds.map((hold) => {
    if (!isOnFace(hold, faceId)) return hold
    const [u, v] = pointToParent(frame, [hold.u, hold.v])
    return clampOnto(onFace(hold, parent.id, u, v), merged)
  })

  /* The parent's other children keep their edge lines but the edges may have
     been renumbered or extended; the merged face's children arrive through
     its frame. Both are the same re-attachment */
  const reattach = (childId: string, viaFrame: SeamFrame, from: WallFace) => {
    const child = getFace(tree, childId)
    const [p, q] = childHinge(from, child)
    const inParent: [Point2, Point2] = [pointToParent(viaFrame, p), pointToParent(viaFrame, q)]
    const onMerged = findEdgeThrough(merged, inParent[0], inParent[1])
    const oldFrame = frameToParent(viaFrame, seamFrame(from, child.seamEdge!))
    const moved = rebase(child, nextHolds, oldFrame, seamFrame(mergedParent, onMerged), {
      parentId: parent.id,
      seamEdge: onMerged,
    })
    byId[childId] = moved.face
    nextHolds = moved.holds
    children.push(childId)
  }

  for (const childId of parent.childIds) {
    if (childId !== faceId) reattach(childId, IDENTITY, parent)
  }
  for (const childId of face.childIds) reattach(childId, frame, face)

  byId[parent.id] = { ...mergedParent, childIds: children }

  return { tree: { rootId: tree.rootId, byId }, holds: nextHolds }
}

/** The parent's outline with the face's plywood added, or null when the pair cannot be one convex panel */
function mergedOutline(tree: FaceTree, face: WallFace): Point2[] | null {
  if (!face.parentId || face.seamEdge === null) return null

  const parent = getFace(tree, face.parentId)
  const frame = seamFrame(parent, face.seamEdge)
  const [a, b] = edgeOf(parent.outline, face.seamEdge)
  const seamLength = Math.hypot(a[0] - b[0], a[1] - b[1])

  const { from, to } = hingeSegment(face)
  if (from > EPSILON || Math.abs(to - seamLength) > EPSILON) return null

  const inParent = face.outline.map((p) => pointToParent(frame, p))
  const atA = inParent.findIndex((p) => samePoint(p, a))
  const atB = inParent.findIndex((p) => samePoint(p, b))
  if (atA < 0 || atB < 0) return null

  /* Walk the face's border from A round to B: that is the parent's edge A->B
     replaced by everything the face adds beyond it */
  const beyond: Point2[] = []
  for (let i = (atA + 1) % inParent.length; i !== atB; i = (i + 1) % inParent.length) {
    beyond.push(inParent[i])
  }

  const k = face.seamEdge
  const union = dropCollinear([...parent.outline.slice(0, k + 1), ...beyond, ...parent.outline.slice(k + 1)])
  return isConvexCCW(union) ? union : null
}

function dropCollinear(outline: Point2[]): Point2[] {
  const kept: Point2[] = []
  for (let i = 0; i < outline.length; i++) {
    const previous = outline[(i + outline.length - 1) % outline.length]
    const point = outline[i]
    const next = outline[(i + 1) % outline.length]
    if (samePoint(point, next)) continue
    const turn = cross(subtract(point, previous), subtract(next, point))
    if (Math.abs(turn) < EPSILON) continue
    kept.push(point)
  }
  return kept
}

/** Pulls every hold back onto its own face, for after a face has shrunk */
export function reclampHolds(tree: FaceTree, holds: Hold[]): Hold[] {
  return holds.map((hold) => hold.mount.kind === 'face' ? clampOnto(hold, getFace(tree, hold.mount.faceId).outline) : hold)
}

function clampOnto(hold: Hold, outline: Point2[]): Hold {
  const clamped = clampHoldToFace(hold.u, hold.v, hold.collisionBox, outline)
  return { ...hold, u: clamped.u, v: clamped.v }
}
