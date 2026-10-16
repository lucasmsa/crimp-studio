# ADR-015: Hold shape and finish are separate choices

## Status
Accepted; implemented 2026-10-03. PRD: `docs/prd/hold-styles.md`.

Amendment, on implementation: selecting a hold arms its type, model and family
(ADR-008) but not its look. Arming colour from a selection would make every hold
placed after clicking a red one red, which reads as the editor changing the brush
behind your back. Clicking a LOOK control with holds selected still arms it.

## Context

Three candidate volume looks were modelled (plywood, fibreglass, macro) and all
three should be available. They differ in shape and in surface. The BHToolset
holds have one shape each, so a single "style" option would mean a different
thing on a jug than on a volume. The rail and hold popover (ADR-008) already carry
type, model and colour, and more style options are expected.

## Decision

- Shape stays in the model variant. Volumes gain families as sets of variants
  with the same six shapes and footprints. Plywood keeps the existing variant ids;
  Fibreglass and Macro add new ones. The MODEL row shows family tabs above the
  shape chips, and RANDOM rolls within the family.
- Surface is new per-hold data: optional `finish` (`plain`, `dualtex`, `wood`) and
  `chalk` (boolean). Absent means plain and unchalked, so the document version
  does not change. Wood tones live in the existing `color`; choosing a non-wood
  colour sets the finish back to plain.
- Colour, finish and chalk sit in a collapsible LOOK row whose state is a
  per-browser preference. New style options join LOOK rather than the top rows.
- Finish textures are generated on canvas in code from a pool seeded by hold id,
  as the wall texture is. Rejected: CC0 photo textures, which add download weight
  and fight the toon look.

## Consequences

Old walls load unchanged and render the new Plywood volumes. Family switches never
need collision checks, since footprints match. Every finish must be tuned under
the toon shader, where fine detail can disappear. Validation grows two optional
fields, and an unknown finish is an invalid document like any other bad field.

## Amendment (2026-10-15): model and look move to the hold card

The rail carried tools, type, model with family tabs, and LOOK, and with Volume armed
it scrolled at 1440x900 (87px over). Three rail layouts and three ways of splitting the
controls between rail and card were rendered and compared; the pick was the split where
the rail keeps the type and the card carries everything after it.

- The rail shows tools, HOLD TYPE and Clear Holds. MODEL (family tabs, shape tiles,
  RANDOM as a text action) and LOOK (swatches, finish, chalk) are on the hold card only.
- A tap that places a hold selects it so its card opens; the card's picks change that
  hold and arm the next placement (ADR-008, amended the same day). Choosing what the next
  hold is now means placing one and dressing it.
- LOOK is always open on the card; the collapsible row and its per-browser preference
  are gone, since the card has the room the rail did not.
- Models are shown as pictures baked offline from the editor's own lights, toon
  materials and outline (`tools/thumbs/capture.mjs` against the development-only
  `/__thumbs` page). Rejected: a live 3D preview in the card, which would add a second
  WebGL context beside the wall's.
- Families and finishes are drawn, not photographed (2026-10-16, picked from rendered
  options): two-tone SVG glyphs, an ink outline over the material colour, in
  `config/holdGlyphs.ts`. Every family is the same box with one trait exaggerated (Ply:
  sharp corners and bolt holes; Glass: rounded edges and a gloss streak; Macro: a lumpy
  outline and pits). Rejected: crops of the renders, which at 16px left three identical
  grey discs. The fills sit in `colors.glyphs`, moved in lightness from their swatches
  so the outline clears 3:1 in both themes, idle and selected.

