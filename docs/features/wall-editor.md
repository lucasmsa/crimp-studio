# Wall editor

Current behavior of the 3D wall editor (`apps/web/src/pages/editor/`). Ported from the
retired OpenSpec specs (see ADR-004) and updated to match the code. When behavior
changes, update this doc in the same PR.

## Wall surface

- The wall is a tree of hinged flat panels (ADR-006), 400cm x 500cm of plywood to start.
  One root face means a flat wall; cutting adds faces hinged on the seam. Bending
  preserves plywood, not height, and the root face's bottom edge is pinned to the floor.
- Each face is a convex outline in its own frame, with its seam along the u axis, and a
  child names the parent edge it hinges on (ADR-010). Every face bends about its own seam
  with one rotation; a level seam tilts, an upright one yaws. Panels are extruded from
  the outline, collision runs on convex prisms, and a hold is clamped into the outline
  shrunk by its own footprint, so a hold beside a slanted edge stays on plywood. Saved
  walls from before this (document version 1) migrate on load.
- Each face carries its own `color`, so neighbouring panels can be painted differently.
  A cut gives both halves the paint the panel had. Defaults come from `colors.ts`.
- Store model: one `Wall` with `id`, `name`, `width`, `height`, `faces`, `holds[]`.
  Holds use resolved climbing-surface coordinates (`faceId`, `u`, `v`), including
  the generated sides of a prow or recess.
- Wall resizing (ADR-020): in Shape Panels, the left, right and top sides each carry a
  square handle at their middle. A drag moves that side of the whole wall in 5cm steps,
  every panel on it together; seams meeting the side extend along their own line and a
  bent top panel grows along its slope. The bottom stays on the floor. Width runs 1 to
  20m and height 1 to 8m; a panel narrower than 40cm or a shaped panel refuses it. A
  shrink takes off the holds it leaves off the plywood, red and counted in the chip
  beside the handle first, and one undo brings everything back. Arrow keys on a focused
  handle move it 5cm a press. `width` and `height` are the flat sheet's span.
- Panel angles are per-face and animate as springs on the angles, rebuilding the tree
  each frame so no seam cracks mid-animation.
- A panel is 24cm thick (`WALL_DEPTH`): the plywood plus the frame behind it, which is
  what a gym wall shows at its edges. At 8cm the edge read as card stock wherever the
  wall was seen near edge on. The slab extrudes backwards from the surface at z=0, so two
  panels bent apart fold on both front surfaces rather than leaving a wedge.
- Two-tone light (ADR-022): a warm key with soft PCF shadows, aimed at the middle of
  the wall with its shadow box fitted around all of it and refitting as the wall changes,
  over a cool fill, so shade and the far sides of a box read cool. Panels cast, holds
  receive. Shade on panels is drawn with ink hatching fixed to the plywood, fading on
  far panels. Post-processing: composer multisampling, SMAA, subtle vignette.

## Hold system

- Six types: `jug`, `crimp`, `sloper`, `pinch`, `pocket`, `volume` (`HoldType` in `packages/shared/src/types.ts`).
- All six types render GLB models from the BHToolset packs (see `tools/holds/`), preloaded
  at editor mount, listed in `config/holdModelConfig.generated.ts`: crimp 6, volume 18
  (three families of six, see Hold styles), and
  four each for jug, pinch, pocket and sloper. A hold with no model recorded falls back to
  the procedural geometry in `utils/holdGeometry.ts`. Per-type size and z-offset live
  in `config/holdGeometryConfig.ts`.
- Holds are sized from real ones: a size-10 jug is 15cm on its long side, crimp 8cm,
  sloper 20cm, pinch 12cm, pocket 10cm. Nothing draws below 19cm
  (`LEGIBLE_FOOTPRINT_CM`): at the default framing of a 4m wall on a 1440px screen a
  centimetre is about 1.3px, so an 8cm crimp would be 10px and need a zoom. With the
  floor every hold is about 24px or more. Volumes keep the size they were modelled at
  (30cm to 1.15m). The collision box follows what is drawn, and saved walls re-measure
  their holds on load, so older walls shrink their holds in place.
- Holds resize from a third of the default size to three times it, in 12 steps each way
  of about 1.096 (ADR-019). One selected hold shows four corner handles, square, white
  with an ink edge and a constant size on screen; dragging one scales the hold around
  its middle, snapped to a step, red with whatever it would hit, and the release keeps
  the size or springs it back. `+` and `-` resize every selected hold one step, all or
  none; a refusal or an end of the range says so in the rail's hint line. A volume
  resizes with its holds, which keep their spot on their facet; those that no longer
  fit come off on release, counted in the hint line and tinted red while a handle is
  out. A hold placed or dropped on a volume facet too small for it takes the largest
  smaller step whose ring fits, down to the smallest, and keeps that size afterwards.
- Render style is switchable via `SCENE_STYLE` in `config/sceneStyleConfig.ts`:
  'toon' (default; cel bands + inverted-hull ink outlines) or 'standard' (PBR rig).
  The wall carries a procedural T-nut grid + plywood seam texture in both styles.
- Material: `MeshStandardMaterial`, roughness 0.9, metalness 0.1, flat shading.
- Each type has a default colour in `colors.ts`, and every one of them is a value from
  `HOLD_SWATCHES`, so an unpainted hold always lights up a swatch in the card and the
  rail's legend dot matches the wall. A per-hold `color` overrides it, which is set only
  when a swatch is actually picked: an unpainted hold follows its type, so retyping a jug
  to a crimp turns it red, and a painted one keeps its paint (ADR-008).
- The rail carries the tools, the hold type and Clear Holds; model and look are on the
  hold card (ADR-015, amended 2026-10-15). The rail is 492px tall whatever type is armed,
  so it never scrolls at 1440x900.
- A tap that places a hold selects it, so its card opens on it. The card does not take
  focus, and while the hold just placed is the whole selection the next tap places
  again rather than letting go of it (`placedHoldId` in the store). The next placement
  uses the rail's type and the model and look last set in the card.
- The rail's type row and the card's model and look are both the brush and the
  selection's inspector (ADR-008). With holds picked by hand a type click retypes them
  and arms the next placement from the same click; with only the hold just placed
  selected, a type click arms the next tap and lets go of it instead of retyping it.
  Selecting a hold by hand highlights its actual type and model and arms what the hold
  is, so letting go of it leaves the brush where the hold left it.
- A type or model the wall has no room for is greyed out rather than refused after the
  click, with a not-allowed cursor and a tooltip saying why. A type is tested against the
  box that contains every model of it (`measureWorstCaseFootprint`), so whichever model
  it lands on will fit.
- `RANDOM` is a text action on the card's MODEL line. Each click rolls the selected holds
  onto a different model of their type and family that fits where they sit, never the
  one they already wear, and arms random for the next placement, which spreads models by
  hold id. It shows pressed while the next tap is on random; the tiles still say which
  model each selected hold is.
- Each type remembers its own model for the session (`variantByType` in the store), so
  switching type and back restores the pick. Not persisted across reloads.

## Hold styles (ADR-015)

- Volumes come in three families of the same six shapes: Plywood (`vol_*`, the ids
  volumes had before families), Fibreglass (`vol_glass_*`) and Macro (`vol_macro_*`),
  generated by `tools/holds/volume_styles/gen.py`. Every shape has the same bounding box
  in every family (`config/volumeFamilies.ts`).
- On a volume's card, MODEL shows family tabs above the shape tiles (TETRA, SQUAT, RIDGE,
  RAIL, RAMP, BOX). A tab rebuilds each selected volume in the family, keeping shape,
  spot and footprint, as one undo step, and arms the family. RANDOM rolls within a
  hold's own family. Selecting one volume arms its family. Other types show their own
  models as tiles (BUCKET, SCOOP, ...) with no family row.
- Every model is shown as a picture baked from the editor's own rendering:
  `tools/thumbs/capture.mjs` opens the development-only `/__thumbs` page once per model
  (the list comes from `buildThumbCatalog`) and writes WebPs at 128, 256 and 384px to
  `apps/web/public/thumbs/`. The card loads them lazily, so the editor's first load does
  not grow, and draws no 3D of its own. Re-run the script after changing a model or the
  toon rig.
- Families and finishes lead their buttons with a drawn glyph from
  `config/holdGlyphs.ts`: an ink outline in the button's text colour over a material
  fill from `colors.glyphs`, so a selected button flips the outline with its label.
- Every hold has a finish (`plain`, `dualtex`, `wood`) and a chalk flag, absent meaning
  plain and clean. Wood keeps a wood tone (birch, beech, oak, walnut; nominal values in
  `WOOD_SWATCHES`) in `color`: picking Wood brings one along, a colour that is not a wood
  tone returns the hold to plain, and leaving Wood gives the type's colour back.
- LOOK is on the hold card, always open: round 22px colour swatches (wood tones when the
  finish is Wood), the finishes as three buttons each led by a crop of the finish on a
  jug, sized to their words so "Dupla textura" fits on one line, a chalk toggle led by a
  chalked crop, and "Chalk every hold" and "Dual-tex every hold", each one undo step for
  the whole wall. A pick changes the selected holds and arms the next placement
  (ADR-008). Selecting a hold does not arm its look, so selecting a red hold does not
  make the next ones red. The card is 320px wide; at 288px the pt-BR and es-MX finish
  row needed 283px of 260.
- Finishes render under the toon shader only (`SCENE_STYLE` 'standard' ignores them).
  `utils/holdSurface.ts` box-projects UVs in the hold's own frame, so dual-tex grit stays
  on the upward faces as the hold turns. `utils/finishTextures.ts` draws grit, wood and
  chalk on canvas, three of each, shared by hold id, so texture memory stops at nine
  however many holds there are. Grit is drawn coarser than real grit; at the default
  framing real grit would average out to flat colour. Chalk is sized per hold: each hold
  takes the smallest of `CHALK_TILES_M` its footprint fits in, so a jug and a volume each
  carry the whole cloud field once. A tile size is a clone of a pooled drawing sharing
  its image, not a new canvas.
- On desktop the rail's chips are 32px (36px on phones).
- Hold outlines ignore the faces in a hold's base plane when they average normals
  (`lib/three/outline.ts`, wall-mounted meshes only): the base is never seen, and as the
  largest face it tipped the rim's stroke into the wall.

## Editor chrome

- Gym poster uses the Cream paper palette: matching cream background and surfaces,
  and deep blue text and actions. New visitors start in light mode; saved dark or
  system preferences remain available through the shared navigation.
- On phones, the toolbar keeps undo, redo and Save visible; More opens New and Load.
  Opening a file dialog closes the menu. Tools form a horizontal row with a separate
  options toggle, and selection controls sit in a scrollable bottom card with a close
  button. Desktop retains its left rail and selection card on the right.
- The canvas owns the screen. Chrome is the header, a tool rail down the left, a status
  strip along the bottom, and whichever popover the selection calls for (PRD
  `docs/prd/editor-surface.md`).
- Tool rail: place holds, select holds, shape panels, blade, or trim, which is what a click on the wall
  aims at. It collapses to icons and remembers that across sessions. The armed tool's own
  settings sit under it, so hold type and model appear with the holds tool, where they
  double as the selected hold's controls.
- Blade and trim (ADR-011, ADR-024): press a panel and drag. The press snaps to the nearest
  crossing between T-nuts (15.25cm grid) and the seam turns in 15 degree steps toward the
  cursor, running out to the panel's border both ways, drawn on the plywood with a degree
  chip at the cursor end, in ink where it can be cut and red where it cannot. Release
  commits; a tap with no drag selects the panel; Escape cancels. A refused seam says why in
  the chip. Both tools refuse a seam through a hold; blade also refuses one that would split
  the hinge a child panel hangs from, while trim takes that panel with the offcut. While such
  a blade seam is drawn, that panel is hatched red and its hinge drawn red, and the chip says
  to angle the seam to miss the hinge. Blade hinges the far
  piece on the seam; it opens a few degrees and settles flush while its seam flashes, and
  is selected. Trim throws the far piece away with its holds and every panel hinged on it.
  During the drag the offcut and every panel going with it are hatched in ink, not the
  refusal red, and the chip counts what goes ("Takes 1 panel, 8 holds"); the offcut falls
  away on release and undo brings everything back.
- On a panel whose branch carries a prow or recess, both tools still draw the seam, in
  red, and the chip says the branch keeps its seams. The press holds the camera rather
  than orbiting it, and release cuts nothing.
- Status strip: hold count, panel count, and the profile readout (height, reach, plywood).
  The readout comes from settled resolved surfaces, including generated sides,
  rather than the animating geometry.
- The selection's controls sit in a card parked in the canvas's top right corner, with a
  cord hanging from it to whatever is selected. A card that follows its subject ends up
  over the wall it is editing; the cord keeps them connected instead. It is a verlet rope
  simulated in the DOM (`SelectionPanel/utils/rope.ts`), pinned at the card and at the
  subject's projected point, so it sags, lags and swings as the wall moves or the camera
  turns. Focus moves into an open card and Tab cycles within it. It is drawn as two
  strokes, 3px of ink under a 1.25px line (`config/ropeStyle.ts`).
- Tool rail, status strip and selection controls read the store through selectors for
  their data and actions, rather than subscribing to every store change.

## Interactions

- Click wall (holds tool): place hold of selected type at click position. Positions stored
  in cm in the selected climbing surface's local frame.
- Click wall (panels tool): select the panel and fill the card: angle presets, a degree
  stepper, panel colour with "Paint every panel this color" (every front and every prow or
  recess side, one undo step), merge down. Selecting also draws the hinge on the panel, and
  dragging a panel turns it about that hinge (ADR-013). Both are behind `?bend=` on the
  editor URL: `hinge`, `drag`, `both` (default) or `off`. Cutting is a drag on the wall with blade or trim
  armed, not a button here. A preset the wall cannot reach is disabled, and the stepper
  stops where the plywood does (ADR-007). The card reads two
  numbers: the bend about the seam, which the stepper sets, and the steepness from
  vertical, measured off the face normal. On a level seam the presets are steepnesses
  (slab, vertical, overhang, roof); on an upright one they are bends (corner in, flush,
  prow, side wall); a slanted seam offers none. Merge down is disabled, with the reason,
  when the piece no longer spans the whole edge it hinges on: the union would be an L.
- Click hold outside Select: select that hold. Selected holds get emissive glow, slight scale-up,
  and the card shows its colour, rotate and delete. A hold that stopped a bend flashes red
  for a moment.
- Drag (panels tool): dragging up increases the bend and down decreases it, regardless
  of camera view. The panel stops where it meets a panel, a hold or the floor. Orbit
  locks on press; bending starts after the tap slop, so a tap still selects. Release
  applies the final pointer position. A drag is one undo step even with pauses, and
  separate drags remain separate edits. Escape, pointer cancellation and window blur
  restore orbit while keeping the last legal angle.
- Click empty canvas or press Escape: the card and its cord go. Clicks on the card do not
  count as clicking empty canvas.
- Drag: the hold follows the pointer, onto whichever panel is under it, so dragging across
  a seam hands it to the neighbour and it re-poses with that panel's angle. Past the edge
  of the wall it clamps to the panel it is over. A drag is a preview and only the release
  commits it: while the hold is somewhere it cannot be let go, it and whatever it sits on
  both go red, and letting go there springs it back where it was picked up (ADR-007,
  amended). Orbit controls are disabled during a drag and re-enabled on release.
- A drag ends without landing when the window loses focus, the pointer is cancelled,
  Escape is pressed, or undo or redo runs mid-drag: the hold springs back, and redo is
  kept.
- Keyboard: R rotates by the configured step, + and - resize one step, Delete/Backspace removes, Escape deselects,
  WASD/arrows nudge one T-nut, 15.25cm (four with Shift), clamped to bounds, F frames the whole wall.
  None of them fire with Cmd, Ctrl or Alt held, so Cmd+R, Cmd+S and Cmd+A reach the
  browser. Enter is left alone because it activates whatever control the popover has
  focused.
- Placement animates scale 0 to 1 with a spring; hover scales up with a spring and shows the grab cursor, grabbing while carried. Hover scale is suppressed while any hold is being dragged.
- Camera: orbit constrained to polar 30 to 120 degrees, azimuth +-45 degrees, zoom 2m to 15m.
- Two things move the camera, and they own different halves of the shot. The framing
  (`useEditorCamera`) sets the orbit target and how far back the camera sits, refitting
  when the profile changes shape. The swing (`useSelectionSwing`) sets which direction it
  sits in: selecting a panel more than 35 degrees off square turns the camera toward it,
  as far as it takes and no further, stopping at the orbit limits for a roof or an arete.
  A pointer down on the canvas cancels the swing for good, and deselecting hands back the
  direction the camera had before it. It fires on selection and on a bend preset, not on
  stepping or dragging a bend.
- Reset view in the header, or F, turns the camera back to straight on and fits the whole
  profile. The fit uses the horizontal field of view on portrait screens, so a phone sees
  the full width of the wall.
- Right-drag and middle-drag pan in every tool, Select included; the wheel zooms.
- Space held is the hand, as in an image editor: a left drag pans in every tool, with a
  grab cursor, grabbing while the drag lasts. While the hand is out, no hold, panel or
  selection gesture sees the press (R3F's raycast is off) and the placement glow hides;
  a pan that started on Space keeps going if Space is let go before the button. Space
  pressed during another drag does nothing, Space with Cmd, Ctrl or Alt is left to the
  browser, and window blur puts the hand away. Text fields, text areas, lists and
  editable text keep Space. On a focused button a plain Space tap still presses it,
  and a release after a pan does not (`useHandPan`, `utils/handPan.ts`).

## Selecting several holds

- Select in the tool rail makes a mouse or touch drag on empty space or an
  unselected hold draw a screen rectangle.
  On release it replaces the selection with visible holds whose centers are inside
  the box, including across panel seams. A hold partly inside counts when its center
  is inside. Occlusion uses actual rendered geometry; hidden holds and holds outside
  the camera view are excluded.
- A tap selects the visible hold under the pointer; an empty tap clears selection.
  Tapping a selected hold preserves the group. Box selection does not place or move
  holds or orbit the camera. Escape, focus loss,
  pointer cancellation or a second touch cancels an unfinished rectangle. Switching
  tools or changing the wall also cancels it; switching tools clears selection.
- The existing hold card shows the count, model, LOOK, Rotate and Delete. Mixed colors
  show no active swatch. Painting affects the selected group, and Delete removes it
  together. Each action is one undo step; undo/redo selects surviving affected holds.
- Shift-drag draws the same rectangle from Place Holds, without switching tools, and
  from Select while holds are selected, replacing the selection. Shift turns the
  cursor to a crosshair as soon as it is held.
- Cmd (Mac) or Ctrl builds on the selection, in Select and in Place Holds: Cmd-click
  adds a hold or takes it out, and a Cmd-drag box adds its holds. This is how the
  scattered holds of one problem end up selected together.
- The hold card offers "Select all holds this color" whenever the selection shares one
  colour, which picks up the rest of a problem from any of its holds. With the problem
  selected, a swatch repaints all of it as one undo step.
- A hold whose centre ray runs down its bolt hole still counts as visible: when the
  centre looks covered, sampled points of the hold's own surface decide.
- With holds selected in Select, or two or more selected in Place Holds, the whole
  canvas shows grab: a drag anywhere shows grabbing and moves the entire group. Holds
  sharing a panel slide together by the pointer's travel measured on that panel, so
  their real spacing does not change with perspective. A hold that would slide off its
  panel drapes onto the plywood under its own screen position instead, which is how it
  crosses a seam or lands on the side of a prow or recess. A hold re-measuring itself mid-drag
  does not cancel the carry. A tap on a selected hold keeps the group, a tap on
  another hold selects it, and a tap on empty space clears the selection and brings
  the crosshair back. One selected hold in Place Holds keeps its own drag.
- Group movement does not clamp members independently. If any hold cannot fit on
  its target panel, overlaps a hold or wall solid, or has no wall beneath it, the
  whole group turns red. Releasing rejects the move and restores every member.
- A valid release commits one undo step. Previews never enter the saved document;
  movement, paint and deletion persist through the usual wall storage. Escape,
  focus loss, pointer cancellation, lost capture, another touch, a tool change or
  history cancels a pending drag and restores camera controls.
- Rotate in the card, or R, turns every selected hold 10 degrees on its own bolt.
  Positions stay put; each hold is re-measured and pulled back inside its panel edge.
- With a selection in Select, the rail shows hold type and the card shows model. A type
  click retypes every member not already of that type. Model and RANDOM apply only when
  all members share a type; a mixed group's card shows "Mixed types" until a type click
  unifies it. A model click gives every member that model; RANDOM rolls each member
  onto its own different model, so a group comes out varied, and arms RANDOM for the
  next placement.
- Rotate, type and model changes are all-or-nothing. Every changed member is checked
  against the wall with all the other changes in place, so two members cannot each
  fit beside the other's old footprint and then collide. An option that would fail
  for any member is greyed out with a not-allowed cursor and a tooltip. Each change
  is one undo step.
- Selection uses one canonical ID list; single and group drag previews use one
  carried-holds list. Neither is saved. A group sharing one type arms that type in
  the rail, like a single hold does.
- A group may hold holds bolted to volumes (ADR-018). One whose volume is in the
  group rides it; any other lands on the volume facet or plywood in front under its
  own screen position, seated as a single carried hold would be. A facet of a
  volume the group is moving never takes a member.
- A volume's model or family swap re-seats its holds on the new model's facet under
  each one and takes off those with none, or that no longer fit (ADR-018). Hovering a
  tile or family tab names the count on the hold card and tints those holds red; the
  click says how many came off. A swap to Macro takes them all.

## Local prows and recesses

- A shaped panel is a box built from a kit (ADR-021, ADR-023). Selecting a front in
  Shape Panels exposes Depth and Tilt, each read out as what it does: "40 cm in", "15 deg
  top out". Depth steps by 5cm to 60cm out (a prow) or in (a recess). Tilt steps by 5
  degrees to 30, turning the front on its bottom edge, positive bringing the top toward
  the climber. Sides stand square on the opening, so the front is the size of the
  opening, unless the Sides buttons lean them in by 15 or 30 degrees; a lean that would
  leave the front under 40cm across is greyed out, with a note saying it does not fit.
  The surrounding structural anchors stay fixed (ADR-014).
- No part of the box may sit more than 60cm off the sheet, so a tall front tilts little:
  each 5 degrees rises 8.7cm per metre of front. A 5m front 50cm in tilts 5 degrees top
  out, its top then 6.3cm behind the sheet; a 1m front 30cm in or out tilts 15.
- The front and each side are drawn as 18mm plywood boards with the editor's ink
  outline. Each side is one flat board on its edge of the opening (one per edge),
  accepting paint and holds; a hold must fit entirely inside it. Selecting a side shows
  its paint and Edit front, which selects the owning front's controls.
- A box and the panel beside it may meet only at their joint: neither climbing surface
  may pass into the other's plywood, and coplanar sheets may not overlap. Frames meeting
  behind the wall are fine. A box's own boards are one build and only meet at joints.
- While a control is held, the candidate appears without changing the saved wall.
  Off-surface holds, overlaps, floor penetration, a box too deep, a front too small and
  collapsing occupied sides show a conflict and red affected surfaces or holds. Release rejects that
  candidate; valid release creates one undo step. Escape, focus loss, pointer
  cancellation and leaving the editor discard the preview.
- Flattening resets tilt and lean and retains side paint for later extension. Remove
  side holds before flattening or reversing depth. Active shapes lock hinge bending;
  stored shape recipes also lock merging through their branch. Generated sides cannot be
  independently shaped, cut or bent.
- Blade and Trim cut through a box drawn on its front (ADR-023): the seam runs across
  the whole opening, the piece on the hinge's side keeps the box rebuilt on its new
  outline, and the far piece starts flat. Side paint and holds follow their side. The
  seam is refused, with the reason, when a side carrying holds would lose its whole
  edge, when the box would no longer fit, when the front is tilted, or when drawn on a
  side.
- Tilt waits for a depth, and says so under the sliders instead of only fading out. A
  focused run of arrow keys on one slider is one undo step; Escape from a slider drops
  an unfinished preview first, then closes the card.
- Panel contours are thin dark lines and the selected edge is pink. Camera framing uses
  signed resolved bounds so recesses and prows remain centered. Dragging a shape slider
  only previews, so the camera holds still; on release it eases only if the wall no
  longer fits the shot or its middle moved more than 60cm.
- Older saves load converted (document version 6): depth rounds to the nearest 5cm and
  tilt to the nearest 5 degrees, a lean to the nearest of square, 15 and 30,
  and version 4 paint and holds on the old triangles move to the side on the same edge.
  A shape that then fails validation loads flat, its side holds moved onto the panel
  where they were. The status strip says how many shapes changed until dismissed.

## Hold collision

- Panels, holds and the floor are oriented boxes in one world space, tested by separating
  axis in `packages/wall-geometry` (ADR-007). Two holds keep 1cm apart; anything involving
  plywood is tested for penetration alone.
- Each hold stores a `collisionBox` (half-extents plus depth, in cm) measured from its
  actual geometry: synchronously at placement via `measureHoldFootprint`, then refined by
  `Hold3D` from the mounted mesh. Fallback box is 15x15x10cm until measured.
- Placement into an occupied space is rejected silently, and so is a rotation whose turned
  box no longer fits.
- Holds bolt to T-nuts (ADR-025): a click, drag or move lands the hold on the nut nearest
  the spot whose hold stays whole on the panel; a group drag moves in whole nuts. Holds on
  volume facets are not snapped.
- A keyboard nudge that does not fit stops at the furthest T-nut on its way that fits. Crossing a seam stays
  all-or-nothing, since `u` and `v` mean different plywood on each panel. Drags no longer
  use this: they show rather than refuse.
- Changing a hold's type or model re-measures its box and pulls it back onto its face if
  the new box would hang off an edge (`utils/holdRefit.ts`), then refuses the change
  outright if it would land on a neighbour.
- Nothing illegal reaches the store, so the renderer, save files and the route generator
  read a wall that can be built.

## Saving and loading

- Walls live in this browser's `localStorage`, one key per wall plus one for the wall being
  worked on (`lib/walls/browserWallStorage.ts`). The `WallStorage` interface in front of it
  is async so a server can go behind it without the callers changing (ADR-009).
- The wall being edited is written 400ms after it stops changing and restored on the next
  visit, so a reload costs nothing. Nothing is written until that read comes back, or the
  empty wall the editor starts with would land on top of the saved one.
- SAVE WALL and LOAD WALL open the same card: a Radix dialog restyled to the poster
  chrome. SAVE writes into an existing slot or a new named one, LOAD opens one, and both
  list every wall with its name, when it was saved, its panel and hold counts, a delete
  behind a confirm, and a drawing of the wall.
- The drawing is the wall itself, three quarters on, generated from resolved surfaces when the
  row renders (`WallLibrary/utils/wallSilhouette.ts`): every panel as its outline, far ones
  first, with holds as dots in the colours they are painted, over the same room grey the
  scene uses. Nothing is captured or stored. Straight from the side was tried first and
  cut: a flat wall, which is most of them, came out as a line.
- Document version 3 saves the shape recipe, side colors and resolved hold attachments.
  Versions 1 and 2 migrate on load. Generated surfaces and shape previews are omitted.
  A hold's `finish` and `chalk` are optional and written only when set, so walls saved
  before them load as plain and clean without a version change; an unknown finish is
  refused like any other bad field.
- A save carries a version and what was chosen. Collision boxes are not saved: they are
  measured from the model, so they are measured again on load and a rescaled model does
  not leave a wall carrying stale geometry.
- Problems (ADR-026): a wall carries problems, each with a name, colour, seed, grade and
  its holds with roles (start, with one or two hands, hand, foot, top). A hold can sit in
  any number of problems. Deleting, trimming or merging away a hold drops it from every
  problem, and a problem left without a start or a top goes too; undo brings both back.
  Saves are version 7; older saves load with no problems, and a problem that does not
  read is dropped without refusing the wall. No editor UI yet.
- A save that does not parse or does not have the shape of a wall is refused with the
  reason, and the wall on screen is untouched. A broken entry is skipped in the list and
  left in storage rather than swept up.
- A saved wall whose holds overlap loads as it was saved, and the offenders flash red
  through the same `blockingHoldIds` a blocked bend uses. Refusing would strand a wall
  built under older rules; dropping the holds would delete work silently.
- Replacing the wall on screen (loading another, or New Wall) warns first, and offers to
  save it first. New Wall is a header button beside Load and Save, and always asks: it
  throws away the wall on screen whether or not the library has a copy, and autosave holds
  only the wall you are on. The card says which it is, so a wall the library already has
  is not warned about as if it were unsaved.
- If saving first or loading fails, the confirmation stays open with its error. The
  current wall stays in place, and retry and cancel remain available. Retrying dismisses
  the confirmation when the replacement succeeds.

## Test coverage

- Store actions, geometry factories, hold action utils, popover anchoring and placement,
  and the status readout formatting have unit tests (`__tests__/` folders next to the
  code). The face tree, its transforms and every legality query are tested in
  `packages/wall-geometry`.
- E2E flows exercised via Playwright MCP: place, select, delete, keyboard shortcuts, drag.
- Native Playwright with software WebGL also exercises prow controls, side holds and
  paint, rejected collapse, undo/redo, named save/load and reload.
- Playwright MCP also covers rectangle selection across prow surfaces, group edits,
  cancellation and persistence, plus native touch input and second-touch cancellation.
- Conventions in CLAUDE.md apply: every store action, hook, and utility gets tests before a feature is done.
