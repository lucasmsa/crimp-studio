# ADR-031: A small learned move scorer in the problem generator

## Status
Proposed 2026-12-19. Changes ADR-030: allows training on MoonBoard hand moves, and replaces the
20-problem rating as the test with the real-vs-generated AUC.

## Context
Six hand-tuned fitness terms moved the AUC from 0.997 to 0.926, and shape-only from 0.968 to
0.879 (ADR-030). Problems generated on the user's wall carry the generator's own habits, and the
solver labels climbability and grade, not whether a person would set the line. The only
human-set data at hand is MoonBoard 2016: one 40 degree board, V4 to V14, 94% of it V4 to V8.

## Decision
- **Data.** Hand moves only, as offsets in cm from the previous moves. No hold type or board
  position. Real problems are split 80/20 by a hash of their hold set (`isHeldOut` in
  `tools/calibrate/moonboardProblems.ts`); the AUC judge sees only the 20. `exportMoves.ts` writes
  the 80.
- **Model.** A small network scores each reachable hold from the last two hand moves, the height
  and the grade. It weights the next-hold pick, and the line's mean score joins the fitness.
- **Training.** One script, run on free Colab. No paid compute.
- **What ships.** A JSON weights file under 50 KB, run in plain TypeScript. No problem, name or
  hold list.
- **Angle.** Full weight at 40 degrees or steeper, linear fade below (half at 20), none on vertical
  and slab. Grades outside V4 to V8 are clamped for the network only.
- **Shipping gate.** Build and measure now. No weights learned from MoonBoard go into the public
  app until its terms have been read.
- **Done.** Held-out shape-only AUC under 0.80, grades within one of target at 99% or more, mean
  generation under 1.5 s. After three variants without that, the best ships only if it gains
  0.05, else it is dropped.

## Rejected
- **Move-frequency table without a network.** Cheaper, but holds less context.
- **Sequence model.** Snapping its moves to a sparse wall distorts them.
- **The real-vs-generated judge as fitness.** It optimises the metric that measures it.
- **Tension Board data for other angles.** Aurora's terms
  (https://tensionboardapp2.com/terms-of-use, updated 2023-02-27) forbid copying its content and
  building a product with similar features. Read as covering this use.

## Consequences
- The angle fade is a guess: no data checks it, and the AUC speaks only for 40 degrees.
- MoonBoard's terms are **unread**: moonboard.com and moonclimbing.com refused automated access
  on 2026-12-19. The problems were scraped by a third party, and the Apache 2.0 licence of the
  repository that holds them is not a data licence from MoonBoard.
- Colab free-tier limits are unchecked. The same script runs on the Mac.
