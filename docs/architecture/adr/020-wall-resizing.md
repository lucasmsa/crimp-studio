# ADR-020: Wall resizing moves whole sides

## Status
Accepted 2026-10-27. Implemented on `wall/resize` (2026-10-27).

## Context

Every wall starts at 400 by 500cm (`createDefaultWall`) and nothing makes it bigger;
Trim (ADR-011) is the only way to make it smaller. The wall is a tree of hinged flat
panels (ADR-006, ADR-010), so "the wall's edge" is several panels' edges, and a
seam's ends are shared by the two panels it hinges. A panel whose side ends at a
seam cannot grow on its own: the hinge would no longer match the panel across it.

## Decision

**The left, right and top sides move as whole-wall sides.** Dragging the left side
moves the left edge of every panel on that side by the same amount, so a bent wall
widens as one piece and every hinge stays matched. The bottom stays on the floor;
height changes from the top. Per-panel edge drags were rejected because a side that
ends at a seam would have to drag its neighbour anyway.

**Cuts and bends keep their angles.** A seam that meets a moved side extends or
shortens along its own line, so its end on that side rises or drops and every hinge
angle stays as it was. A bent top panel, such as a roof at 135 degrees, grows along
its own slope. A top trimmed on a diagonal moves along its panel and keeps its angle.
Keeping a seam's end at its height was rejected: the seam would swing to a new angle
and tilt the panel across it.

**Steps and limits.** A side snaps every 5cm. Width runs from 1 to 20m and height
from 1 to 8m. A shrink is also refused where a panel would end up narrower than
`MIN_FACE_SIZE` (40cm, ADR-010) or where it would cut through a panel shaped as a
prow or recess (ADR-014); the exact test for the second is settled during
implementation.

**A shrink takes off the holds it cuts off.** While a side is dragged inward, every
hold that would no longer sit wholly on plywood turns red and the hint line counts
them: holds past the new edge, holds straddling it, and volumes with the holds bolted
to them. Letting go takes them off; one undo brings back the wall and the holds.
This matches Trim and volume resizing (ADR-019). Stopping the side at the outermost
hold was rejected because a full wall could then never shrink; sliding holds inward
was rejected because it moves holds placed on purpose and piles them together.

**A drag that cannot land shows it, then snaps back.** Past a limit or a refused
shrink, the side keeps following the pointer, the wall outline turns red and the hint
line says why; letting go leaves the wall as it was.

**The view holds still.** Nothing in the scene moves under the pointer during a drag;
on release the view eases to frame the new wall with the camera motion token
(ADR-017).

**Handles.** The side handles show in Shape Panels, where wall structure is already
edited. Each is the hold resize handle's square (ADR-019) at the middle of its side,
and the whole side is grabbable, with an ew-resize or ns-resize cursor. While
dragging, a label beside the handle reads like the status strip: "4.35 m wide",
"3.20 m tall", or for a bent top panel its own length, "2.40 m long". Tab reaches
each handle and the arrow keys move it 5cm per press, one undo step per held key,
with the same refusals as a drag. Touch gets the editor's 44px targets.

## Data

Panel outlines are edited in place; `wall.width` and `wall.height` take the new flat
span, since the camera framing reads them. No change to the saved document's shape,
so no version bump. A drag or a held key is one history step.

## Consequences

- A wall can now grow, so problem generation and the plywood readout have to expect
  walls up to 20 by 8m.
- A drag can take holds off that are not selected; the red tint and the count are the
  only warning before the release, as with Trim.
- Resizing joins Trim, volume resize and volume swaps as the fourth edit that can drop
  holds, all through the same leaving animation and single undo step.

## Implementation (2026-10-27)

- `resizeWallSide` unfolds every panel into the root's flat sheet through the
  seam frames the cut code already composes (`frameToParent`), moves the side
  there and folds each panel back. A side is the sheet's border edges, those no
  other panel shares, whose outward normal is within 45 degrees of left, right or
  up. A vertex on the side slides along its other edge's line to the moved side,
  which is what extends a diagonal seam along itself and grows a roof along its
  slope. Vertex counts never change, so every child keeps its seam edge. Holds
  keep their place on the sheet and are re-expressed in their panel's new frame;
  tests check every kept hold's world position on flat, bent and diagonally cut
  walls.
- The prow and recess rule settled as: a move may stretch a shaped panel when no
  hold sits on its front or sides and its shape still passes `validatePanelShape`,
  the check its sliders use; a shaped panel with holds refuses, since its front is
  laid out from the outline and would shift under them. A first cut refused every
  shaped panel, which locked the top of a real wall whose recess ran to the top
  edge (2026-10-29 review). A hold on a shaped panel's side stays as it is when
  its panel does not change.
- Limits judge only the dimension the side changes, the width for left and right
  and the height for the top, within 0.01cm, and refuse only a move that takes it
  further out of range. The first cut judged both within a millionth of a
  centimetre: on a wall unfolded through five chained panels and taken to 8m, the
  height came out 800.000001cm and every side refused as too tall (same review).
- A refused move is still drawn where the pointer took it while every changed
  panel stays convex, and those panels draw red (`isDoomed`, the refused shape
  preview's look); a move that could not be drawn leaves the wall as it is and
  every panel red. The chip beside the handle, built like the seam chip, reads
  the size, "Takes N holds", and the reason. So the count and the reason sit
  beside the pointer, not on the hint line the decision named, which keyboard
  refusals still use.
- On release the sheet is moved back so the root's corner is at the origin, and
  the store sends the camera a `shift` request: everything in the scene moved by
  half the change in width and height, plus the left side's growth, as the wall
  re-centred. The camera moves by the same amount in a layout effect, before the
  frame is drawn, and the existing framing then eases if the wall no longer fits.
- The handle sits at the middle of the side's longest edge, and the grabbable
  strip runs along that edge only; on a side made of several panels the others
  are reached through the handle. During a drag the handle stays on the edge it
  started on: on a side split by a steep diagonal seam, extending the seam shrinks
  one edge and grows the other, and re-picking the longest edge hopped the handle
  185px after one step (2026-10-29 review).
- A refused move that cannot be drawn keeps showing the last step that could, red,
  rather than the wall as it was. The same review saw the side snap back under the
  pointer once a steep seam's end reached the floor and its panel collapsed. A drag is measured along a 100cm ruler projected
  on screen when it begins.
- Handles are focusable buttons named for their side; arrow keys toward the side
  grow it, away from it shrink it, and a refusal goes to the rail's hint line.

