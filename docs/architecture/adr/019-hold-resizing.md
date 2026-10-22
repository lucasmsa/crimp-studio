# ADR-019: Hold resizing, and holds shrink to fit a volume facet

## Status
Accepted 2026-10-20. Amends ADR-018 (a hold placed or dropped on a facet too small
for it). Implemented on `holds/resize` (2026-10-20).

## Context

Every hold was placed at size 10 and nothing changed it. Holds are drawn at least
19cm on their long side so they read at the default zoom (`LEGIBLE_FOOTPRINT_CM`),
which on a volume facet means a 9.5cm ring for a crimp: at the facet's middle, a
crimp fitted 15 of the 74 flat facets across the twelve Plywood and Fibre volumes.
The ring went red over most of a volume even where the facet looked big enough to
a climber, and there was no way to make a hold smaller.

## Decision

**Range.** `Hold.size` runs from a third of the default to three times it (3.33 to
30), in 12 steps each way. A step multiplies the size by the twelfth root of 3, about
1.096, so both ends are whole steps and a hold takes one of 25 sizes. Geometry is
built once per model and size (`holdGeometries`), and the instanced batches are per
model, size and finish, so a fixed set of sizes keeps both bounded; a free size
would have built a geometry per drag frame. A loaded hold outside the range is
refused with the wall, as any other malformed hold is.

**Keys.** `+` and `-` (also `=`, `_` and the keypad's) grow or shrink every
selected hold one step around its own middle. Cmd or Ctrl with them stays the
browser's zoom. A group changes all together or not at all: when any member would
leave its panel or facet or run into something, none change and the rail's hint
line says there is no room. At either end the hint says so. A key is a discrete
action, so it is refused rather than shown red.

**Handles.** One selected hold standing still shows four corner handles on the
square around its reach on screen. Dragging one scales the hold around its middle,
snapped to the nearest step, without touching the wall (`heldResize` in the store):
the hold is drawn at that size, red with whatever it would hit while it would not
fit, and letting go keeps the size or springs it back. One undo step per drag. A
hold drawn at a size it does not have reports no collision box to the wall.

The handles are page elements over the canvas, placed every animation frame from
the scene's projection of the hold, so they stay the same size on screen at any
zoom. Look A was picked from rendered options: square, white with an ink edge,
filling with ink and growing while hovered or dragged, inside a 24px pressable
area. It shipped at 10px inside a 2px edge, growing to 12px; the first review
(2026-10-20) asked for a bit smaller, so it is 8px, growing to 10px. Round chalk dots were rejected because they
fade to about 3:1 on the blue and grey volumes, and corner brackets because a 1.25px
white line breaks up on textured volumes. The look lives in
`config/resizeHandleConfig.ts`.

**Volumes.** A volume resizes the same way. Its facets scale with it, and the holds
bolted to it keep their spot on their facet: their distance from the facet's middle
scales with the volume. Holds that no longer fit their facet, or would run into
something, come off when the resize lands; they are not shrunk to stay. While a
handle is out they are tinted red and the hint line counts them; after a key press
the hint line says how many came off. They pop off as an undo step pops holds off,
and the same undo step brings them back. A hold that already did not fit before the
resize (a loaded wall, or a mesh measured a hair wider than its plan: 9.506cm
against 9.5cm for one crimp) stays where it is. The volume itself running into something
refuses the resize, red for a handle and refused for a key.

**Shrink to fit (amends ADR-018).** A hold placed or dropped on a facet keeps its
size where its ring fits the facet's flat part, and otherwise takes the largest
smaller step size whose ring does, down to the smallest. The placement ring and a
dragged hold show that size before the click. Red then means even the smallest has
no room, or the hold runs into something; a collision does not shrink it further. A
shrunk hold keeps its size when it moves back onto a panel or onto a bigger facet.

**The ring is the hold's whole outline (amends ADR-018).** The ring on a facet was
the larger half of the hold's box, so a squarish crimp's corners reached past it,
up to about 1.4 times its radius, and a hold that fitted by its ring hung off the
facet's edge (2,027 crimp, 1,098 sloper and 762 pinch placements in the sweep
below). Each model's reach, the farthest point of its outline from the bolt seen
from the front, is now measured on the shipped GLB by `convert.py`
(`reachMeters`), and a hold on a facet takes up the disc of that radius at its
size. The disc holds the outline at any turn, and the ring draws it, so what is
shown is what is checked. The mesh reports its own reach too; a box with none
takes the disc around its corners. A test places every hold model on every
Plywood and Fibre facet, at the middle and against each edge, turned 0 and 45
degrees, at the size it shrinks to, and finds no outline point past the facet's
edge and no back below the embed depth.

**Each flat face once.** Fibre's jittered cuts can settle on one flat part twice,
and three faces were listed twice: Fibre SQUAT 6 (a copy of 4, 4mm off), Fibre
TALL 4 (of 3) and Fibre RAIL 12 (of 10). The generator now skips a facet on the
plane of one already listed (within 5 degrees and 5mm) whose middle lies on it,
keeping the first number. A saved hold on a copy loads onto the facet kept, at the
same spot on the volume (`RETIRED_FACETS`); without that it would have no facet and
would be neither drawn nor in anyone's way.

**Clicking a hold on a volume.** A volume's hit area wraps the holds bolted to it, so
a press reached the volume first, and the hold was found only where the facet under
the pointer fell inside its ring. Seen at an angle, a press on a hold's raised body
lands on the facet well away from its middle, so many presses picked the volume.
Each hold's hit area now carries the volume it rides (`hitAreaTag`), and a press or
a hover that passes through it goes to that hold, as easily as on a panel.

## Consequences

- Of the 71 flat facets, measured at each facet's middle with the widest model of
  each type: a jug, sloper or pocket fits 66, a pinch 65 and a crimp 64, most of
  them smaller than the default. The rest, on the BOX, Fibre BOX, RAMP, Fibre RAMP
  and TETRA TALL shapes, take none even at the smallest size.
- A hold's size is now a property a route setter changes, so problem generation can
  read it (a smaller hold is a harder one).
- Resizing a volume is the second way, after a shape or family swap, that a volume can
  lose holds that are not selected; the hint count and red tint are the warning.
- The 25 sizes multiply the shared geometries and the batches by at most 25 per
  model and finish, and only for sizes actually on the wall.
- Handles show for one hold. A group resizes by keys only, since corner handles around
  a scattered group would scale the gaps between holds too.
