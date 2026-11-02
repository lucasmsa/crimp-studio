# ADR-021: Recesses and prows are built like boxes

## Status
Accepted 2026-10-29; leaning sides, the Front slider and continuous depth and tilt
superseded by ADR-023 (2026-11-02). Supersedes ADR-014's shape rules (depth, taper, tilt and the
triangular sides); ADR-014's structural anchors, surface ids, previews and side
paint stand. Implemented 2026-10-29 (document version 5).

## Context

A review on a real wall (2026-10-29) found a recess that the editor accepts and that
reads as broken. The panel is 8m tall and 2m wide, shaped at depth -200cm, front size
46% and tilt -25 degrees. Its front is about 1m wide and 3.4m tall, sitting 1.15m
behind the wall at its bottom and 2.61m at its top; each side is two triangles with
a crease between them. `validatePanelShape` passes it and the wall reports no
overlaps, so the faults are in the rules, not in code breaking them:

- Depth runs to 200cm either way, which reads as a cave, not part of a wall.
- Front size scales the outline about its centroid, from 20% to 150%. On a tall
  narrow panel that leaves long sloping sides, and above 100% the sides lean outward
  into an undercut.
- Tilt turns the front about a horizontal axis through its middle, up to 60 degrees,
  so the top and bottom move opposite ways and a negative value sends the top in.
- A front shrunk about its middle and then tilted cannot keep four flat sides, hence
  the triangles.
- The overlap check exempts every pair of surfaces sharing an edge when either
  belongs to a shaped panel (`pairIsExempt`), so plywood crossing at a recess's edges
  is never reported.

## Decision

**A shape is a box a builder could cut.** Each side is one flat plywood quad, standing
on its edge of the opening and leaning in toward the middle by the same angle as the
others. The front lies where those four side planes meet the front's own plane, so
every side stays flat for any convex opening and any tilt. Rejected: keeping the
triangles, which allow any front but show creases that read as folds.

**Front size is the lean.** The slider sets how far the sides lean in, and reads as
the front's width and height in cm. A tall narrow opening keeps a tall narrow front:
the margin is equal all round rather than a percentage about the middle. The sides
lean in only, never out, and the front is at least 40cm across (`MIN_FACE_SIZE`).

**Tilt hinges at the front's bottom edge.** The front pivots on its lowest edge, and a
positive tilt brings its top toward the climber, the sign the hinge angles already
use. Range 30 degrees either way.

**Depth is up to 60cm**, in for a recess, out for a prow: the depth of a frame behind
a gym wall.

**The sliders say what they do**: "Depth 45 cm in", "Front 120 x 340 cm", "Tilt 15 deg
top out". A value the wall refuses goes red with its reason, as shape previews do now.

**Crossings stop being exempt.** A shaped panel's surfaces and the panels beside it
may touch along their shared edge and nowhere else; plywood that crosses past the
joint is refused like any other overlap. The rebuilt recess on the reviewed wall is
rendered from three angles, with any crossing marked, before the change is called done.

**The camera holds still while a shape slider is dragged.** On release it eases only
if the wall no longer fits the view. The same rule covers a wall that grew long.

**Saved shapes convert on load.** Depth clamps to 60cm, the old front size becomes the
lean that gives the same front width, and tilt keeps its angle on the new bottom
hinge. A shape that no longer validates loads flat, and loading says how many shapes
changed. The document version goes up by one.

## Consequences

- Fewer shapes are possible: no undercuts, no caves, no fronts beyond 30 degrees. Every
  shape the editor allows is one a gym could build.
- A shape's recipe changes meaning, so saves migrate and some old walls lose a shape;
  the load message is the only notice.
- Sides that are single flat quads can carry larger holds than half-triangles could.
- Problem generation reads a recess's or prow's sides as ordinary angled surfaces.

## Settled while building (2026-10-29)

- **Depth caps the whole box, not just the hinge.** Every corner of the front stays
  within 60cm of the sheet. Measured at the hinge alone, a 7m front tilted 5 degrees
  in would sit 115cm deep at its top, the cave this ADR set out to stop. Tall fronts
  can therefore barely tilt.
- **The steepest lean is 60 degrees.** Past it a tilted front can dip below its own
  hinge. A 60cm box therefore narrows a front by at most 2 x 104cm.
- **What counts as a crossing.** Two convex flat sheets sharing an edge can only meet
  along that edge, so the crossing to refuse is in the plywood behind them: for a box
  and the panel beside it, neither climbing surface may pass into the other's 24cm
  solid, and coplanar sheets may not overlap. Frames meeting behind the wall stay
  allowed, or every recess would be refused. A box's own sheets are exempt at their
  joints: a tilted front meets a side at under 90 degrees by design.
- **Refusals name the rule:** `too-deep` and `small-front` join `degenerate`.
- **Migration measures front width at the hinge**, since a tilted box's front is a
  trapezoid. A cave that cannot shrink its front enough at 60cm takes the steepest
  lean and counts as changed.
- **The reviewed recess loads flat.** At 60cm deep its old front width needs a
  45 degree lean, and a 25 degree tilt top-in on an 8m front makes the sides cross
  before the top, so the shape fails as `degenerate`.
- **The camera needed no change.** A drag only previews, and framing reads the saved
  wall. At 60cm a release moves the profile's middle at most 60cm, for a full flip
  from prow to recess, and a refit needs more than 60cm or a cropped view
  (`useEditorCamera.test.ts` holds that flip still).
