# Feature Backlog

The single queue of upcoming work (see ADR-004). Two product pillars:

- **Studio**: design walls and problems by hand or procedurally. The playground.
- **Scan**: photo of a real wall in, detected problems and a demonstrated beta out.

---

## Done

### V0: Wall Editor Stabilization (2026-03-01)

- [x] Single flat wall, hold geometries (jug, crimp, sloper, pinch, pocket, volume)
- [x] Hold placement, dragging (useFrame-based), selection (emissive glow)
- [x] Keyboard shortcuts (rotate, delete, nudge, deselect)
- [x] Wall/hold color pickers, grip texture, shadow anti-aliasing
- [x] 33 unit tests, E2E via Playwright
- [x] Spring animations (pop-in, hover, selection)

### V0.5 Increment A (partial, 2026-03-01)

- [x] Hold collision detection. Superseded 2026-08-20 by world-space solids (ADR-007): oriented boxes for panels, holds and the floor instead of face-local AABBs. See `docs/features/wall-editor.md`.

---

## Studio

### Now: BHToolset hold models

- [x] Replace procedural hold geometries with GLB models from the BHToolset packs (`tools/holds/` pipeline; CC BY-SA attribution shipped in holds-manifest.json); procedural stays as fallback
- [x] Variant picker (2026-08-13): sidebar MODEL section per type, AUTO or explicit variant; volumes trimmed to tetras/rails/box (stars cut), outline stroke reworked to smoothed-normal displacement, editor AA fixed via composer multisampling
- [x] Toon shadow fix (2026-08-13): frontal key light (steep overhead angle raked long detached shadows across the wall), harder cel bands; animated pop-off delete (markHoldDeleting + spring to zero with spin, removeHold on rest); curated climbing names for model chips (BUCKET, RAZOR, TUFA, HUECO...); rail tower replaced with a doorstop RAMP so the two rails stop looking identical
- [x] Edge + embed fixes (2026-08-13): placement/drag/nudge clamp by hold extents (clampHoldToWall), not center point, so volumes stop overhanging the wall edge; HOLD_EMBED_DEPTH cut 15mm -> 2mm so holds stop sinking into the wall at glancing angles; delete shrink clamps (no negative-scale flip) and drops the spin
- [x] Stroke detach + shadow bias (2026-08-13): outline hulls clamp z >= 0 (base-rim smoothed normals point backward, the displaced hull dipped behind the wall and the wall depth-won, detaching the stroke at glancing angles); shadow-bias flipped negative with normalBias (positive bias peter-panned shadows off contact points, previously masked by the 15mm embed)
- [x] Stroke + AA round 2 (2026-08-13): the hull z-floor must clear HOLD_EMBED_DEPTH (a floor below it stays buried in the wall and the stroke detaches on bulging holds' upper contours; minZ = embed + 2mm); SMAA added on both composers (MSAA alone still steps on dpr-1 displays); normalBias eased to 0.008 so the tight frontal shadows survive
- [x] Shadow consistency (2026-08-14): key raked to [8, 12, 5] and normalBias cut to 0.002. A hold's shadow lands (x/z, y/z) per unit of height, so the near-frontal [5, 7, 10] key parked every shadow under its own hold: flat holds (slopers, pinches, pockets) showed nothing, and sloped volumes showed nothing at any position on the wall, since a pyramid's projected apex stays inside its own base until y/z clears ~2. The 8mm normal offset erased what was left on the flat holds. Cost: jug and pocket shadows run ~60% longer

### Editor UX (former V0.5)

- [x] Keep the replacement confirmation open after a failed save or load, so starting
  a new wall or loading another can be retried or cancelled without losing the current wall.
- [x] Palette v4 + selection pass (2026-08-17): graphite chrome and a birch wall (ADR-005 amended; blue behind sand read as sea and beach), chalk-white selected state (beige read as a material sample, not as 'on'), Clash Display labels (Anton was illegible at 12px, Bagnard worse), focus shown by dimming the other panels rather than thickening a hull stroke that juts out flat edge-on, mode picker actually gates what a click selects, click-away deselects
- [x] Wall sections increment 1-2 (2026-08-17): face tree, cutting, angles, sprung bending, panel picker. Round of fixes after first real use: panels never cast shadows (only holds did), so an overhang left the wall below it lit and holds glowed inside their own shadow; the shadow map was spread over a 14m frustum, which speckled holds with acne and gave shadow edges a staircase; clicks obeyed click history rather than the mode picker; the base panel could be laid flat as a ceiling at floor height; a vertical seam offered roof and overhang, which mean nothing sideways.

- [x] Editor surface rework (2026-08-19): the sidebar is gone. Panel and hold popovers (drei `Html`, upright whatever the panel does, anchored on the settled transform so they hold still through a bend), a collapsible tool rail carrying the armed tool's settings, a status strip with counts and the height/reach/plywood readout, `wallColor` moved onto each face so panels paint one at a time and a cut keeps the paint. Three things found by using it: the 3D canvas had been 150px tall since the editor was built (R3F asks for `height: 100%`, the flex-grown box gave it nothing to resolve against, and the matching background hid it), a click on a popover control also read as a click on empty canvas and closed the popover, and the status chips were muted text on scene blue at under 2:1. "Bend on: across / up" landed as a readout, not a picker: a face hinges on one edge, so there was never a choice to offer.
- [x] Panels and holds must never clip (2026-08-21). Shaped 2026-08-20 in ADR-007 and
  folded into `docs/prd/wall-sections.md`: oriented boxes for panels, holds and the floor
  in `packages/wall-geometry`, kept 1cm apart, bends bisecting to contact, holds counting
  in the clamp and flashing when they stop one, hold re-parenting across a seam, all
  checked at the store boundary. The wall is now the physical model scan and generation
  query. A blocked drag slides along what stopped it rather than freezing.
- [x] Editor round of fixes (2026-09-04): panels went from 8cm thick to 24cm, which is
  plywood on a frame rather than card stock seen edge on; New Wall moved out of the load
  card into the header and always asks before throwing the wall away; Clear All says Clear
  Holds, which is all it ever did; the selection cord thinned to a 3px ink under a 1.25px
  line. Tool rail, status strip and selection controls now use store selectors for
  their data and actions rather than subscribing to every store change.
- [x] Bend legibility, two answers behind `?bend=` (2026-09-04, ADR-013): the hinge drawn
  on the selected panel with a knuckle at each end and an arc showing which way a positive
  bend goes, and dragging a panel to turn it about that hinge. Drag now reads vertical
  screen travel independently of camera view, with orbit locked on press and one undo
  per gesture, including pauses. Wall study B now supplies thin
  contours and a pink selected edge (ADR-005; the sky depth cue was removed
  2026-09-25 because it read as a stray line).
- [x] Local panel shaping: outward prows and inward recesses with depth, front size
  and tilt controls (ADR-014). Surrounding structural anchors remain fixed. The front
  preserves its proportions and connecting sides split into triangles, each accepting
  holds and paint. Invalid previews show their conflict and are rejected on release;
  valid gestures make one undo step. Shapes, side paint and hold attachments persist.
  Generated sides stay tied to the front; independent side shaping and structural
  cutting of shaped sections are outside this increment. See `docs/prd/wall-sections.md`.
- [x] Rebuild recesses and prows as boxes (ADR-021, 2026-10-29): flat sides, tilt
  hinged at the front's bottom, the whole box within 60cm, labelled sliders, crossings
  past a joint refused, saves migrate. Renders of the reviewed recess signed off
- [x] Recesses and prows from a kit (ADR-023, 2026-11-02): square sides or 15/30 degree
  lean presets, depth in 5cm steps, tilt in 5 degree steps to 30, cuts through a box, 18mm inked boards, version 6 saves. Checked by Lucas on his
  own wall 2026-11-09
- [x] Camera holds still while a shape slider is dragged and refits on release only if
  the wall no longer fits; same for long walls (ADR-021). A drag only previews, so the
  camera never followed it; with depth capped at 60cm even a prow-to-recess flip moves
  the profile's middle 60cm, which does not pass the off-centre slack (2026-10-29)
- [x] Wall lighting (2026-10-29, ADR-022): the key light fits the whole wall with soft
  PCF shadows, removing the sawtooth band and the hard wedge on long chained walls.
  Two-tone light (warm key, cool fill) and ink hatching in shade give the boxes depth
  at no frame cost; N8AO was tried and dropped (5.5ms a frame, and blinking when limited
  to a still wall). Three r186 cascaded `SunLight` is the follow-up if hold shadows blur
  on very long walls
- [ ] Leftovers from the ADR-021 to 023 review (2026-11-09): the seam line on a leaning
  box's front draws past the front over the sides (the cut itself is right); while a wall
  side is dragged the key's shadow box keeps the old size, so the new part can go
  unshadowed until release; a seam exactly through an outline corner might drop that
  side's paint (not reproduced)
- [x] Holds bolt to T-nuts: placement, drags and moves land on the nearest nut that keeps
  the hold whole, groups move in whole nuts, nudges step one nut (ADR-025, 2026-12-04)
- [x] Seams snap to the T-nut grid and turn in 15 degree steps, so the same drag always
  makes the same cut (ADR-024, 2026-12-04)
- [x] A refused blade cut on a hinge says what to do: the seam's end lands on an edge a
  neighbour hangs from (`child-in-the-way`). The panel in the way is hatched red with its
  hinge drawn red while the seam is drawn, and the chip says to angle the seam to miss the
  hinge (2026-11-09). Re-hanging the neighbour was dropped: once the far piece bends, it
  would still be bolted across both boards
- [ ] Decide what M DEEP and M TALL mean now panels are 24cm thick (noted 2026-09-04).
  `computeWallProfile` measures the face outlines at the climbing surface only, so a flat
  wall reads 0.00m deep while standing 24cm off the room. Measuring the back corners too
  would make both numbers describe the built structure, but it would also raise M TALL,
  since an overhanging panel's back top corner sits above its surface. Surface or
  structure is a product call, not a bug fix.
- [ ] Copy a real wall's angles from a photo, with an angle input as the manual path
  (noted 2026-08-18). Feeds the Scan pillar: measure the profile off an image rather
  than dialling each panel by hand.
- [ ] Import a texture for the wall (noted 2026-08-20), so a wall can wear the finish
  the gym actually has instead of the procedural plywood.
- [x] Theme switch (2026-08-21): the store existed and nothing could reach it, so the
  app only ever followed the system. One control in the editor header steps system to
  light to dark, and App reads the store so a stored choice applies on every page. The
  light theme's page background moved to the gym grey the canvas uses, so the app and the
  wall are the same room.
- [x] Save and load walls (2026-08-28): the two header buttons were dead and a wall died on
  refresh. Walls now live in the browser as a named library, the wall being edited is
  written continuously and restored on the next visit, and the card lists each wall with a
  drawing of its own profile. ADR-009. Supabase later swaps the storage adapter, not the
  document.
- [x] Drags show rather than refuse (2026-08-31): a hold carried into a neighbour used to
  stop dead, then pop out the far side when the cursor kept going, and the type and model
  buttons flickered as it moved. The hold now follows the pointer, reddens along with what
  it sits on, and springs back if let go there. Same collision maths. ADR-007 amended.
- [x] Shift-drag selection and grab everywhere (2026-09-23): Shift-drag draws the
  selection rectangle from Place Holds or Select; with holds selected the canvas shows
  grab and a drag anywhere moves the group. Rules in `resolveSelectionGesture`.
  Changed 2026-10-16 (ADR-008 amended): a drag grabs what it presses. A selected hold
  carries the selection, another hold is carried alone and becomes the selection, bare
  wall draws a new box. A group selection is framed in ink and the cord ends on the frame.
- [x] Paint a problem and paint every panel (2026-09-25): Cmd or Ctrl click and box add
  to the selection, "Select all holds this color" picks up the rest of a problem, and
  group paint repaints it. The panel card paints every panel and prow or recess side
  in one undo step. ADR-008 amended.
- [x] Editor audit round (2026-09-25): right and middle drag reach orbit in Select;
  Cmd, Ctrl and Alt keys no longer rotate, nudge or delete holds; an interrupted or
  undone drag springs back and keeps redo; box select finds holds whose bolt hole shows
  the wall; a group carry survives holds re-measuring; trim keeps a selected prow side;
  a still pointer stops re-rendering the scene; Blade and Trim on a shaped branch draw
  the refused seam with its reason instead of orbiting; trim hatches what it takes in
  ink and counts it; slider arrow runs undo as one step and Escape closes the card;
  Front size and tilt say they wait for a depth; phones see the whole wall width; the
  sky depth cue is gone.
- [x] Reset view (2026-09-25): header button and F frame the whole wall straight on;
  a bend preset turns the camera toward its panel.
- [x] Real-size holds (2026-09-25): jug 15cm, crimp 8, sloper 20, pinch 12, pocket 10,
  never drawn under 19cm so each is about 24px at the default framing; volumes at their
  modelled size. They used to draw 3 to 4 times real.
- [ ] Custom colour picker behind a "custom" swatch, for the colour the curated sets do not have
- [x] Hold styles (2026-10-03, PRD `docs/prd/hold-styles.md`, ADR-015): three volume
  families (Plywood, Fibreglass, Macro) built by `tools/holds/volume_styles/gen.py` to one
  footprint per shape, family tabs in the rail, and a finish (Plain, Dual-tex, Wood) plus
  chalk for every hold behind a collapsible LOOK row in rail and popover. Found on the way:
  fine grit and chalk at real scale vanish at the default framing, so grit is drawn coarse
  and each texture has its own real-world tile (chalk at 12cm repeated as polka dots on a
  volume); and the rail's options column scrolled sideways by 2px whenever focus moved,
  clipping every label, because a pressed button's offset overflowed it.
  Review fixes (2026-10-15): the outline thinned to nothing along every hold's base
  (the base face dominated the rim normals; a white gap on Fibreglass), collapsed LOOK
  made the rail scroll at 1440x900 (desktop chips now 32px), chalk on a jug showed a
  corner of a 35cm tile (now sized per hold), and Dual-tex wrapped (finishes on a
  two-column grid). The package `typecheck` script checks no files.
  Rail and card split (2026-10-15, picked from rendered options): the rail keeps tools,
  hold type and Clear Holds and is 492px tall for every type; model and look moved to
  the hold card as pictures baked from the editor (`tools/thumbs/capture.mjs`, 47 WebPs,
  about 1.5KB each, loaded lazily), with round swatches and finishes led by a crop of
  themselves. A placed hold becomes the selection without taking focus, and the next tap
  keeps placing with what the card last set. Volume shapes take the PRD names (TETRA,
  SQUAT, RIDGE). The card went from 288 to 320px: "Dupla textura" needed 283px of 260.
  Card icons (2026-10-16): the family and finish crops read as identical grey discs, so
  they became drawn two-tone glyphs (ADR-015); the seven dot WebPs are gone (11.7KB).
  Last review (2026-10-16): a type with four models lays them out in one row rather than
  leaving one alone on a second, and the fibreglass tab reads Fibre (Glass suggested a
  see-through volume; gym fibreglass is gel-coated and opaque).
- [ ] Holds bolted onto volumes, as gyms do (noted 2026-10-15, shaped 2026-10-18 in
  ADR-018). Plywood and Fibre volumes take holds anywhere they fit on a flat facet;
  Macro has no flat facets and takes none. Increments:
  - [x] Generator exports each variant's facets (inset polygon, normal) to
    `volumes.json`; volumes collide as the convex hull of their GLB (ADR-007 upgrade).
    2026-10-18: both measured on the shipped GLBs; hulls of 14 to 64 faces within
    4mm of the exact hull (Macro 8.4mm at the cap), group-move obstruction 3.04ms
    against 2.35ms with boxes (ADR-018)
  - [x] `Hold.mount` replaces `faceId`, document version 4 migration, world transforms
    through face, volume, hold. 2026-10-18: deleting a volume, changing its type or
    trimming it away takes its holds in the same undo step; the chain is tested but
    gets no facet frames until placement ships them (ADR-018)
  - [x] Place on a facet: click bolts there, pointer glow and ring on the facet plane.
    2026-10-19: the aimed facet's flat part is outlined in the group frame's dashes
    around the ring (picked over the ring alone and a tinted facet). At the 19cm
    legible footprint a crimp fits only the larger facets
  - [x] Volume move and turn carry its holds, all or nothing. 2026-10-19: drags,
    group drags, nudges and turns are refused when a carried hold would run into
    something, and the holds share the volume's springs (ADR-018)
  - [x] Drag a hold across facet, volume and wall edges and it re-mounts where it
    lands. 2026-10-19: a held hold seats on the facet under the pointer and the drop
    decides; a press over a hold on a volume picks that hold, not the volume. On a
    facet the footprint is the ring's disc, so the ring is red only where it
    crosses the facet's edge or meets something (ADR-018)
  - [x] A selection holding a hold on a volume moves as a group. 2026-10-22: a hold
    whose volume is selected rides it; any other member lands on the facet or
    plywood in front under its own screen position, by the single-hold rules
  - [x] Shape and family swaps re-seat by world position and drop misfits, with the
    count in the hint line and the dropped holds tinted red before the click.
    2026-10-26: on the hold card's hint line, where the model row lives; the click
    says how many came off (ADR-018)
- [x] Real-size holds on volumes: holds are drawn at least 19cm wide so they read at the
  default zoom, so most volume facets fit none (two of five on a Plywood SQUAT).
  Deferred 2026-10-19. Answered 2026-10-20 by shrinking to fit instead (ADR-019): at
  a facet's middle a crimp now fits 64 of the 71 Plywood and Fibre facets, up from 15
  of 74 (2026-10-20, after the ring took the hold's whole outline and three faces
  listed twice were dropped)
- [x] Hold resizing: drag border handles to scale, live preview. 2026-10-20: corner
  handles on one selected hold and + and - for any selection, a third to three times
  the default size in 25 steps; a resized volume carries its holds and drops the ones
  that no longer fit, with the count in the hint line (ADR-019)
- [x] Wall resizing: drag wall edges; clamp or warn when shrinking would orphan holds.
  Shaped and built 2026-10-27 in ADR-020: left, right and top move as whole-wall sides in 5cm
  steps, 1 to 20m wide and 1 to 8m tall; a shrink takes off the holds it cuts off,
  red and counted first, one undo
- [x] Rectangle selection of holds: a dedicated Select tool draws a screen rectangle
  with mouse or touch, including visible hold centers across panel seams. Group paint
  and delete are atomic undoable edits; hidden holds stay unselected. Selection is
  temporary, while colors and deletions use existing save/load. See the multi-hold
  increment in `docs/prd/editor-surface.md`.
- [x] Move selected hold groups with mouse or touch. Grab/grabbing cursors identify
  the gesture; holds on one panel keep their real spacing (2026-09-25; they used to
  keep screen spacing, which perspective stretched) and a hold leaving its panel drapes
  across the seam. Invalid moves reject the whole group; valid releases commit one undo
  step. ADR-007 amended.
- [x] Extend hold groups with rotation and type/model changes (2026-09-23). Each hold
  turns on its own bolt; type applies to every member, model and RANDOM once the group
  shares a type, RANDOM rolling each member separately. All or nothing, greyed out with
  a reason when any member has no room. ADR-008 amended.
- [x] Wall surface realism (2026-08-12): T-nut grid + plywood seams via procedural canvas texture
- [x] Triangular volumes (2026-08-12): the volume type IS now a plywood wedge prism; the icosahedron is gone
- [x] Hold re-parenting across a seam (2026-08-20): a drag reads the panel under the
  pointer rather than one fixed plane, so a hold crossing a seam changes panel and re-poses
  with it. Off the wall it keeps sliding on the plane of the panel it is on, so a drag past
  the edge clamps instead of stopping dead.
- [x] Sliding drag (2026-08-21): a hold that cannot have the spot under the pointer goes
  as far toward it as it fits and slides along whatever stopped it, instead of stopping
  dead for the rest of the gesture. One axis at a time, each bisected to contact, both
  orders tried. Amendment on ADR-007.
- [x] The rail edits the selection (2026-08-25): selecting a hold highlights its type
  and model in the rail, and clicking a different one changes that hold and arms the next
  placement from one click. A change the wall has no room for is greyed out with a
  not-allowed cursor and a reason. AUTO becomes RANDOM, last in the row, and rolls a
  selected hold onto another model. Hold colour defaults join the gym swatch set, so an
  unpainted hold lights up its swatch. ADR-008.
- [x] Camera focus on a selected panel (2026-08-27): selecting a panel too edge-on to work
  on turns the camera toward it, far enough to work and no further, so a roof can be
  bolted without orbiting by hand. Numbers and limits in `docs/prd/wall-sections.md`.
- [x] Wall sections (2026-08-27): the wall is a tree of hinged flat faces (slab, vertical, overhang, roof, plus aretes across the width), holds are face-local and stay bolted through every angle change, collision is 3D. Shaped 2026-08-14: PRD `docs/prd/wall-sections.md`, model in ADR-006. Every success criterion in that PRD is met, camera focus included. The last big piece of the wall-and-route-creation pillar.
- [x] Blade-mode cuts (2026-09-03, ADR-010, ADR-011): BLADE and TRIM tools. Press a panel and drag; the seam runs through the press point and the cursor out to the panel's border both ways, drawn on the plywood with a degree chip at the cursor end, ink where it can be cut and red where it cannot. Release commits; a tap selects the panel; Escape cancels. Both tools refuse a seam through a hold, blade also one that would split a child panel's hinge; the chip names the refusal. BLADE hinges the far piece on the seam, which opens a few degrees and settles while its seam flashes. TRIM throws the far piece away with its holds and every panel hinged on it, hatched and tinted during the drag, falling away on release; undo brings it back. ACROSS, UP and the seam-nudging findCutPosition are gone. Faces are convex outlines with a seam-edge reference and collision runs on convex prisms (ADR-010); saved walls migrate to document version 2.
- [x] Undo and redo (2026-09-02, ADR-012): Cmd/Ctrl+Z and Shift+Cmd+Z or Ctrl+Y, plus header buttons. Wall document only, on zundo with a marker per edit so measurements stay out of history and a held arrow key is one entry. A hold history removes pops off instead of vanishing.
- [x] Hand panning (2026-10-19): Space held turns a left drag into a pan in every tool,
  and a middle drag pans instead of zooming, as in an image editor. Grab and grabbing
  cursors; no hold, panel or selection sees the press while the hand is out, the
  placement glow hides, and a Space held mid-drag does nothing. Text fields and lists
  keep Space, and a focused button pressed by Space only fires when no pan happened.

### Motion and usability pass

Findings and numbers in `docs/features/motion-and-usability-audit.md` (2026-10-03),
which also proposes a motion token set to land first so the fixes share values.

- [x] Motion tokens (2026-10-16, ADR-017): `lib/motion.ts` and index.css, durations
  150/200/350/700ms, springs hold 300/26, panel 90/18, camera 220/32 (picked over the
  proposed 120/24 from rendered options), one reduced-motion hook
- [x] Reset view and refits let go of the camera on a press or wheel (2026-10-16,
  finding 1)
- [x] Reduced motion across the 3D scene, cord, dialogs, trim fall and landing shoe
  (2026-10-16, finding 2)
- [x] Hold spring 300/26: pop-in peaks at 102.7%, was 122% (2026-10-16, finding 3)
- [x] Rotate and a refused drop spring, the short way round (2026-10-16, finding 4).
  The cause was a restated `from` in react-spring 10 and a drag flag cleared after the
  drop; both written up in the audit
- [x] Selection cord: damping per second, a floor inside the overlay, the rope kept
  between selections (2026-10-16, finding 5)
- [x] Camera moves settle on one spring: Reset view in 455ms, was 3.8s (2026-10-16,
  finding 6)
- [x] Theme switch cross-fades the whole page over 200ms with no mixed frame;
  loading overlay fades out (2026-10-16, findings 7 and 8)
- [x] A blade cut shows which piece is new from the straight-on view (finding 9).
  Closed 2026-10-18 without code: the cut selects the new piece, so the focus dim
  marks it, and the seam flash already eases (audit status)
- [x] Landing Studio card copy, and drop the unused `landing.features` strings that
  promise generation (finding 10). 2026-10-18: the card says what the editor does
  today; the hero already carries the pillar sentence
- [x] Touch: unavailable-control reasons readable without hover, 40 to 44px header
  targets on coarse pointers (findings 11 and 12). 2026-10-18: a press on a greyed
  control writes its reason beside it for 4s (ADR-008); header, card close, rail
  toggle and swatches get 44px hit areas on coarse pointers, desktop unchanged

### Performance pass

Measured 2026-10-15 in `docs/features/performance-audit.md`: at 200 holds on a
retina screen, box select and group drag run 33ms frames at p95 (60 fps needs
16.7ms). Ranked by gain per effort; each fix is checked with the same harness.

- [x] Check the benchmark harness in under `tools/perf/` (seeded walls, frame
  times, draw calls, long tasks) and record the baseline ADR-016 compares against
  (2026-10-16, `tools/perf/baseline.json`)
- [x] Self-host the two Fontshare faces; first paint waits about 2.4s on them (audit 1).
  2026-10-16: fetched from Fontshare before dev and build and ignored by git, since the
  license forbids a public repository; first paint about 400ms to about 152ms
- [x] Box-select rectangle state out of the Canvas; memoising it took box select
  p95 from 27.6 to 15.5ms (audit 2). 2026-10-16: a small store, p95 23 to 28ms down
  to 11 to 13ms, no long tasks
- [x] Pixel ratio, MSAA and shadow map size, compared side by side first since it
  changes how the wall looks (audit 3). Decided 2026-10-16: unchanged, today's
  settings kept after the side-by-side comparison
- [x] Lazy routes and the model preload moved to the editor mount; every page
  fetches 41 GLBs today (audit 4). 2026-10-16: `/` 1 GLB, `/about` none, `/editor` 28,
  Fibre and Macro when a volume card opens
- [x] Render on demand instead of every frame (audit 5). 2026-10-18: a still wall of
  200 holds draws no frames (275 to 289 in 3 s before); edits, springs, camera moves
  and drags ask for the frames they need, and rest frames match the old loop pixel for
  pixel
- [x] Shared geometry per model and size (audit 7). 2026-10-18: geometry, outline and
  textured surface built once per shape, disposed with the last hold using it; at 200
  holds 1,516 live WebGL buffers to 283, JS heap at rest after the bench 175 to 237 MB to 57.2 to 58.5 MB
- [x] Instancing per model variant (audit 6). 2026-10-18: holds draw as instanced
  batches per model, size and finish; at 200 holds 776 to 783 draw calls per drawn frame
  to 205 to 206, and drag work per drawn frame at p50 3.6 to 3.9 ms to 2.1 to 2.6 (one
  hold) and 6.8 to 7.7 to 3.1 to 4.5 (a group). Stills differ from the per-hold meshes in
  at most 0.032% of pixels, single pixels moved by float rounding
- [x] Group drag builds collision solids once per move (audit 8). 2026-10-16:
  obstruction work per move 6.37 to 1.57ms for 64 of 200 holds

### Rive moments (ADR-016)

Lands after the motion tokens above. Every moment meets the ADR-016 budget before
it ships: no first-load cost, no frame lost at 200 holds, paused when hidden or
during a drag, under 50KB, a `reduceMotion` input.

- [x] Rive pipeline (2026-10-16): lazy `@rive-app/canvas` with the wasm served by the
  app, one pause signal (hidden tab, off screen, a carried hold, drawn seam, shape
  preview, or any held pointer), RML generator and `rive` CLI build in `design/rive/`
- [x] Loading rope, empty library cards, and gym-tape stamps for wall saved and cut
  made (2026-10-16, picked from three candidates each). The saved stamp waits for the
  storage write, so a failed save never stamps. The entry chunk grew 2.1KB raw of
  wiring (ADR-016). The library cards rest still and lift only on hover
- [x] Empty wall pointer glow (2026-10-17, ADR-016): the framed Rive bolt wave read as
  a dialog and was removed. With Place Holds armed on an empty wall, T-nuts near the
  pointer darken and a dashed ring marks where the click lands, drawn on the panels in
  world space so it follows seams and bends. No measurable frame cost at 0 holds
- [x] Landing hero contract (`design/rive/hero-contract.md`) and three generated
  options to compare with the hand-drawn file
- [ ] Landing hero: integrate the hand-drawn `.riv` when it arrives
- [x] Pointer glow for every placement, not only the first hold (asked and done
  2026-10-18, ADR-016): whenever a click would place a hold, T-nuts near the pointer
  darken and the footprint ring sits where the hold lands, red where the wall would
  refuse it, from the same check the click makes. Hidden while a button is down or a
  gesture runs, while another hold is selected, and over a hold. At 200 holds the
  check costs 0.1ms per pointer move and hover work per drawn frame stayed within
  noise of the previous build (p50 8.0 and 7.7ms against 8.0 and 8.5ms)

### Problem generation

- [x] Procedural problem builder on the wall you already have (2026-12-07, ADR-026): a seeded genetic search in `packages/route-gen`, run in a web worker from the Problems page (`docs/features/problems.md`). It picks existing holds, so hold collisions cannot arise.
- [x] Beta solver (ADR-029): stance search, shortlist-then-solve, style checks, and page integration with progress, Cancel and the off-target label (`7523f7b`); perf step 3 done 2026-12-17 (`3db6d32`)
- [ ] Generator quality bar before the climber (ADR-030): batch of 20 on the real wall, rated by hand, then tune the search or build a learned proposer
- [ ] Learned move scorer (ADR-031): export real hand moves with the 80/20 split, train the network, run it in route-gen with the angle fade, measure held-out AUC. Built and measured 2026-12-21; the weights ship only with MoonBoard's written permission
- [ ] Climber figure acting out the beta on the Problems page, with the step list (ADR-032): look picked and pose path built 2026-12-22 (`packages/route-gen/src/motion`, on `feat/climber-figure`), mannequin and Play, Pause, Replay on the page (2026-12-22); step list as a ladder (2026-12-23); next the body and motion (ADR-033), then saved beta, clips of three problems and a hand retouch
- [x] The climber moves like a person (ADR-033): hips that turn and tilt, hinged knees, the whole climb solved at once, fingers that grip by hold type, feet on their toes, a swing after a cut loose, numbers inside the range of the real climbs in `tools/climb-reference`. Built 2026-12-23, watched and approved the same day
- [x] A full human body beside the mannequin on the same climb (ADR-033): man in a snap fleece, woman in a hooded shell, picked 2026-12-23, at `/dev/human/index.html` on the dev server
- [x] Hands and feet meet the real shape of each hold (ADR-033): built 2026-12-24, looked at and approved, on the Problems page 2026-12-28
- [ ] Hands in flight: a finger still clips a hold in 0.9% of moving checks, and a hand hanging free can pass through one (ADR-033)
- [x] The man and the woman on the Problems page, with a switch that keeps the mannequin as a third choice (ADR-033): 2026-12-28
- [x] A jump that lands far from the lower hand was touchy: the body leaped about 70 cm in a frame. 2026-12-31, limbs left behind let go when they run out of reach (ADR-034)
- [ ] An arm passing its own shoulder in a jump whips for a frame or two (2 of 32 climbs, ADR-033)
- [x] Better feet in the beta solver (ADR-033, after the body): both feet share one hold in 9 of 19 steps of a V4; priced 2026-12-29 (ADR-029)
- [x] The solver reaches as wide as the climber is tall (ADR-029): 2026-12-30, 175 cm in place of 199, from shoulder joints measured on 22 climbers and a closed hand
- [ ] The solver's hip joints are too wide (ADR-029): 0.191 of height apart, 0.096 on 22 climbers
- [ ] A beta a climber would use (ADR-029, amended 2026-12-29), seen on the Problems page 2026-12-28 as crossed legs, a foot in the air and a body that floats up
  - [x] Prices on matched hands, feet sharing a hold and crossed feet: 2026-12-29. With crossed hands and the right reach (2026-12-30), hands match in 33% of steps, from 64%, and feet share a hold in 4%, from 34%; feet on nothing rose to about half, all on vertical or slab
  - [x] Feet that press on bare wall on vertical and slab: 2026-12-30, a foot on nothing in 11% of steps, from about half
  - [ ] A climber watches a few climbs with feet on the wall: watched 2026-12-30 on a wall with turned panels, not passed, see the next item
- [x] The ring round the next hold sank into a panel turned to the side: 2026-12-30
- [ ] **Next.** The body goes through panels turned to the side: the solver, the motion and the grip know how far a panel leans but not where it
  faces, and keep the body off the plane of the nearest hold, not off the panels. With one panel turned 35 degrees a joint is over
  1 cm inside the wall in 5% of frames, 17 cm at worst, mostly knees; none on the flat wall every check so far ran on. Changes grades.
  Measured by `tools/calibrate/insideWall.ts`. Decided in ADR-034, three rounds, each watched by a climber
  - [x] Round 1, panels: the body faces the panels in use and keeps off them, 2026-12-30. Inside the wall in 0% of frames at 35 degrees either way, from 12 and 15%; the flat wall is unchanged
  - [ ] A climber watches a few climbs on turned panels, on the corner test wall (`apps/web/dev/corner.html`)
  - [x] No foot near or above the lower hand, no hips above it: 2026-12-31 (ADR-034). BetaMove agreement 0.932, from 0.923
  - [x] The climber keeps off himself (ADR-034): 2026-12-31, in 0.3% of frames on the flat wall, from 7%. Measured by `tools/calibrate/offItself.ts`
  - [ ] The same on an inside corner: 0.9% of frames, limit 0.5%, mostly shin through shin
  - [ ] **Next.** The body has weight (ADR-035), seen by two people 2026-12-31: the feet float, the body rises like an elevator, and a crux jump looks superhuman.
    Measured by `tools/calibrate/weightless.ts`
    - [x] Round 1, balance per stance, hips under the holding hand and weight shift before a reach, same betas and grades: 2026-12-31. Hips above the lower holding hand in at most 0.5% of frames, from 4 to 6%
    - [ ] Round 1, the shins still go through each other: over 2 cm in 0.6 to 0.8% of frames (limit 0.5%), and 2 jerks of 8.1 cm on the inside corner (limit 0)
    - [x] Round 1, the signs of gravity, same betas and grades: 2026-12-31. Push from the legs, still point at the catch, sink onto the hold, and a jump that holds nothing falls within 0.1% of gravity
    - [ ] 4 of 332 moves take 4 to 8 s, as before ADR-035: a move too fast for a joint is given longer even where time does not help
    - [ ] Light, medium and strong side by side on one climb, picked by two people, then both corner walls watched
    - [ ] Round 2, grade: the weight on the hands replaces the 42% foot share and the barn-door cost
    - [ ] Later: the swing when one foot comes off, and what each hand and foot carries on the page
  - [ ] Hands match in 48% of steps (limit 35%), and V7 lands up to 1.28 grades short (limit 1), both since the rule on feet and hips
  - [ ] Round 1, side-on: one hip turned in, on every wall, and the style lean
  - [ ] Round 2: bridging in an inside corner
  - [ ] Round 3: layback on an outside corner, with the bare edge as a hold the problem allows
- [ ] The climber's look, asked for 2026-12-30, after the collisions: cloth and hair that move, light that changes, a little motion blur,
  an entrance when a climber is shown or switched. All four picked, rendered options on the climber shown first; light and shading comes first
  - [ ] A foot crosses to a hold past the one pressed on the wall in 3% of steps: the pass that places the feet does not price it
- [ ] Loader animation for the 30 s setting wait: drafted first, final drawn by hand
- [ ] Proposing a wall with its own sections for a problem (the builder's second mode)
- [ ] Rate 20 generated problems on the real wall (DeepRouteSet protocol): at least 19 reasonable and 16 high quality (PRD success criteria)
- [x] Angle as a difficulty input (2026-12-07): each hold's surface angle, facets included, feeds the grade and the generator's fitness (`toGenWall`)
- [x] Difficulty assessment (2026-12-07): the card names the crux in words; How the grade works shows each factor's part and adjustable weights
- [ ] Climber height and ape index controls on the Problems page (default 175 cm, +0)
- [ ] Settings control for the grade scale, V or Font, one shown at a time
- [ ] Generator refusal reasons as codes the page can translate (today the page shows a generic line and the nearest grades)
- [x] Style preferences (2026-12-07, ADR-027): Random, Crimps, Slopers, Dynamic beside the grade on the Problems page
- [ ] User feedback loop (rate routes to improve fitness function)
- [ ] Hybrid Genetic-WFC for better constraint handling

---

## Scan

- [x] Teaser page (/scan) while the pillar is built (2026-08-13)
- [ ] Train YOLOv8 on Kaggle climbing hold dataset
- [ ] FastAPI endpoint for image upload
- [ ] Auto-detect holds from wall photo
- [ ] Color-based route detection (identify circuits/problems on the wall)
- [ ] Hold type classification
- [ ] Evaluate NVIDIA MotionBricks for the animated beta (https://nvlabs.github.io/motionbricks/, found via r/TopologyAI 2026-08-17). A generative character-animation model: one backbone over ~350k motion clips, quoted at 15k FPS and 2ms latency, combining locomotion, style and interactions from "smart primitives" instead of a hand-built animation graph. Code and pretrained checkpoints are out. Caveats worth checking before betting on it: the release is a preview (an interactive G1 demo plus a synthetic training pipeline), the full version was said to be about a month out, and the demos read as physically plausible bumbling rather than directed movement, which is the opposite of what a beta needs. The climbing case is also far outside its locomotion training distribution.
- [ ] Beta generation: given a detected problem, generate a movement sequence and demonstrate it with an animated climber character. PRD: `docs/prd/scan.md`. The sequence has to look like a body actually moving, so the solver leans on physical constraints (reach, balance, center of mass over the feet) the way Endorphin-style motion tools do, not on keyframes alone.
- [ ] Wall angle auto-detection from photo

---

## Platform and later

### V2: Social & Sharing

- [ ] Supabase auth integration
- [ ] Save walls to cloud
- [ ] Public wall gallery
- [ ] Share routes with link
- [ ] Embed widget for gyms
- [ ] Comments / beta sharing
- [ ] Route difficulty voting

### Safety and legal

- [ ] Build-safety notice (about page or its own page, all three locales): the app designs walls, it does not certify them. A real wall's material, fixings, backing structure and foundation depend on load and construction, and federal, state, municipal and international standards govern them. Anyone building from a design here needs a qualified professional. Wording needs a check by someone who knows the local rules before it ships.

### V3: Advanced

- [ ] Body type consideration (height, ape index, wingspan)
- [ ] T-nut layout planning for blank walls
- [ ] Export to shopping list (hold brands/links)
- [ ] Training plan generator based on weaknesses

### V4: Game (maybe separate project)

- [ ] "Type to Crimp" climbing game
- [ ] Matter.js physics for ragdoll climber
- [ ] Leaderboards
- [ ] Daily challenges

### Now: THPS art direction rollout (ADR-005)

- [x] App-wide design iteration (2026-09-17): app study A, Gym poster, with Cream
  paper across landing, editor, About and Scan, with matching cream control surfaces.
  Shared navigation, saved theme choice,
  and compact mobile editor controls. Scene lighting stays separate from chrome;
  wall study B remains the target for the next rendering increment.

- [x] Tokens + primitives (2026-08-11): Clash Display headings, sharp radius, Button restyled with offset shadows; success/error foregrounds flipped to ink (white-on-green was 2.28:1)
- [x] Palette v2 (2026-08-12): industrial blues/beige replaces hot orange (eye strain; corrected contrast math also showed orange display on light at 2.97:1, under the 3:1 large bar). Matrix recomputed after fixing an sRGB threshold bug in the checker.
- [x] Scene render spike (2026-08-12): toon cel shading + inverted-hull ink outlines vs improved PBR rig, switchable via SCENE_STYLE (toon default). Wall got T-nut grid + plywood seam texture. Fixed two pipeline bugs found on the way: GLBs shipped without NORMAL attribute (hemisphere light rendered them black; flat look overall) and grip bump/roughness maps sampled on UV-less GLB geometry.
- [x] Editor loading overlay + full model preload (2026-08-12): no more procedural flash when placing holds
- [x] Toon band tuning, editor chrome (sticker hold-type selector, sectioned sidebar), landing poster restyle, about restyle + content refresh (2026-08-12)
- [x] Landing shoe cel-shaded via shared lib/three/toon.ts; poster titles settle on white + ink shadow (2026-08-12)
- [x] Volume GLB variants (2026-08-13): 7 original models from Blender headless (tools/holds/volumes_blender.py), three families: asymmetric tetras, beveled rails, tri-blade stars; procedural wedge stays as fallback
- [x] Landing restyle (shoe scene stays, poster treatment around it)
- [x] About restyle
- [x] Editor chrome restyle (header, sidebar, overlays)
- [ ] HUD banner on route generation (blocked until generation exists). The "BLOCKED" collision stamp was cut 2026-08-14: the red hold already says it, and stamping every refused click gets old.
- [ ] Copy pass: light slang at key moments, all three locales
- [ ] Shaping session for the points/combo system (blocked until shaped; no score feedback before then)

### Nice to have (no priority)

- [ ] AR mode (see routes on real wall via phone camera)
- [ ] Integration with MoonBoard/Kilter APIs
- [ ] Progress tracking / send log
- [ ] Offline PWA support
- [ ] Mobile app (React Native)
- [ ] Collaborative real-time editing
- [ ] 3D grade tags on the wall (BHToolset grade tags pack is in the same Printables catalog)

---

## Ideas Parking Lot

*Random ideas, might be good or bad:*

- Voice-controlled route setting ("add a crimp at top left")
- Integration with climbing gym management systems
- Route comparison tool (overlay two routes)
- "Remix" feature: modify generated routes slightly
- Difficulty progression generator (V2 -> V3 -> V4 sequence)
- Hold wear simulation (older holds = more polished = harder)
