# ADR-027: The generator places holds on free T-nuts, in a style

## Status
Accepted 2026-12-07. Amends ADR-026, which kept the generator to the holds a wall
already has and rejected adding holds on free nuts.

## Context

On a wall with a handful of holds and none within reach of the floor, the Problems page
refused every grade: picking only from existing holds cannot set a problem the wall does
not already contain. Setting on an empty board is what a setter does, and the free
T-nuts (ADR-025) are a fixed, countable set of places a hold could go.

## Decision

- **Free slots.** The page walks every panel in steps of two nuts (30.5 cm) and keeps the
  spots where a hold fits, asked through the editor's own placement check
  (`planHoldPlacement`: on the face, clear of its edges and of every hold, bolted to a
  nut). Two slots two nuts apart cannot overlap. Volume facets get no slots.
- **Virtual holds.** `generate` takes the slots and a style. Each slot offers two holds
  of different types, drawn with the run's seed from the style's mix, and a problem uses
  a slot at most once; the search picks from real and virtual holds alike. A cost on the
  share of new holds (not their count, which would reward stopping early) makes it
  prefer your holds when a line through them is as good: 0.31 of holds new against 0.49
  without it, on a board of jugs with free nuts between them (measured after ADR-028).
- **Swap mutation.** A random walk up a tall wall almost always passes one hard hold, and
  the grade follows its crux. The search can swap one hand hold for another within 35 cm
  (the other hold on its nut included), which regrowing the tail rarely achieved.
- **Style.** Random (every type alike), Crimps, Slopers or Dynamic. A style weights the
  virtual holds' types and adds a fitness term: the share of hand holds of that type, or
  for Dynamic, how far the moves reach.
- **Ghosts until kept.** New holds show on the wall as see-through holds in the
  problem's colour. Keep it checks each one again with the same placement check and adds
  them all to the wall, painted in the problem's colour, together with the problem, as
  one edit. If any no longer fits, nothing is added. Try another discards them.

Rejected: filling gaps only (the user picked new holds anywhere a problem wants them),
the whole problem from new holds (it ignores the holds you own), every type on every
slot (five times the search), one type per slot (tall lines then almost always crossed a
hard hold, and only two-move problems landed near the asked grade).

## Consequences

- Any wall with plywood can set a problem, including an empty one.
- A kept problem changes the wall: its new holds are real holds, removable in the editor,
  and undoing the keep takes them off again.
- Style is part of the request, so the same wall, grade, style and seed give the same
  problems.
