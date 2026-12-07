import { create } from 'zustand'
import { temporal } from 'zundo'
import { colors } from '@/lib/colors'
import { historyEquality, type LastEdit } from './utils/historyEquality'
import { sharedHoldType } from './utils/sharedHoldType'
import { lookOf, PLAIN_LOOK, sameLook, wearing, withChalk, withColor, withFinish, type HoldLook } from './utils/holdLook'
import { planFittedFacetPlacement, planHoldPlacement, seatedCandidate } from './utils/holdPlacement'
import { planSwap } from './utils/volumeSwap'
import { planResize, snappedSize, steppedSize, type ResizePlan } from './utils/holdResize'
import {
  atHeldPosition,
  carriedObstruction,
  carriedObstructions,
  collisionPlacements,
  heldWhereItIs,
  holdsMountedOn,
  homeFaceId,
  onFace,
  placementOf,
  wallPlacements,
  withoutOrphanedMounts,
} from './utils/holdMounts'
import { prunedProblems } from './utils/problems'
import { inFamily, volumeFamilyOf, type VolumeFamily } from '@/pages/editor/config/volumeFamilies'
import { faceBendIsLocked, faceStructureIsLocked } from './utils/faceStructureIsLocked'
import {
  getFamilyVariants,
  getModelVariant,
  pickModelVariant,
} from '@/pages/editor/components/WallCanvas3D/utils/holdModels'
import { measureHoldFootprint } from '@/pages/editor/components/WallCanvas3D/utils/holdFootprint'
import { DEFAULT_HOLD_SIZE } from '@/pages/editor/components/WallCanvas3D/config/holdGeometryConfig'
import {
  holdChangesFit,
  refitHold,
  rotatedHold,
  withChangedHolds,
} from '@/pages/editor/components/WallCanvas3D/utils/holdRefit'
import { clampHoldToBolt, wholeNutsToward } from '@/pages/editor/components/WallCanvas3D/utils/holdBounds'
import type { FaceTree, HoldHull, HoldMount, PanelShape, PanelShapeValidation, Point2 } from '@crimp-studio/wall-geometry'
import {
  CM_TO_M,
  createRootFaceTree,
  faceMount,
  findLegalFaceAngle,
  findWallOverlaps,
  findHoldObstruction,
  findHoldObstructions,
  findLegalHoldMove,
  getFace,
  holdPlacementIsClear,
  holdFitsSurface,
  mountedFaceId,
  resolveWallSurfaces,
  validatePanelShape,
} from '@crimp-studio/wall-geometry'
import type { CutRefusal, Seam } from '@/pages/editor/components/WallCanvas3D/utils/faceCut'
import { normalizedWall, resizeWallSide, type WallResize, type WallResizeRefusal, type WallSide } from '@/pages/editor/components/WallCanvas3D/utils/wallResize'
import {
  canCutAlong,
  canTrimAlong,
  cutFaceAlong,
  mergeFaceIntoParent,
  seamAngleDeg,
  seamThrough,
  trimFaceAlong,
  trimPreview,
} from '@/pages/editor/components/WallCanvas3D/utils/faceCut'
import { snapSeamAnchor, snapSeamToward } from '@/pages/editor/components/WallCanvas3D/utils/seamSnap'
import {
  clampFaceAngle,
  getAngleLimits,
} from '@/pages/editor/components/WallCanvas3D/config/faceAngleConfig'

export type HoldType = 'jug' | 'crimp' | 'sloper' | 'pinch' | 'pocket' | 'volume'

/** A hold's surface, apart from its colour and shape (ADR-015) */
export const HOLD_FINISHES = ['plain', 'dualtex', 'wood'] as const

export type HoldFinish = (typeof HOLD_FINISHES)[number]

export interface CollisionBox {
  halfW: number  // half-width in cm (u extent)
  halfH: number  // half-height in cm (v extent)
  depth: number  // how far the hold stands off the panel, cm
  /** A volume collides as its hull rather than this box (ADR-018) */
  hull?: HoldHull
  /** How far the outline reaches from the bolt, cm; on a volume facet the hold takes up this disc (ADR-019) */
  reach?: number
}

export interface Hold {
  id: string
  type: HoldType
  /**
   * A resolved front or side surface, whose seams its footprint never crosses,
   * or a flat facet of a volume on one (ADR-018)
   */
  mount: HoldMount
  u: number       // cm from the face's frame origin, or from the facet's centre
  v: number
  rotation?: number
  size: number
  color?: string   // optional per-hold color override; a wood tone when the finish is wood
  /** Absent means plain */
  finish?: HoldFinish
  /** Chalk and rubber marks over the finish. Absent means clean */
  chalk?: boolean
  /** GLB model variant for this hold; undefined = procedural geometry */
  variant?: string
  /** XY bounding box measured from actual geometry, set by Hold3D after mount */
  collisionBox?: CollisionBox
}

/**
 * A hold being carried by the pointer.
 *
 * The wall does not move until the drag lands, so what the store holds is a
 * wall that can be built even while one is being waved over a neighbour
 * (ADR-007, amended). This is what the renderer draws instead of the hold.
 */
export interface HeldHold {
  id: string
  /** The panel it is over, or for one over a volume facet the panel that volume is on */
  faceId: string
  /** cm on the panel, or on the facet from its middle */
  u: number
  v: number
  /** Over a volume's facet: where it would be bolted if let go (ADR-018) */
  seat?: HeldSeat
  /** The smaller size it shows and lands at on a facet too small for it (ADR-019) */
  size?: number
  collisionBox?: CollisionBox
  /** Nothing is in the way, so letting go here would land it */
  clear: boolean
  /** The holds it is sitting on, which say so along with it */
  blockedHoldIds: string[]
}

/**
 * A hold being resized by a handle, before the drag lands (ADR-019). The wall
 * does not change until it does, so this is what the renderer draws instead.
 */
export interface HeldResize {
  id: string
  /** The step size the handle is at */
  size: number
  /** The hold at that size and, for a volume, its holds carried along, as drawn */
  holds: Hold[]
  /** Letting go here would keep it */
  clear: boolean
  /** What it would run into */
  blockedHoldIds: string[]
  /** Holds bolted to a resized volume that would come off on release */
  droppingHoldIds: string[]
}

/** What a resize key did, so the editor can say why when it did not */
export type ResizeOutcome =
  | { kind: 'resized'; dropped: number }
  | { kind: 'noRoom'; count: number }
  | { kind: 'atLimit'; grow: boolean }
  | { kind: 'none' }

export interface HeldSeat {
  volumeId: string
  facet: number
}

export interface Wall {
  id: string
  name: string
  /** Plywood width in cm. Bending preserves this, so it is not the world width */
  width: number
  /** Plywood height in cm, likewise unchanged by bending */
  height: number
  /** Flat faces hinged into a profile; one root face means a flat wall */
  faces: FaceTree
  holds: Hold[]
  /** Problems set on this wall's holds; a hold can sit in any number of them (ADR-026) */
  problems: Problem[]
}

/** A hold's part in a problem: where it starts (with how many hands), a hand or foot hold, or the top */
export interface ProblemHold {
  holdId: string
  role: 'start' | 'hand' | 'foot' | 'top'
  /** Start holds only: one or two hands start here, marked with as many tape strips */
  hands?: 1 | 2
}

/** A boulder problem on the wall's own holds. Paint stays the holds'; showing it lights them in `color` */
export interface Problem {
  id: string
  name: string
  color: string
  /** The generator's seed, so the same wall and grade set the same problem */
  seed: number
  /** Internal grade number, shown as V-scale or Font */
  grade: number
  holds: ProblemHold[]
}

/** What a click on the canvas is aiming at: placing holds, or shaping, cutting, trimming panels */
export type EditorMode = 'holds' | 'select' | 'shape' | 'blade' | 'trim'

export type SeamTool = 'blade' | 'trim'

/**
 * A seam being drawn on a panel. The wall does not change until the release,
 * so this is what the renderer draws in the meantime: the line, whether it can
 * be cut there, and everything a trim would take away (ADR-011).
 */
export interface DrawnSeam {
  tool: SeamTool
  faceId: string
  /** Where the panel was pressed, in its frame */
  anchor: Point2
  /** Border to border through the anchor and the cursor; null until the cursor has moved */
  seam: Seam | null
  /** How the seam runs on the plywood: 0 level, 90 upright */
  angleDeg: number
  clear: boolean
  reason?: CutRefusal
  /** Holds the seam passes through */
  blockedHoldIds: string[]
  /** Blade only: panels whose hinge the seam would split */
  blockedFaceIds: string[]
  /** Trim only: the piece that would go, in the face's frame */
  offcut: Point2[] | null
  /** Trim only: holds that would go with the offcut */
  leavingHoldIds: string[]
  /** Trim only: panels hinged on the offcut, and everything hinged on those */
  leavingFaceIds: string[]
}

export interface CameraRequest {
  kind: 'frameWall' | 'aimAtPanel' | 'shift'
  id: number
  /** For a shift: how far everything just moved in the scene, metres, for the camera to move with it */
  offset?: [number, number, number]
}

/** A side of the wall being dragged, drawn where it would land until the drag does (ADR-020) */
export type HeldWallResize = WallResize & { side: WallSide; delta: number }

export type WallSideOutcome = { kind: 'resized'; dropped: number } | { kind: 'refused'; refusal: WallResizeRefusal }

export interface ShapePreview extends PanelShapeValidation {
  faceId: string
  shape: PanelShape
  gestureId: string
}

/** Plywood a trim took off, still drawn while it falls away */
export interface LeavingPanel {
  id: string
  /** The panel it was cut from; the outline and seam are in that panel's frame */
  faceId: string
  outline: Point2[]
  seam: Seam
  holds: Hold[]
  color: string
}

export interface WallState {
  wall: Wall
  editorMode: EditorMode
  selectedHoldIds: string[]
  /**
   * The hold the last tap placed, while it is the whole selection. Placing
   * selects the new hold so its card opens on it, and a selection that came
   * from placing does not stand between the next tap and the wall
   */
  placedHoldId: string | null
  /** The face being shaped; clicks inside it place holds */
  selectedFaceId: string | null
  /** A seam under the pointer, before the drag lands. Null when none is being drawn */
  drawnSeam: DrawnSeam | null
  shapePreview: ShapePreview | null
  /** The face a blade just made, so it can open and settle and its seam can flash */
  justCut: { faceId: string; at: number } | null
  /** Offcuts a trim took away, still drawn while they fall */
  leavingPanels: LeavingPanel[]
  /**
   * The latest ask to move the camera: frame the whole wall straight on, or
   * turn toward the selected panel. The id tells two asks of one kind apart
   */
  cameraRequest: CameraRequest | null
  selectedHoldType: HoldType
  /**
   * The model armed for each type, so switching type and back restores the pick
   * rather than resetting it. A type with no entry, or null, is on random: its
   * holds take the model their id hashes to (ADR-008)
   */
  variantByType: Partial<Record<HoldType, string | null>>
  /** The volume family the rail shows and the next volume is built in */
  volumeFamily: VolumeFamily
  /** Colour, finish and chalk the next hold is placed with; no colour means the type's own */
  armedLook: HoldLook
  /** Holds playing their pop-off exit animation; removed on animation rest */
  deletingHoldIds: string[]
  /** Holds that stopped the last bend, so the editor can point at them */
  blockingHoldIds: string[]
  /** Carried holds before the drag lands. Empty when none are moving. */
  heldHolds: HeldHold[]
  /** A hold a handle is resizing, before the drag lands. Null when none is */
  heldResize: HeldResize | null
  heldWallResize: HeldWallResize | null
  /**
   * Holds an undo or redo took off the wall, still drawn while they pop off.
   * The wall itself changed at once; these are what the renderer shows in the
   * meantime, so a step looks like a delete rather than a vanishing (ADR-012)
   */
  leavingHolds: Hold[]
  /**
   * The edit that produced this wall. Every edit writes it; a measurement or a
   * load leaves it alone, which is how history tells the two apart (ADR-012)
   */
  lastEdit: LastEdit | null
  /** The problem lit on the wall, if any. A view, so neither saved nor in history (ADR-026) */
  shownProblemId: string | null

  /** Places a hold at (u, v) on the given face */
  addHold: (faceId: string, u: number, v: number) => void
  /** Bolts the armed hold to a volume's facet, (u, v) cm from the facet's middle (ADR-018) */
  addHoldOnFacet: (volumeId: string, facet: number, u: number, v: number) => void
  setHoldColor: (id: string, color: string) => void
  setHoldsColor: (ids: string[], color: string) => void
  /** Records the box measured from the hold's geometry. Not an edit */
  /**
   * A hold's box as measured from its mesh. `measuredAt` is the size the mesh
   * was drawn at: a hold drawn at a size it does not have (a resize or a
   * shrink being shown) measures nothing the wall should keep
   */
  reportCollisionBox: (id: string, collisionBox: CollisionBox, measuredAt?: number) => void
  /**
   * Steps a hold toward a spot, sliding it along whatever is in the way rather
   * than passing through. Keyboard nudges only: a drag is carried and dropped
   */
  moveHold: (id: string, u: number, v: number, faceId?: string) => void
  /** Turns a hold, re-measuring its footprint and refusing if it no longer fits */
  /**
   * Grows (positive) or shrinks (negative) every named hold by whole steps
   * around its own middle, all or none (ADR-019); a volume's holds that no
   * longer fit come off with it
   */
  resizeHolds: (ids: string[], steps: number) => ResizeOutcome
  /** Shows a hold at the step size nearest `size` while a handle drags, without changing the wall */
  holdResize: (id: string, size: number) => void
  /** Keeps the size a handle drag shows if it fits, or puts the hold back */
  dropResize: () => void
  cancelResize: () => void
  /** Drags a side of the wall `delta` cm outward, in 5cm steps; the wall does not change until it lands (ADR-020) */
  holdWallResize: (side: WallSide, delta: number) => void
  dropWallResize: () => void
  cancelWallResize: () => void
  /** Moves a side by whole 5cm steps from the keyboard; a held key is one edit */
  nudgeWallSide: (side: WallSide, steps: number) => WallSideOutcome
  rotateHold: (id: string) => void
  /** Turns every hold on its own bolt, or none of them if any would no longer fit */
  rotateHolds: (ids: string[]) => void
  /** Starts the exit animation; HoldMesh calls removeHold when it rests */
  markHoldDeleting: (id: string) => void
  removeHold: (id: string) => void
  removeHolds: (ids: string[]) => void
  /** Removes every hold still popping off, at once, as one edit */
  flushPendingDeletes: () => void
  /** Holds a history step removed, to be drawn leaving. Any that came back are dropped */
  showLeaving: (holds: Hold[]) => void
  /** A leaving hold has finished popping off */
  dismissLeaving: (id: string) => void
  selectHold: (id: string | null) => void
  selectHolds: (ids: string[]) => void
  setEditorMode: (mode: EditorMode) => void
  requestCamera: (kind: CameraRequest['kind']) => void
  selectFace: (faceId: string | null) => void
  /** Starts drawing a seam where a panel was pressed. The wall does not change yet */
  beginSeam: (tool: SeamTool, faceId: string, anchor: Point2) => void
  /** Aims the seam through the anchor and the cursor, saying whether it can be cut there */
  aimSeam: (point: Point2) => void
  /** Lets go: a clear seam is cut or trimmed, anything else springs back */
  releaseSeam: () => void
  cancelSeam: () => void
  /** Starts a shape preview; edits sharing a gesture id are one undo step */
  beginShape: (faceId: string, gestureId?: string) => void
  previewShape: (shape: PanelShape) => void
  commitShape: () => void
  cancelShape: () => void
  /** An offcut has finished falling */
  dismissLeavingPanel: (id: string) => void
  /** Bends a panel about its seam, stopping where it meets whatever is in the way */
  setFaceAngle: (faceId: string, bendDeg: number, gestureId?: string) => void
  /** Merges a face back into its parent, undoing its cut */
  removeFace: (faceId: string) => void
  setSelectedHoldType: (type: HoldType) => void
  /** Arms a model for the current type; null puts that type back on random */
  setSelectedVariant: (variant: string | null) => void
  /** Retypes a hold, re-measuring it and refusing if the new shape does not fit */
  setHoldType: (id: string, type: HoldType) => void
  /** Retypes every hold not already of the type, or none if any would not fit */
  setHoldsType: (ids: string[], type: HoldType) => void
  /** Gives a hold another model of its own type, refusing if it does not fit */
  setHoldVariant: (id: string, variant: string) => void
  /** Gives every hold the model, or none if any would not fit */
  setHoldsVariant: (ids: string[], variant: string) => void
  /** Rolls a hold onto a different model of its type that fits where it sits */
  rollHoldVariant: (id: string) => void
  /** Rolls each hold onto its own different model in its family, or none if any has no other that fits */
  rollHoldsVariant: (ids: string[]) => void
  /** Arms a volume family; an armed shape follows into the new family */
  setVolumeFamily: (family: VolumeFamily) => void
  /** Rebuilds every selected volume in the family, each keeping its shape and footprint, as one edit */
  setHoldsFamily: (ids: string[], family: VolumeFamily) => void
  /** What the next hold is placed with. Not an edit */
  setArmedLook: (look: HoldLook) => void
  /** Gives every hold the finish as one edit. Wood brings a wood tone; leaving wood drops it */
  setHoldsFinish: (ids: string[], finish: HoldFinish) => void
  /** Chalks or cleans every hold as one edit */
  setHoldsChalk: (ids: string[], chalk: boolean) => void
  /** Paints one panel. Colour lives on the face, so neighbours keep theirs */
  setFaceColor: (faceId: string, color: string) => void
  /** Paints every panel front and every prow or recess side, as one edit */
  paintAllPanels: (color: string) => void
  /** Selects every hold that shares this hold's colour, which is how a problem reads */
  selectHoldsLike: (id: string) => void
  /** Stops pointing at the holds that blocked the last bend */
  clearBlockingHolds: () => void
  clearHolds: () => void
  /** Puts a whole wall in place of the current one, as loading a saved one does */
  replaceWall: (wall: Wall) => void
  /** Adds a problem, or replaces the one with its id, as one undo step */
  saveProblem: (problem: Problem) => void
  /**
   * Keeps a generated problem with the holds it adds on free T-nuts (ADR-027):
   * each bolted on through the same placement check as a placed hold, painted
   * the problem's colour, all with the problem as one undo step. Adds nothing and
   * returns false if any no longer fits
   */
  keepProblem: (problem: Problem, newHolds: Hold[]) => boolean
  removeProblem: (id: string) => void
  showProblem: (id: string | null) => void
  /** Carries a hold with the pointer. The wall itself does not move yet */
  holdHold: (id: string, u: number, v: number, faceId?: string) => void
  /** Carries a hold over a volume's facet, seated on it as it would be bolted there (ADR-018) */
  holdHoldOnFacet: (id: string, volumeId: string, facet: number, u: number, v: number) => void
  /** Lets go: the hold lands where it is if it fits, and goes home if it does not */
  dropHold: () => void
  /** Carries a whole group without clamping individual members; a member with a seat is over that volume facet (ADR-018) */
  holdGroup: (positions: GroupPosition[]) => void
  cancelHoldDrag: () => void
}

export type GroupPosition = Pick<HeldHold, 'id' | 'faceId' | 'u' | 'v' | 'seat'> & { onWall: boolean }

const createId = () => Math.random().toString(36).substring(2, 9)

/** A hold that has not reported its measured box yet seats as this much */
const FALLBACK_SEATED_BOX: CollisionBox = { halfW: 15, halfH: 15, depth: 10 }

/**
 * Where a hold carried over a volume's facet would be bolted: its ring kept on
 * the flat part, and too big for the face, the smaller size it shows and lands
 * at; it never grows back on its own (ADR-018, ADR-019)
 */
function seatOnFacet(wall: Pick<Wall, 'faces' | 'holds'>, hold: Hold, volumeId: string, facet: number, u: number, v: number) {
  const footprintAt = (size: number) =>
    size === hold.size ? hold.collisionBox ?? FALLBACK_SEATED_BOX : measureHoldFootprint(hold.type, hold.variant, size, hold.rotation)
  const fitted = planFittedFacetPlacement(wall, volumeId, facet, u, v, footprintAt, hold.size, hold.id)
  const candidate = fitted && seatedCandidate(wall.holds, volumeId, facet, u, v, fitted.collisionBox, hold.id)
  if (!fitted || !candidate) return null
  const shrunk = fitted.size !== hold.size ? { size: fitted.size, collisionBox: fitted.collisionBox } : {}
  return { candidate, shrunk }
}

const cleared = (ids: string[]) => (ids.length ? [] : ids)

const sameIds = (a: string[], b: string[]) => a.length === b.length && a.every((id, index) => id === b[index])

const samePoint = (a: Point2, b: Point2) => a[0] === b[0] && a[1] === b[1]

const sameSeam = (a: Seam, b: Seam) => samePoint(a.a, b.a) && samePoint(a.b, b.b)

function sameHeldPositions(held: HeldHold[], positions: GroupPosition[]): boolean {
  return held.length === positions.length && positions.every((position, index) =>
    held[index].id === position.id && held[index].faceId === position.faceId &&
    held[index].u === position.u && held[index].v === position.v &&
    held[index].seat?.volumeId === position.seat?.volumeId && held[index].seat?.facet === position.seat?.facet)
}
let editGesture = 0
const DEFAULT_SHAPE: PanelShape = { depth: 0, tilt: 0 }

/**
 * The model a hold of this type gets. The armed pick when there is one, and
 * otherwise the model the hold's own id hashes to, which is what spreads models
 * across placements while a type is on random.
 */
function armedVariant(
  state: Pick<WallState, 'variantByType' | 'volumeFamily'>,
  type: HoldType,
  holdId: string,
): string | undefined {
  const armed = state.variantByType[type]
  return armed && getModelVariant(type, armed) ? armed : pickModelVariant(holdId, type, state.volumeFamily)
}

/** Puts every named hold in a new look as one edit, leaving the wall alone when none changes */
function restyleHolds(
  state: WallState,
  ids: string[],
  restyle: (look: HoldLook) => HoldLook,
  key: string,
): Partial<WallState> {
  const targets = new Set(ids.filter((id) => !state.deletingHoldIds.includes(id)))
  const holds = state.wall.holds.map((hold) => {
    if (!targets.has(hold.id)) return hold
    /* Compared by the colour you see, so painting a hold its own default is no edit */
    const before = { ...lookOf(hold), color: hold.color ?? colors.holds[hold.type] }
    const after = restyle(lookOf(hold))
    return sameLook(before, { ...after, color: after.color ?? colors.holds[hold.type] }) ? hold : wearing(hold, after)
  })
  if (holds.every((hold, index) => hold === state.wall.holds[index])) return state
  return edit({ ...state.wall, holds }, key, `${key}:${++editGesture}`)
}

/** Every hold named in a list of overlapping pairs */
function holdsInOverlaps(overlaps: ReturnType<typeof findWallOverlaps>): string[] {
  const ids = new Set<string>()

  for (const { a, b } of overlaps) {
    if (a.kind === 'hold' && a.id) ids.add(a.id)
    if (b.kind === 'hold' && b.id) ids.add(b.id)
  }

  return [...ids]
}

/** The hold as it would be with a different type or model, re-measured and
    pulled back onto its face if the new box would hang off an edge */
function refitAs(
  state: WallState,
  hold: Hold,
  changes: { type?: HoldType; variant?: string },
): Hold {
  const type = changes.type ?? hold.type
  const variant = changes.variant ?? hold.variant
  const collisionBox = measureHoldFootprint(type, variant, hold.size, hold.rotation)

  return refitHold(state.wall.faces, hold, collisionBox, { type, variant })
}

/**
 * A wall change that is history. The key names the action and its target, so a
 * repeat of the same key within the window reads as one edit still going
 * (ADR-012). Every recording action returns through here; a write that does
 * not is a measurement or a load.
 *
 * It is also where a hold bolted to a volume leaves with it: whatever takes a
 * volume off the wall or turns it into something else, the holds on it go in
 * the same edit, so one undo brings them all back (ADR-018).
 */
/**
 * A placed hold joins the wall wearing the armed look and becomes the
 * selection, without arming its model, so a type on random stays on random
 * for the next tap
 */
function placing(state: WallState, hold: Hold): Pick<WallState, 'wall' | 'lastEdit' | 'selectedHoldIds' | 'selectedFaceId' | 'placedHoldId'> {
  return {
    ...edit({ ...state.wall, holds: [...state.wall.holds, wearing(hold, state.armedLook)] }, `addHold:${hold.id}`),
    selectedHoldIds: [hold.id],
    selectedFaceId: null,
    placedHoldId: hold.id,
  }
}

function edit(wall: Wall, key: string, gestureId?: string): Pick<WallState, 'wall' | 'lastEdit'> {
  const holds = withoutOrphanedMounts(wall.holds)
  const problems = prunedProblems(wall.problems, holds)
  const unchanged = holds === wall.holds && problems === wall.problems
  return { wall: unchanged ? wall : { ...wall, holds, problems }, lastEdit: { key, at: Date.now(), gestureId } }
}

/** The wall's sides move in steps this size, cm (ADR-020) */
const WALL_SIDE_STEP = 5

/**
 * A moved side as one edit: the sheet put back with its corner at the origin,
 * the holds it left off the plywood popping off, and the camera told how far
 * everything moved when the wall re-centred on its new size, so nothing jumps
 */
function wallResizing(state: WallState, plan: WallResize, key: string, gestureId?: string): Partial<WallState> {
  const normal = normalizedWall(plan)
  const dropped = new Set(plan.droppedHoldIds)
  const offset: [number, number, number] = [
    (plan.shift - (plan.width - state.wall.width) / 2) * CM_TO_M,
    ((state.wall.height - plan.height) / 2) * CM_TO_M,
    0,
  ]
  return {
    ...edit({ ...state.wall, faces: normal.tree, holds: normal.holds, width: plan.width, height: plan.height }, key, gestureId),
    selectedHoldIds: dropped.size ? state.selectedHoldIds.filter((id) => !dropped.has(id)) : state.selectedHoldIds,
    leavingHolds: dropped.size ? [...state.leavingHolds, ...normal.droppedHolds] : state.leavingHolds,
    cameraRequest: { kind: 'shift', offset, id: (state.cameraRequest?.id ?? 0) + 1 },
  }
}

/** A planned resize as one edit; the holds that come off a resized volume pop off as they go */
function resizing(state: WallState, plan: ResizePlan, key: string, gestureId?: string): Partial<WallState> {
  const dropped = new Set(plan.droppedHoldIds)
  return {
    ...edit({ ...state.wall, holds: plan.holds }, key, gestureId),
    selectedHoldIds: dropped.size ? state.selectedHoldIds.filter((id) => !dropped.has(id)) : state.selectedHoldIds,
    leavingHolds: dropped.size ? [...state.leavingHolds, ...plan.droppedHolds] : state.leavingHolds,
  }
}

/**
 * Changes holds' models together, the holds bolted to a swapped volume
 * re-seated on the new model or taken off as one edit (ADR-018), or leaves
 * the wall alone if any changed hold does not fit
 */
function commitSwap(state: WallState, changed: Hold[], key: string): Partial<WallState> {
  const plan = planSwap(state.wall.faces, state.wall.holds, changed)
  return plan.clear ? resizing(state, plan, key) : state
}

/** Puts changed holds back on the wall together, or leaves the wall alone if any does not fit */
function commitHolds(state: WallState, changed: Hold[], key: string): Partial<WallState> {
  if (changed.length === 0 || !holdChangesFit(state.wall.faces, state.wall.holds, changed)) return state
  return edit({ ...state.wall, holds: withChangedHolds(state.wall.holds, changed) }, key)
}

/** The selected holds still on the wall, in wall order */
function holdsNamed(state: WallState, ids: string[]): Hold[] {
  const targets = new Set(ids.filter((id) => !state.deletingHoldIds.includes(id)))
  return state.wall.holds.filter((hold) => targets.has(hold.id))
}

/** One history key per action and group, so a held key repeating it stays one edit */
function groupKey(action: string, holds: Hold[]): string {
  return `${action}:${holds.map((hold) => hold.id).join(',')}`
}

const WALL_WIDTH = 400
const WALL_HEIGHT = 500

/** A fresh sheet of plywood, which is what the editor opens on and what New Wall gives */
export function createDefaultWall(): Wall {
  return {
    id: createId(),
    name: 'My Wall',
    width: WALL_WIDTH,
    height: WALL_HEIGHT,
    faces: createRootFaceTree(WALL_WIDTH, WALL_HEIGHT, colors.wall.surface),
    holds: [],
    problems: [],
  }
}

export const useWallStore = create<WallState>()(
  temporal(
    (set, get) => ({
  wall: createDefaultWall(),
  editorMode: 'holds',
  selectedHoldIds: [],
  placedHoldId: null,
  /* The wall opens with nothing selected: controls come to a selection, so an
     editor that opens with a popover already up has nothing to show it about */
  selectedFaceId: null,
  drawnSeam: null,
  shapePreview: null,
  justCut: null,
  cameraRequest: null,
  leavingPanels: [],
  selectedHoldType: 'jug',
  variantByType: {},
  volumeFamily: 'plywood',
  armedLook: PLAIN_LOOK,
  deletingHoldIds: [],
  blockingHoldIds: [],
  heldHolds: [],
  heldResize: null,
  heldWallResize: null,
  leavingHolds: [],
  lastEdit: null,
  shownProblemId: null,

  addHold: (faceId, u, v) =>
    set((state) => {
      const type = state.selectedHoldType
      const size = DEFAULT_HOLD_SIZE
      const id = createId()
      const variant = armedVariant(state, type, id)
      const collisionBox = measureHoldFootprint(type, variant, size)

      /* Keeps the full extents on the face, not just the center point */
      const clamped = planHoldPlacement(state.wall, faceId, u, v, collisionBox, id)
      if (!clamped?.fits) return state

      return placing(state, { id, type, mount: faceMount(faceId), u: clamped.u, v: clamped.v, size, variant, collisionBox })
    }),

  addHoldOnFacet: (volumeId, facet, u, v) =>
    set((state) => {
      const type = state.selectedHoldType
      /* A volume never mounts on a volume: the tree stays face, volume, hold */
      if (type === 'volume') return state
      const id = createId()
      const variant = armedVariant(state, type, id)
      /* A face too small for the hold takes it smaller, as small as a third (ADR-019) */
      const planned = planFittedFacetPlacement(state.wall, volumeId, facet, u, v, (size) => measureHoldFootprint(type, variant, size), DEFAULT_HOLD_SIZE, id)
      if (!planned?.fits) return state

      const { size, collisionBox } = planned
      return placing(state, { id, type, mount: { kind: 'volume', volumeId, facet }, u: planned.u, v: planned.v, size, variant, collisionBox })
    }),

  setHoldColor: (id, color) => get().setHoldsColor([id], color),

  setHoldsColor: (ids, color) =>
    set((state) => restyleHolds(state, ids, (look) => withColor(look, color), 'setHoldsColor')),

  setHoldsFinish: (ids, finish) =>
    set((state) => restyleHolds(state, ids, (look) => withFinish(look, finish), 'setHoldsFinish')),

  setHoldsChalk: (ids, chalk) =>
    set((state) => restyleHolds(state, ids, (look) => withChalk(look, chalk), 'setHoldsChalk')),

  setArmedLook: (look) => set({ armedLook: look }),

  setVolumeFamily: (family) =>
    set((state) => {
      const armed = state.variantByType.volume
      return {
        volumeFamily: family,
        variantByType: armed ? { ...state.variantByType, volume: inFamily(armed, family) } : state.variantByType,
      }
    }),

  /* No room check is needed in principle, since every family builds a shape
     to the same box, but the change still goes through the same commit as any
     other model change so a mismatched model could never slip a clip in */
  setHoldsFamily: (ids, family) =>
    set((state) => {
      const holds = holdsNamed(state, ids).filter((hold) =>
        hold.type === 'volume' && hold.variant && volumeFamilyOf(hold.variant) !== family)
      const changed = holds.map((hold) => refitAs(state, hold, { variant: inFamily(hold.variant!, family) }))
      return commitSwap(state, changed, groupKey('setHoldsFamily', holds))
    }),

  reportCollisionBox: (id, collisionBox, measuredAt) =>
    set((state) => {
      /* A hold drawn leaving measures itself too, and has no wall to write to */
      const hold = state.wall.holds.find((h) => h.id === id)
      if (!hold || (measuredAt !== undefined && measuredAt !== hold.size)) return state
      const previous = hold.collisionBox
      if (previous && previous.halfW === collisionBox.halfW && previous.halfH === collisionBox.halfH &&
        previous.depth === collisionBox.depth && previous.hull === collisionBox.hull &&
        previous.reach === collisionBox.reach) return state

      return {
        wall: {
          ...state.wall,
          holds: state.wall.holds.map((h) => (h.id === id ? { ...h, collisionBox } : h)),
        },
      }
    }),

  moveHold: (id, u, v, faceId) =>
    set((state) => {
      const hold = state.wall.holds.find((h) => h.id === id)
      /* A hold on a volume moves with its volume until facets take drags (ADR-018) */
      const from = hold && placementOf(hold)
      if (!hold || !from) return state

      const face = resolveWallSurfaces(state.wall.faces).byId[faceId ?? from.faceId]
      if (!face) return state
      const clamped = clampHoldToBolt(u, v, hold.collisionBox, face.outline)
      const to = { ...from, faceId: face.id, u: clamped.u, v: clamped.v }
      if (!holdFitsSurface(face, to)) return state

      /* Never snapping back on release: every frame of a drag is a committed
         position, so a hold that cannot have the spot under the pointer goes as
         far toward it as it fits and slides along whatever stopped it */
      const reached = findLegalHoldMove({
        faces: state.wall.faces,
        holds: collisionPlacements(state.wall.holds),
        from,
        to,
      })
      /* A move cut short stops on the last T-nut before contact, not between nuts (ADR-025) */
      const cutShort = reached.faceId !== to.faceId || reached.u !== to.u || reached.v !== to.v
      const short = { ...to, faceId: reached.faceId, u: wholeNutsToward(from.u, reached.u), v: wholeNutsToward(from.v, reached.v) }
      const landed = cutShort ? findLegalHoldMove({ faces: state.wall.faces, holds: collisionPlacements(state.wall.holds), from, to: short }) : reached
      if (cutShort && (landed.u !== short.u || landed.v !== short.v)) return state
      if (landed.faceId === from.faceId && landed.u === hold.u && landed.v === hold.v) {
        return state
      }

      const moved = onFace(hold, landed.faceId, landed.u, landed.v)
      const holds = state.wall.holds.map((h) => (h.id === id ? moved : h))
      /* A volume steps only where everything bolted to it can go too (ADR-018) */
      if (!carriedObstruction(state.wall.faces, holds, id).clear) return state

      return edit({ ...state.wall, holds }, `moveHold:${id}`)
    }),

  resizeHolds: (ids, steps) => {
    const state = get()
    const holds = holdsNamed(state, ids)
    if (holds.length === 0) return { kind: 'none' }
    const plan = planResize(state.wall.faces, state.wall.holds, new Map(holds.map((hold) => [hold.id, steppedSize(hold.size, steps)])))
    if (!plan.changed) return { kind: 'atLimit', grow: steps > 0 }
    if (!plan.clear) return { kind: 'noRoom', count: holds.length }

    set(resizing(state, plan, groupKey('resizeHolds', holds)))
    return { kind: 'resized', dropped: plan.droppedHoldIds.length }
  },

  holdResize: (id, size) =>
    set((state) => {
      const hold = state.wall.holds.find((h) => h.id === id)
      if (!hold || state.deletingHoldIds.includes(id)) return state
      const stepped = snappedSize(size)
      if (state.heldResize?.id === id && state.heldResize.size === stepped) return state

      const plan = planResize(state.wall.faces, state.wall.holds, new Map([[id, stepped]]))
      const shown = new Set([id, ...holdsMountedOn(new Set([id]), state.wall.holds).map((h) => h.id)])
      return {
        heldResize: {
          id,
          size: stepped,
          holds: [...plan.holds, ...plan.droppedHolds].filter((h) => shown.has(h.id)),
          clear: plan.clear,
          blockedHoldIds: plan.blockedHoldIds,
          droppingHoldIds: plan.droppedHoldIds,
        },
      }
    }),

  dropResize: () =>
    set((state) => {
      const held = state.heldResize
      const hold = held && state.wall.holds.find((h) => h.id === held.id)
      if (!held || !hold || !held.clear || held.size === hold.size) return { heldResize: null }
      const plan = planResize(state.wall.faces, state.wall.holds, new Map([[held.id, held.size]]))
      if (!plan.clear) return { heldResize: null }
      return { heldResize: null, ...resizing(state, plan, `resizeHold:${held.id}`, `resize:${++editGesture}`) }
    }),

  cancelResize: () => set((state) => (state.heldResize ? { heldResize: null } : state)),

  holdWallResize: (side, delta) =>
    set((state) => {
      const stepped = Math.round(delta / WALL_SIDE_STEP) * WALL_SIDE_STEP
      const held = state.heldWallResize
      if (held?.side === side && held.delta === stepped) return state
      const plan = resizeWallSide(state.wall.faces, state.wall.holds, side, stepped)
      /* A refused move that could not even be drawn keeps the last step that could,
         red, so the side does not snap back to the wall under the pointer */
      const lastDrawn = held?.side === side && held.tree !== state.wall.faces ? held : null
      if (plan.refusal && plan.tree === state.wall.faces && lastDrawn) {
        return { heldWallResize: { ...lastDrawn, refusal: plan.refusal, width: plan.width, height: plan.height, delta: stepped } }
      }
      return { heldWallResize: { ...plan, side, delta: stepped } }
    }),

  dropWallResize: () =>
    set((state) => {
      const held = state.heldWallResize
      if (!held || held.refusal || held.delta === 0) return { heldWallResize: null }
      const plan = resizeWallSide(state.wall.faces, state.wall.holds, held.side, held.delta)
      if (plan.refusal) return { heldWallResize: null }
      return { heldWallResize: null, ...wallResizing(state, plan, `resizeWall:${held.side}`, `wallSide:${++editGesture}`) }
    }),

  cancelWallResize: () => set((state) => (state.heldWallResize ? { heldWallResize: null } : state)),

  nudgeWallSide: (side, steps) => {
    const state = get()
    const plan = resizeWallSide(state.wall.faces, state.wall.holds, side, steps * WALL_SIDE_STEP)
    if (plan.refusal) return { kind: 'refused', refusal: plan.refusal }
    set(wallResizing(state, plan, `nudgeWallSide:${side}`))
    return { kind: 'resized', dropped: plan.droppedHoldIds.length }
  },

  rotateHold: (id) => get().rotateHolds([id]),

  rotateHolds: (ids) =>
    set((state) => {
      const holds = holdsNamed(state, ids)
      const turned = holds.map((hold) => rotatedHold(state.wall.faces, hold))
      return commitHolds(state, turned, holds.length === 1 ? `rotateHold:${holds[0].id}` : groupKey('rotateHolds', holds))
    }),

  markHoldDeleting: (id) =>
    set((state) => ({
      deletingHoldIds: state.deletingHoldIds.includes(id)
        ? state.deletingHoldIds
        : [...state.deletingHoldIds, id],
      selectedHoldIds: state.selectedHoldIds.filter((selected) => selected !== id),
    })),

  removeHold: (id) =>
    set((state) => {
      const deletingHoldIds = state.deletingHoldIds.filter((d) => d !== id)
      /* Already gone, which a flush can arrange before the animation rests:
         an identical wall must not become an entry */
      if (!state.wall.holds.some((h) => h.id === id)) return { deletingHoldIds }

      return {
        ...edit(
          { ...state.wall, holds: state.wall.holds.filter((h) => h.id !== id) },
          `removeHold:${id}`,
        ),
        deletingHoldIds,
        selectedHoldIds: state.selectedHoldIds.filter((selected) => selected !== id),
      }
    }),

  removeHolds: (ids) =>
    set((state) => {
      /* The holds on a volume leave with it, so they pop off with it too */
      const named = new Set(ids)
      const targets = new Set([...named, ...holdsMountedOn(named, state.wall.holds).map((hold) => hold.id)])
      const removed = state.wall.holds.filter((hold) => targets.has(hold.id))
      if (removed.length === 0) return state
      return {
        ...edit(
          { ...state.wall, holds: state.wall.holds.filter((hold) => !targets.has(hold.id)) },
          'removeHolds',
          `delete:${++editGesture}`,
        ),
        leavingHolds: [...state.leavingHolds.filter((hold) => !targets.has(hold.id)), ...removed],
        deletingHoldIds: state.deletingHoldIds.filter((id) => !targets.has(id)),
        selectedHoldIds: state.selectedHoldIds.filter((id) => !targets.has(id)),
        blockingHoldIds: state.blockingHoldIds.filter((id) => !targets.has(id)),
        heldHolds: state.heldHolds.some((hold) => targets.has(hold.id)) ? [] : state.heldHolds,
      }
    }),

  showLeaving: (holds) =>
    set((state) => {
      const onWall = new Set(state.wall.holds.map((h) => h.id))
      const leavingHolds = [...state.leavingHolds, ...holds].filter((h) => !onWall.has(h.id))
      return { leavingHolds }
    }),

  dismissLeaving: (id) =>
    set((state) => ({ leavingHolds: state.leavingHolds.filter((h) => h.id !== id) })),

  /* One write for all of them, so an undo asked for mid-animation undoes the
     delete the user is watching rather than the edit before it (ADR-012) */
  flushPendingDeletes: () =>
    set((state) => {
      if (state.deletingHoldIds.length === 0) return state
      const leaving = new Set(state.deletingHoldIds)

      return {
        ...edit(
          { ...state.wall, holds: state.wall.holds.filter((h) => !leaving.has(h.id)) },
          'removeHold:flush',
        ),
        deletingHoldIds: [],
        selectedHoldIds: state.selectedHoldIds.filter((id) => !leaving.has(id)),
      }
    }),

  /* Selecting one thing lets go of the other, so the card is never showing
     controls for something you are not looking at. Deselecting a hold leaves the
     panel focus alone.
     Selecting also arms what the hold is: the rail reads as the current hold
     type whether or not anything is selected, so letting go of a hold leaves the
     rail where the hold left it rather than jumping back (ADR-008) */
  selectHold: (id) => get().selectHolds(id ? [id] : []),

  selectHolds: (ids) =>
    set((state) => {
      const available = new Map(state.wall.holds
        .filter((hold) => !state.deletingHoldIds.includes(hold.id))
        .map((hold) => [hold.id, hold]))
      const selectedHoldIds = [...new Set(ids)].filter((id) => available.has(id))
      const selected = selectedHoldIds.map((id) => available.get(id)!)
      const hold = selected.length === 1 ? selected[0] : null
      /* A group arms the type its members share, so the rail's model row is
         theirs; a mixed group leaves the rail where it was */
      const sharedType = sharedHoldType(selected)
      return {
        selectedHoldIds,
        placedHoldId: null,
        selectedFaceId: selectedHoldIds.length ? null : state.selectedFaceId,
        ...(sharedType ? { selectedHoldType: sharedType } : {}),
        ...(hold ? {
          variantByType: { ...state.variantByType, [hold.type]: hold.variant ?? null },
          volumeFamily: volumeFamilyOf(hold.type === 'volume' ? hold.variant : undefined) ?? state.volumeFamily,
        } : {}),
      }
    }),

  requestCamera: (kind) => set((state) => ({ cameraRequest: { kind, id: (state.cameraRequest?.id ?? 0) + 1 } })),

  /* An empty selection keeps its array, so a tool change does not re-render every panel */
  setEditorMode: (mode) => set((state) => ({ editorMode: mode, selectedHoldIds: cleared(state.selectedHoldIds) })),

  selectFace: (faceId) => set((state) => ({ selectedFaceId: faceId, selectedHoldIds: cleared(state.selectedHoldIds) })),

  /* A shaped branch still starts a seam: it is drawn red and says why, rather
     than the press falling through to orbit as if the tool were broken */
  beginSeam: (tool, faceId, anchor) =>
    set((state) => !resolveWallSurfaces(state.wall.faces).byId[faceId] ? state : ({
      drawnSeam: {
        tool,
        faceId,
        anchor,
        seam: null,
        angleDeg: 0,
        clear: false,
        blockedHoldIds: [],
        blockedFaceIds: [],
        offcut: null,
        leavingHoldIds: [],
        leavingFaceIds: [],
      },
    })),

  /* The seam goes where the cursor goes and says what is in its way, rather
     than being stopped by it (ADR-007 amended, ADR-011) */
  aimSeam: (point) =>
    set((state) => {
      const drawn = state.drawnSeam
      if (!drawn) return state
      const { faces, holds } = state.wall
      const surface = resolveWallSurfaces(faces).byId[drawn.faceId]
      if (!surface) return { drawnSeam: null }
      /* A box's front stands in for its panel: the seam runs across the whole
         opening, which a leaning box's front is smaller than (ADR-023) */
      /* Snapped to the T-nut grid and to angle steps, so the same drag always
         makes the same seam (ADR-024) */
      const anchor = snapSeamAnchor(drawn.anchor)
      const outline = surface.kind === 'front' ? faces.byId[surface.ownerId].outline : surface.outline
      const seam = seamThrough(outline, anchor, snapSeamToward(anchor, point))
      if (!seam) {
        return {
          drawnSeam: {
            ...drawn,
            seam: null,
            clear: false,
            reason: undefined,
            blockedHoldIds: [],
            blockedFaceIds: [],
            offcut: null,
            leavingHoldIds: [],
            leavingFaceIds: [],
          },
        }
      }

      if (drawn.seam && sameSeam(drawn.seam, seam)) return state

      if (surface.kind === 'side') {
        return {
          drawnSeam: {
            ...drawn,
            seam,
            angleDeg: seamAngleDeg(faces, surface.ownerId, seam),
            clear: false,
            reason: 'box-side',
            blockedHoldIds: [],
            blockedFaceIds: [],
            offcut: null,
            leavingHoldIds: [],
            leavingFaceIds: [],
          },
        }
      }

      const check =
        drawn.tool === 'blade'
          ? canCutAlong(faces, holds, drawn.faceId, seam)
          : canTrimAlong(faces, holds, drawn.faceId, seam)
      const preview = drawn.tool === 'trim' ? trimPreview(faces, holds, drawn.faceId, seam) : null

      return {
        drawnSeam: {
          ...drawn,
          seam,
          angleDeg: seamAngleDeg(faces, drawn.faceId, seam),
          clear: check.ok,
          reason: check.reason,
          blockedHoldIds: check.blockingHoldIds,
          blockedFaceIds: check.blockingFaceIds,
          offcut: preview?.offcut ?? null,
          leavingHoldIds: preview?.leavingHoldIds ?? [],
          leavingFaceIds: preview?.leavingFaceIds ?? [],
        },
      }
    }),

  releaseSeam: () =>
    set((state) => {
      const drawn = state.drawnSeam
      if (!drawn) return state
      /* Nowhere to cut: the seam springs back and the wall is as it was */
      if (!drawn.seam || !drawn.clear) return { drawnSeam: null }

      const { faces, holds } = state.wall

      if (drawn.tool === 'blade') {
        const cut = cutFaceAlong(faces, holds, drawn.faceId, drawn.seam)
        return {
          drawnSeam: null,
          ...edit({ ...state.wall, faces: cut.tree, holds: cut.holds }, `cutFace:${cut.newFaceId}`),
          selectedFaceId: cut.newFaceId,
          selectedHoldIds: [],
          justCut: { faceId: cut.newFaceId, at: Date.now() },
        }
      }

      const trimmed = trimFaceAlong(faces, holds, drawn.faceId, drawn.seam)
      const survivingHold = (id: string | null) =>
        id && trimmed.holds.some((hold) => hold.id === id) ? id : null

      return {
        drawnSeam: null,
        ...edit({ ...state.wall, faces: trimmed.tree, holds: trimmed.holds }, `trimFace:${drawn.faceId}`),
        /* The selection can be a prow or recess side, which lives on resolved surfaces, not the tree */
        selectedFaceId:
          state.selectedFaceId && state.selectedFaceId in resolveWallSurfaces(trimmed.tree).byId ? state.selectedFaceId : null,
        selectedHoldIds: state.selectedHoldIds.filter((id) => survivingHold(id)),
        blockingHoldIds: state.blockingHoldIds.filter((id) => survivingHold(id)),
        leavingPanels: [
          ...state.leavingPanels,
          {
            id: createId(),
            faceId: drawn.faceId,
            outline: trimmed.offcut,
            seam: drawn.seam,
            holds: trimmed.offcutHolds,
            color: getFace(faces, drawn.faceId).color,
          },
        ],
      }
    }),

  cancelSeam: () => set({ drawnSeam: null }),

  beginShape: (faceId, gestureId) => set((state) => {
    const face = state.wall.faces.byId[faceId]
    if (!face || state.shapePreview?.faceId === faceId) return state
    const shape = { ...(face.shape ?? DEFAULT_SHAPE) }
    return { shapePreview: {
      faceId, shape, gestureId: gestureId ?? `shape:${++editGesture}`,
      ...validatePanelShape(state.wall.faces, wallPlacements(state.wall.holds), faceId, shape),
    } }
  }),

  previewShape: (shape) => set((state) => {
    const preview = state.shapePreview
    if (!preview) return state
    const owner = state.wall.faces.byId[preview.faceId]
    if (!owner) return { shapePreview: null }
    const proposed = { ...shape, sideColors: owner.shape?.sideColors }
    return { shapePreview: {
      ...preview, shape: proposed,
      ...validatePanelShape(state.wall.faces, wallPlacements(state.wall.holds), preview.faceId, proposed),
    } }
  }),

  commitShape: () => set((state) => {
    const preview = state.shapePreview
    if (!preview) return state
    const owner = state.wall.faces.byId[preview.faceId]
    if (!owner) return { shapePreview: null }
    const shape = { ...preview.shape, sideColors: owner.shape?.sideColors }
    const check = validatePanelShape(state.wall.faces, wallPlacements(state.wall.holds), owner.id, shape)
    const previous = owner.shape ?? DEFAULT_SHAPE
    if (!check.clear || (previous.depth === shape.depth && previous.tilt === shape.tilt && (previous.lean ?? 0) === (shape.lean ?? 0))) {
      return { shapePreview: null }
    }
    const faces = { ...state.wall.faces, byId: { ...state.wall.faces.byId, [owner.id]: { ...owner, shape } } }
    return {
      shapePreview: null,
      ...edit({ ...state.wall, faces }, `shapeFace:${owner.id}`, preview.gestureId),
      selectedFaceId: owner.id,
      selectedHoldIds: [],
    }
  }),

  cancelShape: () => set({ shapePreview: null }),

  dismissLeavingPanel: (id) =>
    set((state) => ({ leavingPanels: state.leavingPanels.filter((panel) => panel.id !== id) })),

  setFaceAngle: (faceId, bendDeg, gestureId) =>
    set((state) => {
      if (faceBendIsLocked(state.wall.faces, faceId)) return state
      const face = getFace(state.wall.faces, faceId)
      const requested = clampFaceAngle(bendDeg, getAngleLimits(face.parentId === null))

      /* The panel stops where it meets a panel it is not hinged to, a hold, or
         the floor, rather than passing through it (ADR-007) */
      const limit = findLegalFaceAngle({
        faces: state.wall.faces,
        holds: collisionPlacements(state.wall.holds),
        faceId,
        from: face.angle,
        to: requested,
      })

      /* A preset already in force changes nothing, and nothing is not an edit */
      if (limit.angle === face.angle) {
        return sameIds(state.blockingHoldIds, limit.blockingHoldIds) ? state : { blockingHoldIds: limit.blockingHoldIds }
      }

      const faces = {
        rootId: state.wall.faces.rootId,
        byId: { ...state.wall.faces.byId, [faceId]: { ...face, angle: limit.angle } },
      }

      return {
        ...edit({ ...state.wall, faces }, `setFaceAngle:${faceId}`, gestureId),
        blockingHoldIds: limit.blockingHoldIds,
      }
    }),

  removeFace: (faceId) =>
    set((state) => {
      const face = state.wall.faces.byId[faceId]
      if (!face || faceStructureIsLocked(state.wall.faces, face.parentId ?? faceId)) return state
      const merged = mergeFaceIntoParent(state.wall.faces, state.wall.holds, faceId)
      if (merged.tree === state.wall.faces) return state

      return {
        ...edit(
          { ...state.wall, faces: merged.tree, holds: merged.holds },
          `removeFace:${faceId}`,
        ),
        selectedFaceId: state.selectedFaceId === faceId ? null : state.selectedFaceId,
        selectedHoldIds: state.selectedHoldIds.filter((id) => merged.holds.some((hold) => hold.id === id)),
      }
    }),

  setSelectedHoldType: (type) => set({ selectedHoldType: type }),

  setSelectedVariant: (variant) =>
    set((state) => ({
      variantByType: { ...state.variantByType, [state.selectedHoldType]: variant },
    })),

  setHoldType: (id, type) => get().setHoldsType([id], type),

  setHoldsType: (ids, type) =>
    set((state) => {
      const holds = holdsNamed(state, ids).filter((hold) => hold.type !== type)
      const retyped = holds.map((hold) =>
        refitAs(state, hold, { type, variant: armedVariant(state, type, hold.id) }))
      return commitHolds(state, retyped, holds.length === 1 ? `setHoldType:${holds[0].id}` : groupKey('setHoldsType', holds))
    }),

  setHoldVariant: (id, variant) => get().setHoldsVariant([id], variant),

  setHoldsVariant: (ids, variant) =>
    set((state) => {
      const holds = holdsNamed(state, ids).filter((hold) => hold.variant !== variant)
      if (holds.some((hold) => !getModelVariant(hold.type, variant))) return state
      const changed = holds.map((hold) => refitAs(state, hold, { variant }))
      return commitSwap(state, changed, holds.length === 1 ? `setHoldVariant:${holds[0].id}` : groupKey('setHoldsVariant', holds))
    }),

  rollHoldVariant: (id) => get().rollHoldsVariant([id]),

  /* Rolling arms random rather than the model it landed on: the click said
     "surprise me", and the next hold placed should be surprised too (ADR-008).
     Each hold draws on its own among the models that fit beside the draws
     already made, so a group of jugs comes out varied and a roll is never a
     click that quietly does nothing */
  rollHoldsVariant: (ids) =>
    set((state) => {
      const holds = holdsNamed(state, ids)
      const rolled: Hold[] = []
      for (const hold of holds) {
        const reachable = getFamilyVariants(hold.type, volumeFamilyOf(hold.variant))
          .filter((model) => model.variant !== hold.variant)
          .map((model) => refitAs(state, hold, { variant: model.variant }))
          .filter((candidate) => planSwap(state.wall.faces, state.wall.holds, [...rolled, candidate]).clear)
        if (reachable.length === 0) return state
        rolled.push(reachable[Math.floor(Math.random() * reachable.length)])
      }

      const committed = commitSwap(state, rolled, holds.length === 1 ? `rollHoldVariant:${holds[0].id}` : groupKey('rollHoldsVariant', holds))
      if (committed === state) return state
      const types = new Set(holds.map((hold) => hold.type))
      return {
        ...committed,
        variantByType: { ...state.variantByType, ...Object.fromEntries([...types].map((type) => [type, null])) },
      }
    }),

  setFaceColor: (faceId, color) =>
    set((state) => {
      const surface = resolveWallSurfaces(state.wall.faces).byId[faceId]
      if (!surface || surface.color === color) return state
      const owner = state.wall.faces.byId[surface.ownerId]
      const next = surface.kind === 'front'
        ? { ...owner, color }
        : { ...owner, shape: {
          ...(owner.shape ?? DEFAULT_SHAPE),
          sideColors: { ...owner.shape?.sideColors, [surface.id]: color },
        } }
      return edit({
        ...state.wall,
        faces: { ...state.wall.faces, byId: { ...state.wall.faces.byId, [owner.id]: next } },
      }, `setFaceColor:${faceId}`)
    }),

  paintAllPanels: (color) =>
    set((state) => {
      const surfaces = resolveWallSurfaces(state.wall.faces).surfaces
      if (surfaces.every((surface) => surface.color === color)) return state
      const byId = Object.fromEntries(Object.entries(state.wall.faces.byId).map(([id, face]) => {
        const sides = surfaces.filter((surface) => surface.ownerId === id && surface.kind === 'side')
        const shape = face.shape && sides.length
          ? { ...face.shape, sideColors: Object.fromEntries(sides.map((side) => [side.id, color])) }
          : face.shape
        return [id, { ...face, color, ...(shape ? { shape } : {}) }]
      }))
      return edit({ ...state.wall, faces: { ...state.wall.faces, byId } }, 'paintAllPanels', `paint:${++editGesture}`)
    }),

  selectHoldsLike: (id) => {
    const holds = get().wall.holds
    const target = holds.find((hold) => hold.id === id)
    if (!target) return
    const colorOf = (hold: Hold) => (hold.color ?? colors.holds[hold.type]).toUpperCase()
    get().selectHolds(holds.filter((hold) => colorOf(hold) === colorOf(target)).map((hold) => hold.id))
  },

  clearBlockingHolds: () => set({ blockingHoldIds: [] }),

  /* The pointer carries the hold; the wall stays where it is until the drag
     lands. A spot that does not fit is shown rather than refused, so the hold
     goes where your hand goes and says what it is sitting on (ADR-007) */
  holdHold: (id, u, v, faceId) =>
    set((state) => {
      const hold = state.wall.holds.find((h) => h.id === id)
      const home = hold && homeFaceId(hold, state.wall.holds)
      if (!hold || !home) return state

      const face = resolveWallSurfaces(state.wall.faces).byId[faceId ?? state.heldHolds[0]?.faceId ?? home]
      if (!face) return { heldHolds: [] }
      /* The panel edge stays a wall: a hold off the plywood is bolted to
         nothing, which is a different thing from one too close to a neighbour */
      const clamped = clampHoldToBolt(u, v, hold.collisionBox, face.outline)
      /* Called every frame of a drag: a pointer that has not moved changes nothing */
      const current = state.heldHolds
      if (current.length === 1 && current[0].id === id && !current[0].seat && current[0].faceId === face.id &&
        current[0].u === clamped.u && current[0].v === clamped.v) return state
      const candidate = { id, faceId: face.id, u: clamped.u, v: clamped.v, collisionBox: hold.collisionBox }

      const obstruction = findHoldObstruction(state.wall.faces, collisionPlacements(state.wall.holds), candidate)
      /* The holds on a carried volume ride it, and the spot is only as clear as they are (ADR-018) */
      const carried = carriedObstruction(
        state.wall.faces,
        state.wall.holds.map((h) => (h.id === id ? onFace(h, face.id, clamped.u, clamped.v) : h)),
        id,
      )

      return {
        heldHolds: [{
          id,
          faceId: face.id,
          u: clamped.u,
          v: clamped.v,
          clear: obstruction.clear && carried.clear && holdFitsSurface(face, candidate),
          blockedHoldIds: [...new Set([...obstruction.holdIds, ...carried.holdIds])],
        }],
      }
    }),

  /* Over a volume's facet the hold seats on it, flush, its ring kept on the
     flat part, and says what it runs into there (ADR-018). A volume never sits
     on a volume, and nothing sits on the hold's own back */
  holdHoldOnFacet: (id, volumeId, facet, u, v) =>
    set((state) => {
      const hold = state.wall.holds.find((h) => h.id === id)
      if (!hold || hold.type === 'volume' || volumeId === id) return state
      const seated = seatOnFacet(state.wall, hold, volumeId, facet, u, v)
      if (!seated) return state
      const { candidate, shrunk } = seated

      const current = state.heldHolds
      if (current.length === 1 && current[0].id === id && current[0].seat?.volumeId === volumeId &&
        current[0].seat.facet === facet && current[0].u === candidate.u && current[0].v === candidate.v &&
        current[0].size === shrunk.size) return state

      const obstruction = findHoldObstruction(state.wall.faces, collisionPlacements(state.wall.holds), candidate)
      return {
        heldHolds: [{
          id,
          faceId: candidate.faceId,
          u: candidate.u,
          v: candidate.v,
          seat: { volumeId, facet },
          ...shrunk,
          clear: obstruction.clear,
          blockedHoldIds: obstruction.holdIds,
        }],
      }
    }),

  holdGroup: (positions) =>
    set((state) => {
      if (sameHeldPositions(state.heldHolds, positions)) return state
      const moving = new Set(positions.map((position) => position.id))
      const holdsById = new Map(state.wall.holds.map((hold) => [hold.id, hold]))
      /* A member over a facet seats as it would carried alone, but never on a
         volume this same drag is moving, whose facet is not where it was */
      const seated = new Map(positions.flatMap((position) => {
        const hold = holdsById.get(position.id)
        if (!position.seat || !hold || hold.type === 'volume' || moving.has(position.seat.volumeId)) return []
        const seat = seatOnFacet(state.wall, hold, position.seat.volumeId, position.seat.facet, position.u, position.v)
        return seat ? [[position.id, seat] as const] : []
      }))
      const held = positions.map((position) => {
        const seat = seated.get(position.id)
        return seat
          ? { ...position, faceId: seat.candidate.faceId, u: seat.candidate.u, v: seat.candidate.v, ...seat.shrunk }
          : position
      })
      const heldById = new Map(held.map((position) => [position.id, position]))
      const movedHolds = state.wall.holds.map((hold) => {
        const position = heldById.get(hold.id)
        return position ? atHeldPosition(hold, position) : hold
      })
      const candidates = collisionPlacements(movedHolds)
      const carried = carriedObstructions(state.wall.faces, movedHolds, moving)
      const surfaces = resolveWallSurfaces(state.wall.faces).byId
      const finite = (position: { u: number; v: number }) => Number.isFinite(position.u) && Number.isFinite(position.v)
      /* One build of the wall's solids for the whole group, not one per held hold */
      const obstructions = findHoldObstructions(state.wall.faces, candidates, held.filter(finite).map((position) => position.id))
      const heldHolds = held.map((position) => {
        const candidate = candidates.find((hold) => hold.id === position.id)
        const surface = surfaces[position.faceId]
        const obstruction = obstructions.get(position.id) ?? { clear: false, holdIds: [] }
        const riders = carried.get(position.id)!
        /* A seat's fit on its facet is part of the obstruction test */
        const fits = position.seat ? seated.has(position.id) : Boolean(surface && candidate && holdFitsSurface(surface, candidate))
        const { onWall, ...rest } = position
        return {
          ...rest,
          clear: Boolean(onWall && finite(position) && candidate && fits && obstruction.clear && riders.clear),
          blockedHoldIds: [...new Set([...obstruction.holdIds, ...riders.holdIds])],
        }
      })
      return { heldHolds }
    }),

  cancelHoldDrag: () => set((state) => state.heldHolds.length ? { heldHolds: [] } : state),

  dropHold: () =>
    set((state) => {
      const held = state.heldHolds
      if (!held.length) return state
      if (held.some((hold) => !hold.clear)) return { heldHolds: [] }
      const positions = new Map(held.map((hold) => [hold.id, hold]))
      const holds = state.wall.holds.map((hold) => {
        const position = positions.get(hold.id)
        return position ? atHeldPosition(hold, position) : hold
      })
      const placements = collisionPlacements(holds)
      const surfaces = resolveWallSurfaces(state.wall.faces).byId
      for (const position of held) {
        const candidate = placements.find((hold) => hold.id === position.id)
        const surface = surfaces[position.faceId]
        /* A seated hold's fit on its facet is part of the clearance test */
        const fitsUnder = position.seat ? true : Boolean(candidate && surface && holdFitsSurface(surface, candidate))
        if (!candidate || !surface || !fitsUnder ||
          !holdPlacementIsClear(state.wall.faces, placements, candidate)) return { heldHolds: [] }
      }
      const carried = carriedObstructions(state.wall.faces, holds, new Set(positions.keys()))
      if ([...carried.values()].some((riders) => !riders.clear)) return { heldHolds: [] }
      const changed = held.some((position) => {
        const before = state.wall.holds.find((hold) => hold.id === position.id)
        return !before || !heldWhereItIs(before, position)
      })
      if (!changed) return { heldHolds: [] }
      return {
        heldHolds: [],
        ...edit({ ...state.wall, holds }, 'dropHold', `move:${++editGesture}`),
      }
    }),

  /* A loaded wall can clip itself: the rules it was built under may not be the
     rules in force now. It comes back as it was saved and the holds that clip
     are pointed at, rather than being refused or quietly dropped (ADR-009) */
  saveProblem: (problem) =>
    set((state) => {
      const others = state.wall.problems.filter((saved) => saved.id !== problem.id)
      return edit({ ...state.wall, problems: [...others, problem] }, `saveProblem:${problem.id}`)
    }),

  keepProblem: (problem, newHolds) => {
    let kept = false
    set((state) => {
      let wall = state.wall
      const realIds = new Map<string, string>()
      for (const ghost of newHolds) {
        const id = createId()
        const faceId = mountedFaceId(ghost)
        const collisionBox = measureHoldFootprint(ghost.type, ghost.variant, ghost.size)
        const plan = faceId === undefined ? null : planHoldPlacement(wall, faceId, ghost.u, ghost.v, collisionBox, id)
        if (!plan?.fits) return state
        wall = { ...wall, holds: [...wall.holds, { ...ghost, id, u: plan.u, v: plan.v, color: problem.color, collisionBox }] }
        realIds.set(ghost.id, id)
      }
      const holds = problem.holds.map((hold) => ({ ...hold, holdId: realIds.get(hold.holdId) ?? hold.holdId }))
      kept = true
      return {
        ...edit({ ...wall, problems: [...wall.problems.filter((saved) => saved.id !== problem.id), { ...problem, holds }] }, `keepProblem:${problem.id}`),
        shownProblemId: problem.id,
      }
    })
    return kept
  },

  removeProblem: (id) =>
    set((state) => {
      if (!state.wall.problems.some((problem) => problem.id === id)) return state
      return {
        ...edit({ ...state.wall, problems: state.wall.problems.filter((problem) => problem.id !== id) }, `removeProblem:${id}`),
        shownProblemId: state.shownProblemId === id ? null : state.shownProblemId,
      }
    }),

  showProblem: (id) => set({ shownProblemId: id }),

  replaceWall: (wall) =>
    set({
      wall,
      shownProblemId: null,
      selectedHoldIds: [],
      selectedFaceId: null,
      drawnSeam: null,
      shapePreview: null,
      heldHolds: [],
      heldWallResize: null,
      justCut: null,
      leavingPanels: [],
      deletingHoldIds: [],
      leavingHolds: [],
      blockingHoldIds: holdsInOverlaps(findWallOverlaps(wall.faces, collisionPlacements(wall.holds))),
    }),

  clearHolds: () =>
    set((state) => {
      if (state.wall.holds.length === 0) return state

      return {
        ...edit({ ...state.wall, holds: [] }, 'clearHolds'),
        deletingHoldIds: [],
        selectedHoldIds: [],
      }
    }),
    }),
    {
      limit: 100,
      /* History is the wall and the marker that says what edited it. Selection,
         the armed tool and the red flags are where you were, not what the wall
         is (ADR-009, ADR-012) */
      partialize: (state) => ({ wall: state.wall, lastEdit: state.lastEdit }),
      equality: historyEquality,
    },
  ),
)
