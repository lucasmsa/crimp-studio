# ADR-013: The hinge is shown, and the panel is grabbed

## Status
Proposed. Both answers ship behind one flag, to be compared and one of them deleted.

## Context
The panel card names the hinge and nothing else does. It says "bends on the floor line"
above a stepper, and a user bending a panel could not tell which edge was moving or which
way a positive number would take it. Two things made that worse:

- The root panel hinges on the floor, and the floor line is the one hinge the scene never
  drew. Child faces get an ink seam along theirs (ADR-011); the root got nothing.
- Bending the root panel takes the whole tree with it, because every child's frame is
  derived from its parent's (ADR-006). Turning what looked like one panel laid the wall
  over, and the camera swung to follow (ADR-005 follow-up), so the shot moved too.

The stepper is not the problem. Not knowing what it acts on is.

## Decision
Two answers, built side by side and switched with `?bend=` on the editor URL:
`hinge`, `drag`, `both` (the default) or `off`. Each is one flag in
`config/bendAffordances.ts` guarding one block, so dropping the loser is deleting its
block and its entry.

**hinge** draws the hinge on the selected panel: a rod along it with a knuckle at each
end, and an arc past the far end showing where a positive bend takes the surface. The
arc is the path itself, not a symbol for it: a bend turns the panel about its own +X, so
a point at `(0, r, 0)` travels to `(0, r cos t, r sin t)`, and that is what is drawn.
The knuckles carry the marker alone when the arc cannot: the arc lies in the plane the
panel turns in, so the editor's opening camera, square to the root hinge, sees it edge on.

**drag** turns a panel by vertical screen travel: up increases its bend, down decreases
it. The starting angle and pointer position are captured on press, so crossing the tap
threshold does not reset the starting point. Camera position and hinge orientation do
not change the gesture. This replaces reading the pointer on a plane perpendicular to
the hinge, which could not track the opening camera reliably.

The gesture starts only once the press has moved past the tap slop, because tapping a
panel already selects it and the two gestures begin identically. Orbit locks on press
and returns on release. Release applies the final pointer position even if no frame
has rendered since the last move. Escape, pointer cancellation and window blur release
the controls and keep the last legal angle; undo returns to the angle before the drag.
Legality stays where it was: `setFaceAngle` stops the panel where it meets a panel, a
hold or the floor (ADR-007). Each drag has its own history marker, so pausing within it
does not split undo and a subsequent drag remains a separate edit.

## Consequences
The root panel's hinge is drawn for the first time, and the marker is the same
ink-under-colour stroke the wall and holds already use, so it reads on a bone panel and
on a charcoal one.

Drag gives shape mode a second meaning for a press: tap selects, drag bends. Blade and
trim already work that way, so the mode picker still decides and the gesture does not
guess from click order.

It costs the orbit, though. In shape mode a drag that starts on a panel now bends it, so
the camera can only be orbited from empty space. That is the same trade blade and trim
already make, but shape is the mode a wall is actually built in, and orbiting while
shaping is common. If drag wins, the next question is whether it should need the panel
selected first, or a modifier held.

The arc is honest and sometimes useless. From a camera square to the hinge it is a line.
That is the geometry, not a bug, and it is the reason the knuckles exist.

Neither answer addresses the deeper complaint that bending a panel takes its children
with it. That is the face tree working as designed, and changing it is its own decision.
