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
