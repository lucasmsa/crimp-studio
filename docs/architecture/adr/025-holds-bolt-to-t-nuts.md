# ADR-025: Holds bolt to T-nuts

## Status
Accepted 2026-12-04. Follows ADR-024 (seams snap to the T-nut grid). Amends the keyboard
nudge and the "slide to contact" rule for nudges in `docs/features/wall-editor.md`.

## Context

A hold landed exactly where it was clicked or dropped, so two holds could sit 3cm apart
and a hold could sit between nuts, which no real wall allows: a hold is bolted into a
T-nut. The placement glow already lit the nut nearest the pointer (`placementGlow.ts`,
`nearestBolt`), but the hold ignored it. After seams moved to the grid (ADR-024), holds
were the last free-hand placement on the plywood.

## Decision

- A hold on a panel lands on a T-nut: the nut nearest the spot asked for whose hold stays
  whole on the face (`clampHoldToBolt` in `utils/holdBounds.ts`). Where no nearby nut
  leaves it whole (a hold wider than a sliver of panel), it keeps the clamped spot.
- This applies in the store, to placement, single-hold drags and moves, so anything that
  places holds (the problem generator included) gets the same grid.
- A group drag moves in whole nuts, so a bolted group stays bolted and keeps its shape.
- A keyboard nudge moves one nut (15.25cm), four with Shift. A nudge into a neighbour
  stops at the furthest nut that fits instead of sliding to contact.
- Holds on volume facets are not snapped: a volume carries its own bolt holes (ADR-018).
- Holds already on a saved wall stay where they are until moved; no migration.

## Consequences

- The same click always lands the same hold, and any two bolted holds on a panel sit a
  whole number of nuts apart along each axis.
- The hold centre stands for its bolt hole. Real holds are not always drilled at their
  centre; the grid is about repeatability, not bolt-hole accuracy.
- Tests place holds on nut coordinates, `(k + 0.5) * 15.25cm`.
