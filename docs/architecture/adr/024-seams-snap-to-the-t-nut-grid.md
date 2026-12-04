# ADR-024: Seams snap to the T-nut grid

## Status
Accepted 2026-12-04. Amends ADR-011: the seam still runs border to border through the
press and toward the cursor, but both are snapped first.

## Context

A blade or trim seam ran through the exact press point at the exact cursor angle. On a
real wall test (2026-12-04) that produced seams like 157 degrees that nobody meant, and
two drags that looked the same cut different panels. The box kit (ADR-023) already moved
shapes to presets and steps; seams were the last free-hand geometry on the wall.

The plywood already carries the grid a builder works to: T-nuts every 15.25cm, eight to a
1.22m sheet, laid from each panel's own corner and half a pitch in (`wallTexture.ts`,
`faceUv.ts`).

## Decision

- The press snaps to the nearest crossing between T-nuts in the panel's frame, at whole
  multiples of 15.25cm. A level or upright seam therefore runs between two rows of nuts,
  never through one, and every eighth crossing is a sheet join.
- The seam's angle snaps to 15 degree steps, the step of the box's lean presets.
- Snapping lives in `utils/seamSnap.ts` and is applied where the drag is read
  (`aimSeam`); `seamThrough` and the cut rules stay exact.

Rejected: snapping through the nuts themselves (a cut there splits a T-nut), and snapping
only the angle (positions would still drift between drags).

## Consequences

- The same drag always makes the same seam, and cuts land on the grid the wall is drilled to.
- A seam cannot sit closer than one pitch to another parallel one, which matches
  `MIN_FACE_SIZE` being far larger anyway.
- A 45 degree seam passes through T-nuts on its way between crossings; diagonals are rare
  on real walls and the cut rules do not depend on it.
