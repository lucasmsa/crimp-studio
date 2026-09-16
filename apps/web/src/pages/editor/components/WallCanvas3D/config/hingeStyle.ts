/**
 * The hinge marker's sizes, in metres. Two strokes like everything else in the
 * scene: an inverted-hull rim in ink under a bright core, so it reads on a bone
 * panel and on a charcoal one without a colour that suits neither (ADR-005).
 */
export const HINGE = {
  /** Radius of the bright rod laid along the hinge */
  axisRadius: 0.022,
  /** How far the ink rim stands proud of every part of the marker */
  inkThickness: 0.012,
  /** How far the rod floats off the surface, clear of the seam ink under it */
  axisLift: 0.006,
  /** The knuckle at each end of the rod. A real hinge has them, and unlike the
      arc they still say "pivot" from a camera square to the axis */
  pinRadius: 0.055,
  pinLength: 0.10,
  /** Radius of the arc that shows which way a positive bend turns */
  arcRadius: 0.35,
  /** Floor and ceiling for that radius on a panel too short to carry it */
  arcRadiusMin: 0.12,
  /** Fraction of the panel's height the arc may take */
  arcRadiusOfHeight: 0.45,
  /** Thickness of the arc tube */
  arcTube: 0.016,
  /** How far past the hinge's far end the arc sits, so it silhouettes against
      the room rather than being lost against the panel it belongs to */
  arcOffset: 0.16,
  /** How far the arc sweeps, in degrees */
  arcSweepDeg: 55,
  /** Segments along the arc */
  arcSegments: 24,
  /** The arrowhead on the far end of the arc */
  headLength: 0.085,
  headRadius: 0.038,
} as const
