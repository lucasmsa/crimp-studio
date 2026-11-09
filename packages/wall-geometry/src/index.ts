export type {
  FaceTree,
  PanelShape,
  HingeSegment,
  OutlineBounds,
  Point2,
  SeamFrame,
  SeamOrientation,
  WallFace,
} from './faceTree'
export {
  computeSurfaceArea,
  createRootFaceTree,
  edgeLength,
  edgeOf,
  findEdgeThrough,
  getFace,
  getRootFace,
  hingeSegment,
  isConvexCCW,
  listFaces,
  minWidthAcross,
  MIN_FACE_SIZE,
  outlineArea,
  outlineBounds,
  outlineCentroid,
  pointToChild,
  pointToParent,
  rectOutline,
  seamFrame,
  seamOrientation,
  sheetUp,
} from './faceTree'

export type { FaceTransform, FaceTransforms } from './faceTransform'
export {
  computeFaceTransforms,
  faceLocalToWorld,
  faceNormal,
  faceSteepness,
} from './faceTransform'

export type { FacetFrame, FacetFrameOf, HoldMount, MountedHold, SurfaceFrame } from './holdMount'
export { faceMount, facetFrameFromPolygon, holdSurfaceFrame, mountedFaceId, pointOnSurface } from './holdMount'

export type { Prism } from './prism'
export { boxPrism, convexPolyhedron, discPrism, movedPrism, polygonPrism, prismsIntersect } from './prism'

export type { HoldBox, HoldHull, HoldPlacement, VolumeSeat, WallSolid } from './wallSolids'
export { collectWallSolids, floorSolid, holdSolid, panelSolid, seatFrame } from './wallSolids'

export type { AngleLimit, HoldObstruction, HoldPosition, SolidPair, PanelShapeValidation } from './wallLegality'
export {
  ANGLE_PRECISION,
  BUILD_GAP,
  MOVE_PRECISION,
  faceAngleIsClear,
  findHoldObstruction,
  findHoldObstructions,
  findLegalFaceAngle,
  findLegalHoldMove,
  findWallOverlaps,
  holdPlacementIsClear,
  wallIsClear,
  validatePanelShape,
} from './wallLegality'

export type { BoxFront } from './boxShape'
export {
  boxFront,
  nearestKitShape,
  panelShapeIsActive,
  panelShapeParametersAreValid,
  FRONT_TILT_STEP,
  MAX_FRONT_TILT,
  MAX_SHAPE_DEPTH,
  SHAPE_DEPTH_STEP,
  SIDE_LEAN_PRESETS,
} from './boxShape'

export { CM_TO_M, HOLD_EMBED_DEPTH, WALL_DEPTH } from './units'

export type { ResolvedSurface, ResolvedWallSurfaces } from './resolvedSurfaces'
export {
  resolveWallSurfaces,
  getSurface,
  discFitsOutline,
  footprintFitsOutline,
  holdFitsSurface,
  seatedFootprintRadius,
  sideSurfaceId,
} from './resolvedSurfaces'
