# ADR-022: The editor's key light fits the wall, with soft shadows and contact shading at rest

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

**N8AO adds contact shading while the wall is still**: half resolution, 1m radius, 0.5m
falloff, intensity 4, tinted with the scene's ink outline colour. A press anywhere on the
canvas or its handles, or a wheel zoom, switches the pass off; it fades back in over
150ms, 150ms after release (`useContactShadingWhenStill`). Hovering keeps it, since the
placement glow redraws on every move and blinking shading would read as a bug. N8AO is
bundled in `@react-three/postprocessing`, so no package is added.

**Measured before settling** (production build, `tools/perf` bench, 200 holds, 1440x900
at 2x, main-thread work per drawn frame while dragging one hold, median of two runs each):
today's rig 8ms; fitted PCF 8ms; fitted VSM 18-19ms; fitted PCF with N8AO 14ms at any
N8AO quality setting; fitted VSM with N8AO 41-53ms. VSM re-blurs the 8192 shadow map on
every drawn frame, so it was dropped for PCF with a radius, which looks the same here. The
shading's fixed 5.5ms is why it runs only at rest. As shipped: hold drag 4-8ms, group drag
6-7ms, orbit 8-9ms (back to today's rig); hover keeps the shading at 10-17ms.

Presses are tracked by `wallPressTracker`, whose window listeners are added when the
module loads: box select and group drag stop `pointermove` and `pointerup` at the window
during their gesture, so a listener added later from an effect missed the release and
left the shading off.

The thumbnail studio keeps its fixed rig (`shadowHalfSpan`), since its framing is one hold.

## Consequences

- Shadow sharpness now depends on wall size: an 8192 map over the fitted box gives a
  texel of about 0.9mm on a 4 x 5 m wall (1.2mm before) and about 4mm on a 30m chain.
  If hold shadows blur on long walls, the next step is three r186's `SunLight`, whose
  cascades follow the camera; it needs three 0.182 to 0.186 in both packages and
  postprocessing 6.39.5.
- A still wall pays for the shading once per redraw; drags, orbits and zooms do not.
  Shape sliders and hover still draw with it.
- The shading visibly lifts off as a drag starts and settles back after it.
