# ADR-022: The editor's light fits the wall, two-tone, with ink-hatched shade

## Status
Accepted 2026-10-29. Picked from four rendered candidates on the reviewed wall.

## Context

On the reviewed wall (7 panels chained to about 30m, 8m tall) the editor showed a
sawtooth band on a far panel and a hard dark wedge across another. Causes, read from
the code and three r182:

- The key light sat at a fixed point aimed at the origin, with a 10 x 10 m shadow
  box (`shadowHalfSpan` 5). Most of a long chain fell outside it.
- The canvas asked for `PCFSoftShadowMap`, which r182 replaces with plain PCF and a
  deprecation warning (`WebGLShadowMap.js`), and no `shadow-radius` was set, so every
  shadow edge was hard. r186 removes the type outright.
- The panel with the band sits nearly edge-on to the key, where a small bias speckles.

Four candidates were rendered from four views on that wall: today's rig; the key fitted
to the wall with variance shadow maps; that plus N8AO contact shading; and three r186's
`SunLight` (two shadow cascades fitted to the camera) with N8AO. WebGPU (GTAO, SSGI) was
described only: R3F v10 and drei v11 are alphas on npm, and the post effects would need
porting off pmndrs postprocessing.

## Decision

**The key light fits the wall.** It keeps its direction, [8, 12, 5] normalised, raked
well off the wall so flat holds still throw a shadow, but aims at the middle of the
wall's profile and sizes its orthographic shadow box to the sphere around the wall plus
50cm (`keyLightFit`, `useKeyLightFit`). It refits whenever the wall changes shape or size.

**Shadows are PCF with a blur radius** (`PCFShadowMap`, `shadow-radius` 6, shadow
intensity 0.55 instead of 0.72). The radius spreads PCF's samples, which gives the soft
edges; the old rig set none.

**The light is two-tone.** A warm key (`colors.scene.wallLight.key`, intensity 1.7) and
a cool fill: a tinted ambient at 0.6 and a blue sky over a grey floor at 1.15. Lit
plywood still reads as paint; shade and the far sides of a box go cool, so every face
reads by its angle.

**Shade is drawn with ink hatching** in the panel shader (`shadeHatchShader`): diagonal
lines 6cm apart, fixed to the plywood in world space, thickening as the shade deepens,
fading out where they would sit closer than about four pixels. It reuses the placement
glow's world position and is the editor's existing hatch idiom.

The thumbnail studio keeps its fixed rig (`shadowHalfSpan`), since its framing is one hold.

## How it got here (2026-10-29)

Four candidates were rendered on the reviewed wall and C, the fitted light with VSM
shadows and N8AO ambient occlusion, was picked. Benchmarked on a production build
(`tools/perf`, 200 holds, 1440x900 at 2x, main-thread work per drawn frame while dragging
one hold, two runs each): today's rig 8ms; fitted PCF 8ms; fitted VSM 18-19ms; fitted PCF
with N8AO 14ms at any N8AO quality; fitted VSM with N8AO 41-53ms. VSM re-blurs the 8192
shadow map on every drawn frame, so it went to PCF with a radius. N8AO's fixed 5.5ms was
then limited to a still wall, and in use that read as blinking: the shading lifted off on
every press and settled back after it. Lucas asked for something steady that costs
nothing and reads less generic, and picked two-tone light with hatching from four new
renders. Its frames drawn while dragging a hold (1375 and 1413) sit within the plain
light's (1360 and 1456).

## Consequences

- Shadow sharpness depends on wall size: an 8192 map over the fitted box gives a texel
  of about 0.9mm on a 4 x 5 m wall (1.2mm before) and about 4mm on a 30m chain. If hold
  shadows blur on long walls, the next step is three r186's `SunLight`, whose cascades
  follow the camera; it needs three 0.182 to 0.186 in both packages and postprocessing
  6.39.5.
- The lit wall takes a slight warm cast; white panels are no longer pure white on screen.
- Holds are not hatched; only panels carry the shade lines.
- No screen-space pass is added, so nothing changes between a drag and a still wall.
