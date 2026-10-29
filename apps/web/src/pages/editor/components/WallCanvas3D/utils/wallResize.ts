import type { Hold } from '@/stores/wallStore'
import type { FaceTree, Point2, SeamFrame, WallFace } from '@crimp-studio/wall-geometry'
import {
  edgeOf,
  footprintFitsOutline,
  isConvexCCW,
  listFaces,
  minWidthAcross,
  pointToChild,
  pointToParent,
  resolveWallSurfaces,
  seamFrame,
  validatePanelShape,
} from '@crimp-studio/wall-geometry'
import { holdsMountedOn } from '@/stores/utils/holdMounts'
import { frameToParent, IDENTITY, MIN_FACE_SIZE } from './faceCut'

export type WallSide = 'left' | 'right' | 'top'

export type WallResizeRefusal = 'limit' | 'too-small' | 'shaped'

/** The flat sheet's size range, cm (ADR-020) */
export const WALL_SIZE_LIMITS = { minWidth: 100, maxWidth: 2000, minHeight: 100, maxHeight: 800 } as const

export interface WallResize {
  /** The panels with the side moved, the sheet's origin where it was */
  tree: FaceTree
  /** Every hold that stays, re-expressed so it keeps its place on the plywood */
  holds: Hold[]
  /** Holds the move leaves off the plywood, and the holds bolted to those */
  droppedHoldIds: string[]
  /** Those holds as they were, for drawing them leaving */
  droppedHolds: Hold[]
  /** The flat sheet's span after the move, cm */
  width: number
  height: number
  /** How far the sheet now reaches left of where it did, cm: committing moves everything right by this */
  shift: number
  refusal: WallResizeRefusal | null
}

const EPSILON = 1e-6
const AXIS: Record<WallSide, Point2> = { left: [-1, 0], right: [1, 0], top: [0, 1] }

/**
 * Moves one side of the whole wall outward by `delta` cm, inward when negative
 * (ADR-020). Every panel is unfolded into the root's flat sheet, the side's
 * edges move there, and each panel folds back into its own frame. A vertex on
 * the side slides along its other edge's line, so a seam meeting the side
 * extends along itself and a roof grows along its slope; vertex counts never
 * change, so every seam keeps its edge.
 */
export function resizeWallSide(tree: FaceTree, holds: Hold[], side: WallSide, delta: number): WallResize {
  const faces = listFaces(tree)
  const sheetFrames = sheetFramesOf(tree, faces)
  const before = new Map(faces.map((face) => [face.id, face.outline.map((p) => pointToParent(sheetFrames.get(face.id)!, p))]))
  const moved = movedEdges(faces, before, side)
  const after = movedOutlines(faces, before, moved, AXIS[side], delta)

  const changed = faces.filter((face) => after.get(face.id)!.some((p, i) => !samePoint(p, before.get(face.id)![i])))
  const oldBounds = sheetBounds(before)
  const newBounds = sheetBounds(after)
  const width = newBounds.uMax - newBounds.uMin
  const height = newBounds.vMax - newBounds.vMin
  const result = { width: round(width), height: round(height), shift: round(oldBounds.uMin - newBounds.uMin) }

  const shapedWithHolds = shapedPanelsCarryingHolds(tree, changed, holds)
  /* A refused move is still drawn where the pointer took it, red, while every panel stays a panel */
  const drawable = !shapedWithHolds && changed.every((face) => isConvexCCW(after.get(face.id)!))
  const sizeRefusal = refusalFor(changed, after, side, sizeOf(oldBounds, side), sizeOf(newBounds, side))
  if (!drawable) return { tree, holds, droppedHoldIds: [], droppedHolds: [], ...result, refusal: shapedWithHolds ? 'shaped' : sizeRefusal }

  const { tree: next, frames } = foldedTree(tree, faces, after)
  const refusal = sizeRefusal ?? (shapesStillHold(next, changed) ? null : 'shaped')
  const kept: Hold[] = []
  const dropped: Hold[] = []
  for (const hold of holds) {
    /* On a volume, or on a shaped panel's side, which only an unchanged panel can have: it stays */
    if (hold.mount.kind !== 'face' || !tree.byId[hold.mount.faceId]) { kept.push(hold); continue }
    const faceId = hold.mount.faceId
    const onSheet = pointToParent(sheetFrames.get(faceId)!, [hold.u, hold.v])
    const [u, v] = pointToChild(frames.get(faceId)!, onSheet)
    const box = hold.collisionBox ?? { halfW: 0, halfH: 0 }
    const fitted = footprintFitsOutline(getOutline(tree, faceId), hold.u, hold.v, box)
    const moved = { ...hold, u: round(u), v: round(v) }
    if (fitted && !footprintFitsOutline(next.byId[faceId].outline, moved.u, moved.v, box)) dropped.push(moved)
    else kept.push(moved)
  }
  /* A volume that comes off takes what is bolted to it */
  const riders = holdsMountedOn(new Set(dropped.map((hold) => hold.id)), holds)
  const leaving = [...dropped, ...riders]
  const leavingIds = new Set(leaving.map((hold) => hold.id))

  return {
    tree: next,
    holds: kept.filter((hold) => !leavingIds.has(hold.id)),
    droppedHoldIds: leaving.map((hold) => hold.id),
    droppedHolds: leaving,
    ...result,
    refusal,
  }
}

/** The wall with the sheet moved right by the resize's shift, so the root's corner is back at the origin */
export function normalizedWall(resize: Pick<WallResize, 'tree' | 'holds' | 'droppedHolds' | 'shift'>): { tree: FaceTree; holds: Hold[]; droppedHolds: Hold[] } {
  if (resize.shift === 0) return resize
  const root = resize.tree.byId[resize.tree.rootId]
  const tree = {
    ...resize.tree,
    byId: { ...resize.tree.byId, [root.id]: { ...root, outline: root.outline.map(([u, v]): Point2 => [round(u + resize.shift), v]) } },
  }
  /* Children hang off the root's edges, which all moved together, so only the root's own holds change numbers */
  const shifted = (holds: Hold[]) => holds.map((hold) =>
    hold.mount.kind === 'face' && hold.mount.faceId === root.id ? { ...hold, u: round(hold.u + resize.shift) } : hold)
  return { tree, holds: shifted(resize.holds), droppedHolds: shifted(resize.droppedHolds) }
}

function sheetFramesOf(tree: FaceTree, faces: WallFace[]): Map<string, SeamFrame> {
  const frames = new Map<string, SeamFrame>()
  for (const face of faces) {
    if (!face.parentId || face.seamEdge === null) { frames.set(face.id, IDENTITY); continue }
    frames.set(face.id, frameToParent(frames.get(face.parentId)!, seamFrame(tree.byId[face.parentId], face.seamEdge)))
  }
  return frames
}

/** Each panel's edges on the moved side: on the wall's border, not shared with another panel, facing that way */
function movedEdges(faces: WallFace[], outlines: Map<string, Point2[]>, side: WallSide): Map<string, Set<number>> {
  const edges = faces.flatMap((face) => outlines.get(face.id)!.map((_, i) => ({ faceId: face.id, i, edge: edgeOf(outlines.get(face.id)!, i) })))
  const result = new Map<string, Set<number>>(faces.map((face) => [face.id, new Set()]))
  for (const { faceId, i, edge } of edges) {
    const shared = edges.some((other) => other.faceId !== faceId && overlaps(edge, other.edge))
    if (!shared && sideFacing(edge) === side) result.get(faceId)!.add(i)
  }
  return result
}

/** Which way an edge faces out of a counter-clockwise outline; the floor is never a side */
function sideFacing([a, b]: [Point2, Point2]): WallSide | 'bottom' {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1])
  const out: Point2 = [(b[1] - a[1]) / length, (a[0] - b[0]) / length]
  if (out[1] >= Math.SQRT1_2 - EPSILON) return 'top'
  if (out[0] <= -Math.SQRT1_2) return 'left'
  if (out[0] >= Math.SQRT1_2) return 'right'
  return 'bottom'
}

function movedOutlines(
  faces: WallFace[],
  outlines: Map<string, Point2[]>,
  moved: Map<string, Set<number>>,
  axis: Point2,
  delta: number,
): Map<string, Point2[]> {
  const offset: Point2 = [axis[0] * delta, axis[1] * delta]
  /* Where each point on the side goes, so a panel that only touches the side at a corner moves that corner too */
  const destinations: Array<[Point2, Point2]> = []
  const firstPass = new Map(faces.map((face) => {
    const outline = outlines.get(face.id)!
    const count = outline.length
    const edges = moved.get(face.id)!
    return [face.id, outline.map((p, i) => {
      const before = edges.has((i + count - 1) % count)
      const after = edges.has(i)
      if (!before && !after) return null
      const next: Point2 = before && after
        ? [p[0] + offset[0], p[1] + offset[1]]
        : slideOnto(p, edgeOf(outline, before ? (i + count - 1) % count : i), edgeOf(outline, before ? i : (i + count - 1) % count), offset)
      destinations.push([p, next])
      return next
    })] as const
  }))
  return new Map(faces.map((face) => [face.id, outlines.get(face.id)!.map((p, i) => {
    const own = firstPass.get(face.id)![i]
    if (own) return own
    return destinations.find(([from]) => samePoint(from, p))?.[1] ?? p
  })]))
}

/** Where a vertex lands sliding along `along` until it meets the line of `side` moved by `offset` */
function slideOnto(p: Point2, side: [Point2, Point2], along: [Point2, Point2], offset: Point2): Point2 {
  const [a, b] = side
  const normal: Point2 = [b[1] - a[1], a[0] - b[0]]
  const direction: Point2 = [along[1][0] - along[0][0], along[1][1] - along[0][1]]
  const facing = normal[0] * direction[0] + normal[1] * direction[1]
  if (Math.abs(facing) < EPSILON) return [p[0] + offset[0], p[1] + offset[1]]
  const target = normal[0] * (a[0] + offset[0]) + normal[1] * (a[1] + offset[1])
  const t = (target - (normal[0] * p[0] + normal[1] * p[1])) / facing
  return [p[0] + t * direction[0], p[1] + t * direction[1]]
}

/** The one dimension a side changes: the width for left and right, the height for the top */
function sizeOf(bounds: ReturnType<typeof sheetBounds>, side: WallSide): number {
  return side === 'top' ? bounds.vMax - bounds.vMin : bounds.uMax - bounds.uMin
}

/* Unfolding through a chain of panels leaves float dust far below a millimetre */
const LIMIT_TOLERANCE = 0.01

/**
 * Only the dimension the side changes is judged, and only a move that takes it
 * further out of range is refused, so a wall already outside the limits can be
 * brought back in
 */
function outOfLimits(side: WallSide, before: number, after: number): boolean {
  const { minWidth, maxWidth, minHeight, maxHeight } = WALL_SIZE_LIMITS
  const [min, max] = side === 'top' ? [minHeight, maxHeight] : [minWidth, maxWidth]
  if (after > max + LIMIT_TOLERANCE && after > before) return true
  return after < min - LIMIT_TOLERANCE && after < before
}

function refusalFor(
  changed: WallFace[],
  after: Map<string, Point2[]>,
  side: WallSide,
  sizeBefore: number,
  sizeAfter: number,
): WallResizeRefusal | null {
  if (outOfLimits(side, sizeBefore, sizeAfter)) return 'limit'
  if (changed.some((face) => {
    const outline = after.get(face.id)!
    return !isConvexCCW(outline) || minWidthAcross(outline) < MIN_FACE_SIZE - EPSILON
  })) return 'too-small'
  return null
}

/** Every panel back in its own frame, parents first, each child's frame found from its parent's new outline */
function foldedTree(tree: FaceTree, faces: WallFace[], sheet: Map<string, Point2[]>) {
  const frames = new Map<string, SeamFrame>()
  const byId: Record<string, WallFace> = {}
  for (const face of faces) {
    const frame = !face.parentId || face.seamEdge === null
      ? IDENTITY
      : frameToParent(frames.get(face.parentId)!, seamFrame(byId[face.parentId], face.seamEdge))
    frames.set(face.id, frame)
    byId[face.id] = { ...face, outline: sheet.get(face.id)!.map((p): Point2 => {
      const [u, v] = pointToChild(frame, p)
      return [round(u), round(v)]
    }) }
  }
  return { tree: { ...tree, byId }, frames }
}

function sheetBounds(outlines: Map<string, Point2[]>) {
  const points = [...outlines.values()].flat()
  return {
    uMin: Math.min(...points.map(([u]) => u)),
    uMax: Math.max(...points.map(([u]) => u)),
    vMin: Math.min(...points.map(([, v]) => v)),
    vMax: Math.max(...points.map(([, v]) => v)),
  }
}

/** Two edges on one line sharing more than a point: a seam, seen from either side */
function overlaps([a, b]: [Point2, Point2], [c, d]: [Point2, Point2]): boolean {
  const du = b[0] - a[0]
  const dv = b[1] - a[1]
  const length = Math.hypot(du, dv)
  const off = (p: Point2) => Math.abs(du * (p[1] - a[1]) - dv * (p[0] - a[0])) / length
  if (off(c) > 1e-4 || off(d) > 1e-4) return false
  const along = (p: Point2) => ((p[0] - a[0]) * du + (p[1] - a[1]) * dv) / length
  const [lo, hi] = [Math.min(along(c), along(d)), Math.max(along(c), along(d))]
  return Math.min(hi, length) - Math.max(lo, 0) > 1e-4
}

function getOutline(tree: FaceTree, faceId: string): Point2[] {
  return tree.byId[faceId].outline
}

function samePoint(p: Point2, q: Point2): boolean {
  return Math.abs(p[0] - q[0]) < 1e-4 && Math.abs(p[1] - q[1]) < 1e-4
}

/** Cuts and unfolds leave float dust; a hundredth of a millimetre is not geometry */
function round(x: number): number {
  const r = Math.round(x * 1e6) / 1e6
  return r === 0 ? 0 : r
}

/**
 * The panels a refused side drag would have changed, drawn red while the pointer
 * holds it there; every panel when the move could not even be drawn (ADR-020)
 */
export function refusedResizeFaces(tree: FaceTree, held: Pick<WallResize, 'tree' | 'refusal'> | null): Set<string> {
  if (!held?.refusal) return new Set()
  const faces = listFaces(tree)
  if (held.tree === tree) return new Set(faces.map((face) => face.id))
  return new Set(faces.filter((face) => held.tree.byId[face.id].outline.some((p, i) => !samePoint(p, face.outline[i]))).map((face) => face.id))
}

export interface SideHandle {
  /** The panel the handle sits on: the one with the longest edge on that side */
  faceId: string
  /** Which of that panel's edges, so a drag can keep the handle on it */
  edgeIndex: number
  /** The middle of that edge, in the panel's own frame, cm */
  at: Point2
  /** That edge's two ends, in the same frame: the strip a drag can start from */
  edge: [Point2, Point2]
  /** 100cm further out along the side's direction, on the same panel: a drag's ruler */
  outward: Point2
  /** What the label reads: the wall's width, its height, or a bent top panel's own length */
  measure: 'wide' | 'tall' | 'long'
  /** That bent top panel's length from its seam, cm */
  lengthCm: number
}

/**
 * Where a side's handle sits and which way it pulls (ADR-020); null for a side
 * with no edge. A drag passes the handle it started on as `pinned`, so the handle
 * stays on that edge even when another edge of the side grows longer
 */
export function sideHandle(tree: FaceTree, side: WallSide, pinned?: Pick<SideHandle, 'faceId' | 'edgeIndex'>): SideHandle | null {
  const faces = listFaces(tree)
  const frames = sheetFramesOf(tree, faces)
  const sheet = new Map(faces.map((face) => [face.id, face.outline.map((p) => pointToParent(frames.get(face.id)!, p))]))
  const moved = movedEdges(faces, sheet, side)
  const edges = faces.flatMap((face) => [...moved.get(face.id)!].map((i) => ({ face, i, edge: edgeOf(face.outline, i) })))
  if (edges.length === 0) return null

  const length = ([a, b]: [Point2, Point2]) => Math.hypot(b[0] - a[0], b[1] - a[1])
  const kept = pinned && edges.find(({ face, i }) => face.id === pinned.faceId && i === pinned.edgeIndex)
  const { face, i: edgeIndex, edge } = kept || edges.reduce((best, next) => (length(next.edge) > length(best.edge) + EPSILON ? next : best))
  const frame = frames.get(face.id)!
  const [ax, ay] = AXIS[side]
  /* The side's direction on the flat sheet, turned into this panel's own axes */
  const along: Point2 = [ax * frame.u[0] + ay * frame.u[1], ax * frame.v[0] + ay * frame.v[1]]
  const at: Point2 = [round((edge[0][0] + edge[1][0]) / 2), round((edge[0][1] + edge[1][1]) / 2)]
  const bent = side === 'top' && face.parentId !== null && face.angle !== 0
  const vs = face.outline.map(([, v]) => v)
  return {
    faceId: face.id,
    edgeIndex,
    at,
    edge,
    outward: [round(at[0] + along[0] * 100), round(at[1] + along[1] * 100)],
    measure: side === 'top' ? (bent ? 'long' : 'tall') : 'wide',
    lengthCm: round(Math.max(...vs) - Math.min(...vs)),
  }
}

const isShaped = (face: WallFace) => Boolean(face.shape && (face.shape.depth !== 0 || face.shape.taper !== 1 || face.shape.tilt !== 0))

/**
 * Whether the move changes a shaped panel that has holds on its front or its
 * sides: its front is laid out from the outline, so it would shift under them
 */
function shapedPanelsCarryingHolds(tree: FaceTree, changed: WallFace[], holds: Hold[]): boolean {
  const shaped = new Set(changed.filter(isShaped).map((face) => face.id))
  if (shaped.size === 0) return false
  const surfaces = resolveWallSurfaces(tree).byId
  return holds.some((hold) => hold.mount.kind === 'face' && shaped.has(surfaces[hold.mount.faceId]?.ownerId ?? ''))
}

/** Every changed shaped panel's shape still passes the checks its sliders use, on the moved panel (ADR-014) */
function shapesStillHold(tree: FaceTree, changed: WallFace[]): boolean {
  return changed.filter(isShaped).every((face) => validatePanelShape(tree, [], face.id, face.shape!).clear)
}

