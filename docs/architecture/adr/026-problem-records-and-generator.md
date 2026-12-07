# ADR-026: Problem records and the generator

## Status
Accepted 2026-12-07. Amends ADR-002 (its initial fitness weights). PRD:
`docs/prd/problem-generator.md`.

## Context

A problem is the holds painted one colour, so a hold belongs to one problem, start and
top cannot be marked, and nothing grades a problem. ADR-002 chose a genetic algorithm
with placeholder weights (reachability 0.3, flow 0.25, ...) that no source backs. Holds
now sit on T-nuts (ADR-025), so the set of places a problem can use is fixed and
countable.

## Decision

- **Problem record** in the wall document, save format version 7: `{ id, name, colour,
  seed, grade, holds: [{ holdId, role: 'start' | 'hand' | 'foot' | 'top', hands?: 1 | 2 }] }`.
  Paint stays the hold's own; showing a problem lights its holds in the record's colour.
  Version 6 saves load with `problems: []`.
- **Generator** in `packages/route-gen`, pure TypeScript with a seeded random generator,
  run in a web worker. It picks from the wall's existing holds only. Input: a target
  grade and the climber (height, ape index). Output: three candidates.
- **Grade**: an ordered hand sequence scored move by move from reach used, per-hold
  difficulty (type and size), and panel angle (steeper raises hand load and lowers what a
  foot hold is worth). Weights are shown and adjustable; the sources are in the PRD.
- **Fitness**: closeness to the target grade, plus two quality rules: every hold is used
  and no hand sequence crosses awkwardly; no hard move high over a steep drop or a swing.
  Even move difficulty and crimp limits are deliberately not rules.
- **Reach** sits behind one interface (`canReach(stance, hold)`), geometric for now, so a
  motion model can replace it after the Scan evaluation.

Rejected: problems as colour only (one problem per hold, no roles), adding holds on free
nuts (bigger search, out of scope for the first version; reversed by ADR-027), a fixed average climber (grades
would not move with the body), calibrating to MoonBoard data first (one fixed 40-degree
board, licence unchecked).

## Amendment 2026-12-07: the page shows one problem at a time

Picked from rendered layouts. The generator still returns up to three candidates; the
page shows the one closest to the target first and Try another walks the rest, then
runs again with the next seed. Every candidate's grade stays inspectable behind "How the
grade works", but the main view carries one sentence about the crux move (the move with
the largest weight in the breakdown) and marks that move on the wall. Climber controls
and the V or Font control wait for a settings surface; the defaults apply until then.

## Consequences

- One hold can be in many problems, and roles make start tape and the top mark possible.
- Grades are a model and say so; your own grades retune the weights later.
- The generator is judged by the DeepRouteSet protocol on the real wall: 19 of 20
  reasonable and 16 of 20 high quality.
