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
