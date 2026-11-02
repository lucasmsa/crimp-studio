# ADR-023: Recesses and prows are built from a kit of boards

## Status
Accepted 2026-11-02. Supersedes ADR-021's leaning sides, its Front slider and its
continuous depth and tilt. ADR-021's box stands: flat sides, a front hinged on its bottom
edge, the whole box within 60cm of the sheet, crossings refused past a joint, the
refusal reasons and the camera rule.

## Context

On his own wall (2026-11-02) Lucas found the rebuilt recess odd for three reasons: the
sides lean in like a funnel, they read paper-thin, and any depth or angle is possible,
so nothing reads as a standard part. He pointed at Bygga (github.com/Nutlope/bygga),
which generates IKEA furniture from fixed board sizes and draws it like the assembly
manual: boards with visible thickness, crisp ink edges, flat fills.

Every surface of the wall is drawn as a 24cm slab, sides included. A recess side's slab
runs outward into the wall, behind its neighbour, so none of its thickness shows, and
the neighbouring panel's cut edge lies in the side's own plane for its first 24cm.

## Decision

**Sides are square, or lean by a preset.** Each side stands at 90 degrees to the sheet
on its edge of the opening, so the front is the size of the opening. Square alone read
blocky on a whole-wall recess, so two fixed leans, 15 and 30 degrees, give a funnelled
box when one is wanted; a lean that would leave the front under 40cm across is refused.
A shape is depth, tilt, an optional `lean` (absent when square) and side paint.

**Sizes come from a short list.** Depth is 0 or 5 to 60cm in 5cm steps, in or out.
Tilt is 0 to 30 degrees in 5 degree steps, top in or out, still hinged at the bottom
edge and still inside the 60cm box. (First built as 10cm and 15 degree steps; on his
wall Lucas found the jumps too large, and at 15 degrees no front taller than about 2m
could tilt at all.) The sliders step through these values and a saved shape with any
other value is refused.

**The parts read as boards.** A shaped panel's front and sides are drawn as 18mm
plywood boards, each with the editor's ink outline, so the box reads as assembled
parts. A side is drawn in front of the neighbouring panel's cut edge, which shares its
plane. Collision keeps the 24cm solid behind each surface: the frame is still there.

**A cut goes through a box.** ADR-014 locked cuts anywhere on a shaped branch. A cut
only renumbers the edges of the panel it splits, so the lock now covers merging alone:
the piece on the hinge's side keeps the box, rebuilt on its smaller opening, and the
far piece starts flat. Side paint and holds follow their side to the edge it now runs
along, a hold shifted by however much of the edge's start the seam took. The cut is
refused when a side carrying holds would lose its whole edge, when the rebuilt box no
longer validates, or when the front is tilted, since a tilted front is not laid out in
the panel's frame. A seam drawn on a box's side is refused; on its front it runs across
the whole opening.

**Saved shapes convert on load** (document version 6). Depth rounds to the nearest
5cm and tilt to the nearest 5 degrees, halves away from zero, and a lean to the
nearest of square, 15 and 30; version 4 shapes go straight to the kit, their triangle holds and paint moved
as before. A shape that then fails validation loads flat, and loading says how many
shapes changed.

## Consequences

- The Front slider goes; a funnelled box is one of two fixed leans, chosen with a button.
- Every box is one of 12 depths each way x 13 tilts x 3 leans per opening, sizes a builder cuts.
- Boards are a drawing: holds, collision and the overlap rules see the same surfaces.
