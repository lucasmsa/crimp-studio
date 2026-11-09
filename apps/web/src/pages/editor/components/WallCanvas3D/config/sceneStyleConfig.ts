/**
 * Scene render style spike (ADR-005 follow-up, 2026-08-12).
 * 'toon' = No More Heroes-style cel shading with ink outlines.
 * 'standard' = PBR materials with a soft three-point rig.
 * Rollback is this one line.
 */
export type SceneStyle = 'toon' | 'standard'

export const SCENE_STYLE: SceneStyle = 'toon'

export const toonConfig = {
  /** Ink stroke thickness in world units (meters), baked along smoothed normals */
  holdOutline: 0.009,
  /** Wall outline rim in world units (meters); corner-normal displacement
      lands at ~0.58x of this per axis, so it runs thicker than hold strokes */
  wallOutline: 0.012,
  /** Cel band luminances, dark to light. The floor sits high because the panels
      are painted white now: on a low ramp the lit face of a white wall lands in
      the middle band and reads grey, which is not what a gym looks like */
  gradientSteps: [165, 215, 255],
} as const

/** A box's front and sides are drawn as plywood boards this thick, in metres (ADR-023) */
export const KIT_BOARD_THICKNESS = 0.018

/**
 * The editor's two-tone light (ADR-022): a warm key and a cool fill, so shade
 * reads cool and sunlit plywood warm and every face of a box reads by its angle.
 * Colours live in colors.scene.wallLight; these are the strengths.
 */
export const wallLightConfig = {
  keyIntensity: 1.7,
  ambientIntensity: 0.6,
  skyIntensity: 1.15,
  shadowIntensity: 0.55,
} as const

/**
 * Ink hatching in shade, drawn in the panel shader (ADR-022). Lines run
 * diagonally across the plywood in world space so they stay put under an
 * orbit; they thicken as the shade deepens and fade out where they would sit
 * closer than about four pixels, so far panels do not turn to grey noise.
 */
export const shadeHatchConfig = {
  /** Distance between lines, in metres */
  pitchM: 0.06,
  /** Lit-to-albedo ratio where hatching starts, and where it reaches full weight */
  shadeStart: 0.84,
  shadeFull: 0.62,
  /** Half a line's width at full weight, as a fraction of the pitch */
  maxHalfWidth: 0.17,
  /** How much ink the lines carry */
  strength: 0.6,
  /** A line's colour: this share of ink over the lit plywood */
  inkShare: 0.6,
  /** Line density (lines per pixel) where the hatching starts and finishes fading out */
  fadeStart: 0.18,
  fadeEnd: 0.3,
} as const
