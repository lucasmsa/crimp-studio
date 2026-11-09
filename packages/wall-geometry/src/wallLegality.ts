import type { FaceTree, PanelShape, Point2, WallFace } from './faceTree'
import { getFace, hingeSegment, isConvexCCW, MIN_FACE_SIZE, minWidthAcross, outlineCentroid, sheetUp } from './faceTree'
import type { FaceTransforms } from './faceTransform'
import { computeFaceTransforms, faceLocalToWorld } from './faceTransform'
import { polygonPrism, prismsIntersect } from './prism'
import type { ResolvedSurface, ResolvedWallSurfaces } from './resolvedSurfaces'
import { boxFront, MAX_SHAPE_DEPTH, panelShapeIsActive, panelShapeParametersAreValid } from './boxShape'
import { discFitsOutline, holdFitsSurface, resolveWallSurfaces, seatedFootprintRadius } from './resolvedSurfaces'
import type { HoldPlacement, WallSolid } from './wallSolids'
import { collectWallSolids, holdSolid } from './wallSolids'

/**
 * Air the wall insists on between two holds, in metres. Holds that merely fail
 * to overlap are unusable: a hand needs room between them, and the measured
 * boxes are coarse enough that touching boxes can mean touching plastic.
 */
export const BUILD_GAP = 0.01

/** How close the search gets to the true contact angle, in degrees */
export const ANGLE_PRECISION = 0.5

/** How close a blocked move gets to the true point of contact, in cm */
export const MOVE_PRECISION = 0.2

/**
 * Slack for plywood, in metres. Panels cut from one sheet meet exactly along
 * their seams, and exact face contact is indistinguishable from penetration to
 * a separating-axis test, so a millimetre of overlap does not count as one.
 */
const TOUCH_TOLERANCE = 0.001

/** A front edge shorter than this, in cm, has collapsed into a corner */
const MIN_FRONT_EDGE = 1

/** A seam endpoint this close to the floor plane, in metres, is standing on it */
const FLOOR_EPSILON = 1e-4

export interface SolidPair {
  a: WallSolid
  b: WallSolid
}

/**
 * How much air a particular pair needs.
 *
 * Only two holds. Anything involving plywood is tested for penetration alone,
 * because touching plywood is what a wall is: the panels are one folded sheet,
 * so a panel meets the panel across a seam from it and a hold is bolted flush
 * against a surface. Demanding air there makes a plain flat wall illegal.
 */
function gapFor(a: WallSolid, b: WallSolid): number {
  return a.kind === 'hold' && b.kind === 'hold' ? BUILD_GAP : -TOUCH_TOLERANCE
}

/**
 * A panel whose seam reaches the floor rests on it by construction, so the
 * floor cannot be what stops it. That is the root panel, whose seam is the
 * floor line, and anything hinged on a seam that comes down to the ground: an
 * arete stands there exactly as the root does. A panel above a horizontal seam
 * does not, and the floor does stop that one (ADR-010).
 */
function standsOnFloor(faces: FaceTree, transforms: FaceTransforms, faceId: string): boolean {
  const face = getFace(faces, faceId)
  const transform = transforms[faceId]
  const { from, to } = hingeSegment(face)

  return [from, to].some((u) => faceLocalToWorld(transform, u, 0).y < FLOOR_EPSILON)
}

/**
 * Whether two solids are allowed to touch.
 *
 * A parent and child share their hinge edge by construction, so testing them
 * would report contact at every angle. A hold is bolted to its own panel, and
 * holds are left out of the floor test: the floor is not drawn, so a hold dipping
 * below it clips nothing, and blocking placement along the bottom of the wall
 * would read as a bug.
 */
function pairIsExempt(
  faces: FaceTree,
  transforms: FaceTransforms,
  a: WallSolid,
  b: WallSolid,
  resolved: ResolvedWallSurfaces,
): boolean {
  /* A hold seated on a volume sits on it by design (ADR-018) */
  if (a.kind === 'hold' && b.kind === 'hold') return a.volumeId === b.id || b.volumeId === a.id

  if (a.kind === 'floor' || b.kind === 'floor') {
    const other = a.kind === 'floor' ? b : a
    const surface = resolved.byId[other.kind === 'hold' ? other.faceId! : other.id!]
    if (surface && panelShapeIsActive(faces.byId[surface.ownerId].shape)) {
      if (other.kind === 'hold') return false
      const front = surface.outline.map(([u, v]) => faceLocalToWorld(surface.transform, u, v))
      // Panels meeting the floor are cut flush through their backing, including
      // recess bottom panels and triangles meeting a floor joint at one corner.
      // Floating fronts get no exemption: their entire backing must clear it.
      return front.every((point) => point.y >= -FLOOR_EPSILON) &&
        front.some((point) => Math.abs(point.y) <= FLOOR_EPSILON)
    }
    if (other.kind === 'hold') return true
    return standsOnFloor(faces, transforms, other.id!)
  }

  if (a.kind === 'hold' || b.kind === 'hold') {
    const hold = a.kind === 'hold' ? a : b
    const panel = a.kind === 'hold' ? b : a
    /* A seated hold is not bolted to its volume's panel, so the plywood there stops it */
    return hold.faceId === panel.id && !hold.volumeId
  }

  const first = resolved.byId[a.id!]
  const second = resolved.byId[b.id!]
  if (!panelShapeIsActive(faces.byId[first.ownerId].shape) && !panelShapeIsActive(faces.byId[second.ownerId].shape)) {
    return first.parentId === second.id || second.parentId === first.id
  }
  const shared = sharedBoundary(a, b)
  if (!shared.point && !shared.edge) return false
  const plates = prismsIntersect(panelInterior(first), panelInterior(second), 0)
  if (first.ownerId === second.ownerId) {
    // One box is built as a unit, so its own sheets meet along their joints and
    // only a fold that brings one surface across another counts.
    const normalDot = a.solid.normal.dot(b.solid.normal)
    return (shared.edge && Math.abs(normalDot) < 1 - 1e-7) || !plates
  }
  // A box and the panel beside it may meet at their joint, and their frames may
  // meet behind the wall, but neither climbing surface may pass into the
  // other's plywood (ADR-021).
  return !plates &&
    !prismsIntersect(panelInterior(first), b.solid, -TOUCH_TOLERANCE) &&
    !prismsIntersect(panelInterior(second), a.solid, -TOUCH_TOLERANCE)
}

/** Every pair of solids that is closer than the build gap allows */
export function findWallOverlaps(faces: FaceTree, holds: HoldPlacement[]): SolidPair[] {
  const transforms = computeFaceTransforms(faces)
  const resolved = resolveWallSurfaces(faces, transforms)
  const solids = collectWallSolids(faces, holds, transforms)
  const overlaps: SolidPair[] = []

  for (let i = 0; i < solids.length; i++) {
    for (let j = i + 1; j < solids.length; j++) {
      const a = solids[i]
      const b = solids[j]
      if (pairIsExempt(faces, transforms, a, b, resolved)) continue
      if (prismsIntersect(a.solid, b.solid, gapFor(a, b))) overlaps.push({ a, b })
    }
  }

  return overlaps
}

export function wallIsClear(faces: FaceTree, holds: HoldPlacement[]): boolean {
  return findWallOverlaps(faces, holds).length === 0
}

/** Whether a face could sit at an angle at all, for a control that offers it */
export function faceAngleIsClear(
  faces: FaceTree,
  holds: HoldPlacement[],
  faceId: string,
  angle: number,
): boolean {
  return wallIsClear(withFaceAngle(faces, faceId, angle), holds)
}

export interface AngleLimit {
  /** The angle that can actually be committed */
  angle: number
  /** True when the wall stopped the requested angle short */
  clamped: boolean
  /** Holds that stood in the way, so the editor can point at them */
  blockingHoldIds: string[]
}

interface AngleSearch {
  faces: FaceTree
  holds: HoldPlacement[]
  faceId: string
  /** The angle currently committed for this face, which is legal */
  from: number
  /** The angle asked for */
  to: number
}

/**
 * The angle a panel can actually reach on its way to the one asked for.
 *
 * A face's angle moves everything hinged above it, so legality is a question
 * about the whole wall rather than one panel: each candidate rebuilds the tree
 * and tests every pair. Bisecting between the committed angle and the requested
 * one lands within half a degree in a handful of tests, whatever the geometry,
 * which is why this is not a closed-form limit per pair of panels.
 *
 * `from` is assumed legal, which the caller guarantees by only ever committing
 * angles that came out of here.
 */
export function findLegalFaceAngle({ faces, holds, faceId, from, to }: AngleSearch): AngleLimit {
  const at = (angle: number) => withFaceAngle(faces, faceId, angle)

  const requested = findWallOverlaps(at(to), holds)
  if (requested.length === 0) return { angle: to, clamped: false, blockingHoldIds: [] }

  const blockingHoldIds = holdsInvolvedIn(requested)

  let legal = from
  let illegal = to
  while (Math.abs(illegal - legal) > ANGLE_PRECISION) {
    const midpoint = (legal + illegal) / 2
    if (wallIsClear(at(midpoint), holds)) legal = midpoint
    else illegal = midpoint
  }

  return { angle: roundToPrecision(legal), clamped: true, blockingHoldIds }
}

/** Whether a hold can sit where it is being put */
export function holdPlacementIsClear(
  faces: FaceTree,
  holds: HoldPlacement[],
  candidate: HoldPlacement,
): boolean {
  const fits = fitTest(faces, holds, candidate.id)
  return fits(candidate)
}

/** What a hold is up against where it is being held */
export interface HoldObstruction {
  /** Nothing is in the way: this is a spot the hold could be let go in */
  clear: boolean
  /** The holds it sits on top of, so an editor can point at them as well */
  holdIds: string[]
}

/**
 * What stands in the way of a hold at a candidate position.
 *
 * The same test as `holdPlacementIsClear`, answering with the names rather than
 * a yes or no: a drag that follows the pointer has to say what it is sitting on
 * while it sits there, instead of refusing to go (ADR-007).
 */
export function findHoldObstruction(
  faces: FaceTree,
  holds: HoldPlacement[],
  candidate: HoldPlacement,
): HoldObstruction {
  const transforms = computeFaceTransforms(faces)
  const resolved = resolveWallSurfaces(faces, transforms)
  const others = collectWallSolids(faces, holds.filter((hold) => hold.id !== candidate.id), transforms)
  return obstructionAmong(faces, transforms, resolved, candidate, others)
}

/**
 * `findHoldObstruction` for several holds of one wall at once, such as a group
 * being carried. Face transforms, surfaces and every solid are built once and
 * shared, rather than once per held hold: k held holds on a wall of n cost
 * about n prisms instead of k x n (performance audit 8). `holds` already places
 * each candidate where it is being held.
 *
 * `collisionsOnly` leaves out whether each candidate lies on what it is bolted
 * to: a hold carried by its volume keeps its seat on the facet whatever the
 * volume does, so only what it runs into can change (ADR-018).
 */
export function findHoldObstructions(
  faces: FaceTree,
  holds: HoldPlacement[],
  candidateIds: string[],
  { collisionsOnly = false }: { collisionsOnly?: boolean } = {},
): Map<string, HoldObstruction> {
  const transforms = computeFaceTransforms(faces)
  const resolved = resolveWallSurfaces(faces, transforms)
  const solids = collectWallSolids(faces, holds, transforms)
  const byId = new Map(holds.map((hold) => [hold.id, hold]))
  const result = new Map<string, HoldObstruction>()

  for (const id of candidateIds) {
    const candidate = byId.get(id)
    if (!candidate) continue
    const others = solids.filter((solid) => !(solid.kind === 'hold' && solid.id === id))
    result.set(id, obstructionAmong(faces, transforms, resolved, candidate, others, !collisionsOnly))
  }

  return result
}

function obstructionAmong(
  faces: FaceTree,
  transforms: FaceTransforms,
  resolved: ResolvedWallSurfaces,
  candidate: HoldPlacement,
  others: WallSolid[],
  checkFit = true,
): HoldObstruction {
  const transform = resolved.transforms[candidate.faceId]
  const surface = resolved.byId[candidate.faceId]
  if (!transform || !surface) return { clear: false, holdIds: [] }
  if (checkFit && !holdFitsUnder(surface, candidate)) return { clear: false, holdIds: [] }

  const solid = holdSolid(candidate, transform)
  const holdIds: string[] = []
  let clear = true

  for (const other of others) {
    if (pairIsExempt(faces, transforms, solid, other, resolved)) continue
    if (!prismsIntersect(solid.solid, other.solid, gapFor(solid, other))) continue

    clear = false
    if (other.kind === 'hold' && other.id) holdIds.push(other.id)
  }

  return { clear, holdIds }
}

/** Where a hold is, in the frame of the panel it is bolted to */
export interface HoldPosition {
  faceId: string
  u: number
  v: number
}

interface MoveSearch {
  faces: FaceTree
  holds: HoldPlacement[]
  /** Where the hold sits now, which is legal */
  from: HoldPlacement
  /** Where it is being asked to go, already inside the bounds of its face */
  to: HoldPlacement
}

/**
 * The position a hold can actually reach on its way to the one asked for.
 *
 * A drag commits every frame, so a hold that cannot have the spot under the
 * pointer has to do something better than stop where it last fitted: it goes as
 * far as it can and slides along whatever is in the way. Resolving one axis at a
 * time is what produces the slide, and the two orders answer different questions:
 * across first keeps the sideways travel and gives up the climb, up first does
 * the opposite. Whichever lands nearer the pointer wins, so a hold pushed up
 * under a neighbour stops under it rather than stepping aside.
 *
 * `from` is assumed legal, which the caller guarantees by only ever committing
 * positions that came out of here.
 */
export function findLegalHoldMove({ faces, holds, from, to }: MoveSearch): HoldPosition {
  const fits = fitTest(faces, holds, from.id)
  if (fits(to)) return positionOf(to)

  /* u and v measure different plywood on each panel, so there is nothing to
     slide along across a seam: the hold either lands on the new panel or stays */
  if (to.faceId !== from.faceId) return positionOf(from)

  const acrossFirst = slide(fits, from, to, ['u', 'v'])
  const upFirst = slide(fits, from, to, ['v', 'u'])

  return distanceTo(to, acrossFirst) <= distanceTo(to, upFirst) ? acrossFirst : upFirst
}

/**
 * Whether a candidate position for one hold clears everything else on the wall.
 *
 * The transforms and the other solids are built once and reused, since a single
 * blocked move asks this a few dozen times while it bisects.
 */
/** Whether a hold's footprint lies on what it is bolted to: its panel, or its facet's flat part */
function holdFitsUnder(surface: ResolvedSurface, hold: HoldPlacement): boolean {
  if (!hold.seat) return holdFitsSurface(surface, hold)
  return discFitsOutline(hold.seat.polygon, hold.u, hold.v, seatedFootprintRadius(hold.collisionBox ?? { halfW: 15, halfH: 15 }))
}

function fitTest(
  faces: FaceTree,
  holds: HoldPlacement[],
  movingId: string,
): (candidate: HoldPlacement) => boolean {
  const transforms = computeFaceTransforms(faces)
  const resolved = resolveWallSurfaces(faces, transforms)
  const obstacles = collectWallSolids(
    faces,
    holds.filter((hold) => hold.id !== movingId),
    transforms,
  )

  return (candidate) => {
    const transform = resolved.transforms[candidate.faceId]
    const surface = resolved.byId[candidate.faceId]
    if (!transform || !surface || !holdFitsUnder(surface, candidate)) return false

    const solid = holdSolid(candidate, transform)

    return obstacles.every(
      (other) =>
        pairIsExempt(faces, transforms, solid, other, resolved) ||
        !prismsIntersect(solid.solid, other.solid, gapFor(solid, other)),
    )
  }
}

type MoveAxis = 'u' | 'v'

/** One axis then the other, each going as far as the wall lets it */
function slide(
  fits: (candidate: HoldPlacement) => boolean,
  from: HoldPlacement,
  to: HoldPlacement,
  order: readonly [MoveAxis, MoveAxis],
): HoldPosition {
  let at = from

  for (const axis of order) {
    at = { ...at, [axis]: reachAlong(fits, at, axis, to[axis]) }
  }

  return positionOf(at)
}

/**
 * How far along one axis a hold gets before something stops it.
 *
 * Bisecting between where it is and where it is going lands within a couple of
 * millimetres of contact in a dozen tests, whatever is in the way, which is why
 * this is not a closed-form distance per pair of boxes.
 */
function reachAlong(
  fits: (candidate: HoldPlacement) => boolean,
  at: HoldPlacement,
  axis: MoveAxis,
  target: number,
): number {
  const fitsAt = (value: number) => fits({ ...at, [axis]: value })
  if (fitsAt(target)) return target

  let legal = at[axis]
  let blocked = target
  while (Math.abs(blocked - legal) > MOVE_PRECISION) {
    const midpoint = (legal + blocked) / 2
    if (fitsAt(midpoint)) legal = midpoint
    else blocked = midpoint
  }

  return legal
}

function distanceTo(to: HoldPlacement, reached: HoldPosition): number {
  return Math.hypot(to.u - reached.u, to.v - reached.v)
}

function positionOf({ faceId, u, v }: HoldPlacement): HoldPosition {
  return { faceId, u, v }
}

/** The tree as it would be with one face at a different angle */
function withFaceAngle(faces: FaceTree, faceId: string, angle: number): FaceTree {
  return {
    rootId: faces.rootId,
    byId: { ...faces.byId, [faceId]: { ...getFace(faces, faceId), angle } },
  }
}

function holdsInvolvedIn(overlaps: SolidPair[]): string[] {
  const ids = new Set<string>()

  for (const { a, b } of overlaps) {
    if (a.kind === 'hold' && a.id) ids.add(a.id)
    if (b.kind === 'hold' && b.id) ids.add(b.id)
  }

  return [...ids]
}

/* Rounding can only take the angle further from contact, never past it */
function roundToPrecision(angle: number): number {
  const rounded = Math.round(angle / ANGLE_PRECISION) * ANGLE_PRECISION
  return Math.abs(rounded) > Math.abs(angle) ? angle : rounded
}

/** Actual boundary contact, including a seam shorter than its neighbouring edge. */
function sharedBoundary(a: WallSolid, b: WallSolid): { point: boolean; edge: boolean } {
  const first = a.solid.vertices.slice(0, a.solid.vertices.length / 2)
  const second = b.solid.vertices.slice(0, b.solid.vertices.length / 2)
  let point = false
  let edge = false
  first.forEach((from, i) => {
    const direction = first[(i + 1) % first.length].clone().sub(from)
    const length = direction.length()
    direction.divideScalar(length)
    second.forEach((start, j) => {
      const end = second[(j + 1) % second.length]
      const segment = end.clone().sub(start)
      const offset = start.clone().sub(from)
      const along = offset.dot(direction)
      const endAlong = end.clone().sub(from).dot(direction)
      const onLine = offset.clone().cross(direction).lengthSq() < 1e-12
      if (onLine && along >= -1e-6 && along <= length + 1e-6) point = true
      const reverseAlong = from.clone().sub(start).dot(segment) / segment.lengthSq()
      if (reverseAlong >= 0 && reverseAlong <= 1 && start.clone().addScaledVector(segment, reverseAlong).distanceToSquared(from) < 1e-12) point = true
      if (onLine && segment.clone().cross(direction).lengthSq() < 1e-12 &&
          Math.min(length, Math.max(along, endAlong)) - Math.max(0, Math.min(along, endAlong)) > 1e-6) edge = true
    })
  })
  return { point, edge }
}

export interface PanelShapeValidation {
  clear: boolean
  reason: 'off-surface' | 'overlap' | 'floor' | 'degenerate' | 'too-deep' | 'small-front' | 'occupied-side' | null
  blockingHoldIds: string[]
  blockingFaceIds: string[]
}

/** Validate the requested shape as a whole; never move holds to make it fit. */
export function validatePanelShape(
  tree: FaceTree,
  holds: HoldPlacement[],
  faceId: string,
  shape: PanelShape,
): PanelShapeValidation {
  const reject = (reason: PanelShapeValidation['reason'], blockingHoldIds: string[] = [], blockingFaceIds: string[] = []): PanelShapeValidation =>
    ({ clear: false, reason, blockingHoldIds, blockingFaceIds })
  const face = tree.byId[faceId]
  if (!face || !panelShapeParametersAreValid(shape)) {
    return reject('degenerate')
  }
  const unbuildable = panelShapeIsActive(shape) ? boxRefusal(face, sheetUp(tree, faceId), shape) : null
  if (unbuildable) return reject(unbuildable)
  const candidate = { ...tree, byId: { ...tree.byId, [faceId]: { ...face, shape } } }
  const before = resolveWallSurfaces(tree)
  const resolved = resolveWallSurfaces(candidate)
  if ((face.shape?.depth ?? 0) * shape.depth < 0) {
    const occupied = holds.filter((hold) => before.byId[hold.faceId]?.ownerId === faceId && before.byId[hold.faceId]?.kind === 'side')
    if (occupied.length) return reject('occupied-side', occupied.map((hold) => hold.id))
  }
  const missing = holds.filter((hold) => !resolved.byId[hold.faceId])
  if (missing.length) return reject('occupied-side', missing.map((hold) => hold.id))
  const offSurface = holds.filter((hold) => {
    const surface = resolved.byId[hold.faceId]
    return surface.ownerId === faceId && !holdFitsSurface(surface, hold)
  })
  if (offSurface.length) return reject('off-surface', offSurface.map((hold) => hold.id))

  // A front that passes through its original sheet creates inside-out side
  // panels. A recess must stay behind the sheet; a prow must stay in front.
  if (Math.abs(shape.depth) >= 1e-6) {
    const structural = computeFaceTransforms(tree)[faceId]
    const inverse = structural.quaternion.clone().invert()
    const front = resolved.byId[faceId]
    const crossed = front.outline.some(([u, v]) => {
      const z = faceLocalToWorld(front.transform, u, v).sub(structural.position).applyQuaternion(inverse).z
      return z * Math.sign(shape.depth) <= 1e-6
    })
    if (crossed) return reject('overlap', [], [faceId])
  }

  const overlaps = findWallOverlaps(candidate, holds).filter(({ a, b }) =>
    [a, b].some((solid) => {
      const surfaceId = solid.kind === 'hold' ? solid.faceId : solid.id
      return surfaceId && (resolved.byId[surfaceId]?.ownerId === faceId || before.byId[surfaceId]?.ownerId === faceId)
    }),
  )
  if (overlaps.length) {
    const panels = new Set<string>()
    overlaps.forEach(({ a, b }) => [a, b].forEach((solid) => {
      if (solid.kind === 'panel' && solid.id) panels.add(solid.id)
    }))
    return reject(overlaps.some(({ a, b }) => a.kind === 'floor' || b.kind === 'floor') ? 'floor' : 'overlap', holdsInvolvedIn(overlaps), [...panels])
  }
  return { clear: true, reason: null, blockingHoldIds: [], blockingFaceIds: [] }
}

/** Shrink only joint tests, so shared corners do not become plywood collisions. */
function panelInterior(surface: ResolvedSurface) {
  const [cu, cv] = outlineCentroid(surface.outline)
  const radius = Math.max(...surface.outline.map(([u, v]) => Math.hypot(u - cu, v - cv)))
  const scale = Math.max(0, 1 - 0.01 / radius)
  return polygonPrism(surface.outline.map(([u, v]) => [cu + (u - cu) * scale, cv + (v - cv) * scale]), 1e-6, surface.transform)
}

/**
 * Why a builder could not cut this box, or null when they could: every edge of
 * the opening keeps a side that meets the front along a real edge running the
 * same way, the front hinges on its lowest edge, no part of it sits further
 * off the sheet than a frame is deep, and a leaning box leaves a front at
 * least a climbing panel across (ADR-021, ADR-023).
 */
function boxRefusal(face: WallFace, up: Point2, shape: PanelShape): 'degenerate' | 'too-deep' | 'small-front' | null {
  const box = boxFront(face.outline, up, shape)
  /* A lean that insets an opening past its own middle turns the front inside out */
  if (!box || !isConvexCCW(box.outline)) return (shape.lean ?? 0) > 0 ? 'small-front' : 'degenerate'
  const keepsEveryEdge = face.outline.every(([au, av], edge) => {
    const [bu, bv] = face.outline[(edge + 1) % face.outline.length]
    const [fu, fv] = box.outline[edge]
    const [gu, gv] = box.outline[(edge + 1) % box.outline.length]
    const dot = (bu - au) * (gu - fu) + (bv - av) * (gv - fv)
    return Math.hypot(gu - fu, gv - fv) >= MIN_FRONT_EDGE && dot > 0
  })
  const hingeIsLowest = box.corners.every((corner) => corner.x * up[0] + corner.y * up[1] >= box.hingeHeight - 1e-6)
  if (!keepsEveryEdge || !hingeIsLowest) return 'degenerate'
  /* A corner through the sheet is an overlap, reported below */
  if (box.corners.some((corner) => corner.z * Math.sign(shape.depth) > MAX_SHAPE_DEPTH + 1e-6)) return 'too-deep'
  return minWidthAcross(box.outline) < MIN_FACE_SIZE - 1e-6 ? 'small-front' : null
}
