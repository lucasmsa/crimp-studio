# ADR-030: Generator quality bar and the deep-learning gate

## Status
Proposed 2026-12-17. Builds on ADR-029; the climber model waits on this.

## Context

The Problems page sets problems from a solved beta, with progress and Cancel (ADR-029,
`7523f7b`). Timing and grade targets are met (ADR-029, step 3). Nobody has rated what the
generator produces on the real wall since then, so the faults are unknown.

## Decision

- **Order.** The generator passes its bar before the climber model (backlog: climber
  model) is built.
- **Bar.** Of 20 problems generated on the real wall, at least 19 are reasonable and at
  least 16 are high quality (PRD success criteria, DeepRouteSet protocol).
- **Batch.** About 3 problems per grade from V2 to V7, across Random and every enabled
  style, generated headless on the saved real wall. The batch also reports how hold
  sizes (10, 15, 20) are spread across the generated lines.
- **Rating.** One bulk pass: each problem tagged reasonable, high quality or bad, with a
  reason for bad ones. The agent does not rate.
- **Gate.** If the faults are grade or style (the solver reads it differently from the
  climber), tune the search and the solver settings. If they are flow and feel (line
  order, rhythm, repeated lines), build a learned proposer in place of the genetic
  search: trained on Colab, the beta solver as the critic that labels each candidate,
  training data generated on the user's wall with variable hold sizes, the 20 ratings as
  the held-out test.

## Rejected

- **Training on MoonBoard or Tension Board data.** No hold type or size, no stated
  licence, and a model fitted on one board lost accuracy on an unseen edition, 0.86 to
  2.35 grades of mean error (ADR-028).
- **Deep learning before the batch.** The faults are unknown, so the method would be a
  guess.

## Consequences

- The climber model and its loader animation stay blocked until the bar is met.
- Colab free-tier GPU limits are unchecked; verify before sizing a training run.

## Result 2026-12-17: batch and real-vs-generated test

Batch of 20 on the saved wall (v7, 18 holds, localhost:5193 profile): all generate, none
fail. 16 are distinct lines (#3, #4, #13 and #5, #6, #14 repeat). 7 miss the asked grade
by one on the solver's own reading. 12 list foot holds the beta never steps on; every hand
hold is used. The 20 were not rated by hand: the cards were too abstract to judge without
setting experience, so the setter rating is replaced by a measurable check below.

Real-vs-generated check (`tools/calibrate/generatedVsReal.ts`): 300 problems generated on
the MoonBoard 2016 board (V4 to V8, 60 each, seeds 1 to 60) against 1,500 real ones at the
same grades, features from hand cells only (spacing, spread, direction changes, rows). A
boosted-tree classifier, 5-fold cross-validated, separates them at AUC 0.994 (0.5 means it
cannot tell). With hand count matched and board-convention features removed it is still
0.968. What gives the generator away, real against generated: longest move between
height-sorted holds 115 cm against 148 cm, column spread 1.7 against 2.5, shortest move 68
against 52 cm, finish on the top row 17 against 15.05 on average.

This shows the generator differs from human-set problems on this board. It does not show
which one is better: the real problems follow MoonBoard conventions (finish on the top row,
7.4 hands on average against the generator's 4 to 8 per ADR-029), and the data has no hold
type or size.

Target: the AUC falls toward 0.5 as the generator is tuned, alongside the PRD's setter
rating when a setter is available.
