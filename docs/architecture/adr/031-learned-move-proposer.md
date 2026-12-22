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
  and the grade. It weights the next-hold pick and nothing else (see
  Results 2026-12-21).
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
- **No permission found, so the weights stay out (checked 2026-12-22).** The app's App Store listing
  names Apple's standard licence
  (https://www.apple.com/legal/internet-services/itunes/dev/stdeula/). It covers "any content,
  materials, or services accessible from" the app, bars copying or derivative works of the app "or
  any part thereof", and says nothing about scraping, training or who owns user problems.
- Our data came from the MoonBoard website, not the app (MoonBoardRNN README). The website's own
  terms are still unread: moonboard.com and moonclimbing.com refuse automated access. The README
  cites permission from the scraper's author, not from MoonBoard, and the Apache 2.0 licence of the
  repository is not a data licence. Shipping needs MoonBoard's written permission.
- Colab free-tier limits are unchecked. The same script runs on the Mac.

## Results 2026-12-19

`classify.py` sampled four real problems per generated one by hand count and ran out of 3 and 4
hand ones, so it now weights real problems to the generated mix. Shape-only AUC, 360 problems:

| | `main` | pick 1, fit 2 | pick 1, fit 8 | pick 2, fit 8 |
|---|---|---|---|---|
| Held-out fifth | 0.807 | 0.727 | 0.745 | 0.776 |
| All real problems | 0.880 | 0.796 | 0.809 | 0.829 |
| Grade within one | 99.4% | 98.3% | 98.6% | 98.1% |

- The held-out judge reads about 0.07 low: it has only 67 real problems with 4 hands, the most
  common generated count. Under it `main` nearly passes the 0.80 bar with no model.
- Pick 1, fit 2 is the best: it gains 0.08, over the 0.05 floor, but misses the grade bar (99%).
- Mean generation rose from 1.0 s to 2.7 s (36 problems, run alone), over the 1.5 s bar. A profile
  puts about 4% in the scorer and most of the rest in the beta solver.
- Decoy holds are drawn from the whole board. Drawn only within reach, every longer move was a
  real one and the network scored a 200 cm move far above an 80 cm one; `trainMoves.py` checks this.

## Results 2026-12-21: the scorer guides the walk only

Scoring whole lines in the fitness ("fit" above) pulled the search toward similar, easier lines.
At V8 the solver used 31,000 of its 36,000 expansions and came back with 2.1 candidates of 3, and
every grade miss was at V8. The scorer now weights the next-hold pick alone. 360 new problems each
(seeds 1001 to 1060, V3 to V8), a setting picked on seeds 1 to 20:

| | `main` | walk only | bar |
|---|---|---|---|
| Shape-only AUC, held-out fifth | 0.824 | 0.731 | under 0.80 |
| Shape-only AUC, all real problems | 0.874 | 0.738 | |
| Grade within one | 99.4% | 99.7% | 99% |
| Mean generation, 120 problems run alone | 1.02 s | 1.47 s | 1.5 s |

- **All three bars are met; time only just.** Writing the network as plain loops took the search
  from 0.58 to 0.20 s.
- **Tried and left out.** Pulling the search toward the asked grade, a stronger pick, a capped fit
  and ranking the solves by fit: none beat walk only by more than the noise of 120 problems. On
  360, the pull gave 0.702 held-out but 0.803 on all real problems.
- **No effect on a vertical wall.** The saved real wall stands at 0 degrees, and 16 of 16 lines
  came out identical with and without the scorer. The gain is measured at 40 degrees only.
- The shipping gate stands: no permission from MoonBoard (see Consequences).
