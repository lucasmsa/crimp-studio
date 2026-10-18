# ADR-016: Rive draws the illustrated moments, chrome keeps CSS and springs

## Status
Accepted. Implemented 2026-10-16 for loading, the empty wall, the empty library and
both stamps; the landing hero waits on the hand-drawn file.

## Context

The app has motion in two kinds of place. Chrome (popovers, the tool rail, the
theme switch, buttons) moves with CSS transitions and react-spring, and the
motion audit (`docs/features/motion-and-usability-audit.md`) proposes one token
set for it. Other moments want authored, stateful animation that CSS does poorly:
the editor's loading overlay, empty states, short poster stamps in the HUD idiom
of ADR-005, and the landing hero. The editor already owns a WebGL context for
the wall, and its frame rate is the product, so anything added must not cost the
wall a frame.

## Decision

- Rive covers four places: loading, empty states (empty wall, empty wall
  library), feedback stamps (wall saved, cut made, later a graded problem) and
  the landing hero. There is no mascot character.
- Chrome motion stays on CSS and react-spring with the motion tokens. Rive is
  never used for a control: a canvas per button loses text rendering, focus and
  accessibility.
- Runtime: `@rive-app/canvas`, loaded only when the first Rive moment appears,
  so the editor's first load carries none of it. Rejected for now:
  `@rive-app/webgl2`, since each instance opens a WebGL context beside the
  wall's. It is the fallback if a moment needs effects the canvas renderer
  lacks.
- Budget, checked before any moment ships: editor first-load JS unchanged; the
  200-hold frame rate within noise of the performance audit baseline; every Rive
  canvas stops drawing when hidden, off screen or while a drag is in progress;
  each `.riv` under 50KB; every state machine takes a `reduceMotion` input that
  jumps to the final pose.
- Authoring: the loading, empty-state and stamp files are generated. A script
  writes RML sources and the `rive` CLI compiles them, all in the repo, the same
  pipeline cola-eleitoral uses in `design/rive`. A compiled `.riv` can still be
  retouched in the Rive editor.
- The hero is drawn by hand and delivered as a finished `.riv` built to a
  written contract (artboard size, state machine name, inputs, drop path). The
  app runs against the contract with a labelled placeholder until the file
  lands. Generated hero options are made too, for comparison.
- The Scan climber stays out of scope. A boned rig whose limb targets the beta
  solver drives over a photo is still possible later, and nothing here rules it
  out.

## Consequences

Rive arrives after the motion tokens, so chrome and illustrations share one
timing vocabulary from the start. Each moment adds a generator source, a
compiled file and a state machine contract to maintain. Pausing off screen and
during drags needs one shared visibility and interaction signal rather than per
component checks. The hero blocks on a hand-made file; its placeholder must stay
visibly a placeholder so it cannot ship by accident.

## Implementation (2026-10-16)

| Moment | Direction | Where | Trigger |
|---|---|---|---|
| Loading | Rope: a carabiner clips along a rope as the models preload | under the loading title | drei preload progress drives `progress` |
| Empty library | Fanned blank cards | in the library card | nothing saved |
| Saved, cut | Gym tape unrolls and lifts away | over the top of the wall | the library write resolving in storage; a blade cut committing |

- Each direction was picked from three rendered candidates; the others are gone
  from `design/rive`, apart from the three hero options kept for comparison.
- The empty wall is not a Rive moment. A framed bolt wave over the middle of the
  wall read as a dialog and confused more than it helped, so it was replaced
  (2026-10-17) by a pointer glow drawn on the wall itself: with Place Holds armed
  and no holds, the T-nuts within three bolts of the pointer darken and a dashed
  ring the size of the armed hold's footprint marks where the click lands. It is
  a patch on the panel materials driven by shared uniforms in world space, so it
  runs across seams and bent panels. Placement does not snap to T-nuts, so the
  ring sits on the landing point and the nearest bolt is the darkest. It writes
  uniforms on pointer moves and runs a frame loop only during its 150ms fades;
  at 0 holds, three alternating runs each, idle p50/p95 was 7.1/8.0ms before and
  7.1 to 7.4/7.7 to 8.2ms after, hovering 7.0 to 7.6/7.9 to 8.4 before and 7.2
  to 7.7/7.9 to 8.8 after, with no React commits while hovering. Where nothing
  hovers it grows once from the wall's centre, holds 1.2s and fades.
- Since 2026-10-18 the same glow follows the pointer whenever a click would place
  a hold, whatever is already on the wall. The ring sits where the hold will land,
  kept whole on its panel, and turns red where the click would be refused; both
  come from the check `addHold` makes (`planHoldPlacement`). The red is fall-red
  a quarter of the way to ink: plain fall-red is 2.9:1 against the plywood as it
  renders, under the 3:1 a thin graphic needs, and the inked ring renders at 4.1:1. The
  glow hides while a button is down or a carry, box or seam is under way, while a
  hold other than the one just placed is selected (a click deselects it), and
  over a hold (a click selects it); after a placement it waits for the next
  move. With no model armed the ring is the widest model of the type, so red
  means that one has no room and a smaller roll might still fit. The touch cue
  still plays only on an empty wall. The check costs 0.1ms per pointer move at
  200 holds (p95 0.33ms, Node); hovering a 200-hold wall with Place Holds armed,
  work per drawn frame p50 was 8.0 and 7.7ms against 8.0 and 8.5ms on the
  previous build, run alternately at load averages 10 to 16.
- A failed save never stamps: the stamp keys off `lastWrite` in the library
  store, set only after `wallStorage.write` reports success.
- Every moment also pauses while any pointer is held, since an orbit or pan is a
  drag the wall store does not track.
- Under reduced motion every moment shows its final pose: the rope stops
  swaying but still follows progress, the cards hold still, and a
  stamp fades in and out without the unroll.
- Bundle: the runtime (200KB, 57KB gzip) and the wasm (1.96MB, 804KB gzip) load
  with the first moment, which in the editor is the loading rope, so the wasm
  downloads alongside the hold models. With the per-route chunks from the
  performance pass, the editor wiring lives in the lazy editor chunk. The entry
  chunk is 30 bytes raw (17 gzip) larger than at 517f3f0, measured 2026-10-17 on
  production builds: Vite exports its preload helper once the editor chunk has
  lazy imports of its own. No Rive code is in the entry.

