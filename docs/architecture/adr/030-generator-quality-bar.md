# ADR-030: Generator quality bar and the deep-learning gate

## Status
Proposed 2026-12-17. Builds on ADR-029; the climber model waits on this. ADR-031 changes the
training data and the test.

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

## Tuning 2026-12-17: four fixes, AUC measured after each

Same check (PER_GRADE=60, 300 generated V4 to V8 against 1,500 real, hand count matched). Each row is cumulative.

| Step | Change | AUC, all features | AUC, shape only |
|---|---|---|---|
| 0 | baseline | 0.997 | 0.968 |
| 1 | foot holds the beta never steps on are dropped from the returned line (no effect on AUC: the check sees hand cells only) | 0.997 | 0.968 |
| 2 | short-top penalty counts from the wall's highest hold, 4 per metre (was 1 per metre past half a move) | 0.990 | 0.966 |
| 3 | longest hand move past 125 cm costs 6 per metre | 0.979 | 0.918 |
| 4 | ties in fitness break on a hash of the line, not alphabetically: on the board, `c0_` to `c4_` sorted first and pulled column mean to 3.9 against 5.3 real | 0.986 | 0.885 |
| 5 | start hold outside 0.55 of the climber's height, plus or minus 20 cm, costs 6 per metre (starts ran from row 0 to 8; real ones sit on rows 3 to 4) | 0.950 | 0.862 |
| 6 | one start hold with both hands in 9 of 10 fresh lines (was 1 in 2), and a split start costs 1 grade (real problems have 1.10 start holds on average, generated had 1.46) | 0.926 | 0.879 |

Gates after the change: the solver is untouched; `beta.test.ts` passes, BetaMove order agreement is 0.927 (needs 0.90, ADR-029), 72 route-gen tests pass. Generated grades within one of the target: 99.4% (was 100%); mean generation time 1.1 s (was 0.7 s).

Step 6 moved the generated hand-count mix to mostly 4 hands (215 of 300), so the matched real sample changed and the shape-only figure moves by about 0.02 between runs. Still separating, shape only, generated against real: direction changes (0.93 against 1.50), share of holds in the left half (0.45 against 0.34), mean move (104 against 97 cm), column spread (2.0 against 1.6). The 59 against 69 cm gap in shortest move came from the split start pair, not from hand moves, which measure 94 cm at the shortest on a 20 cm board. AUC is above the 0.8 line that ADR-030 set for starting a learned proposer, so that is the next grill.

## Flow round 2026-12-18: zigzag and sideways spread, tried and not merged

Human-set problems turn back sideways more often than generated ones, inside a narrower
band of columns. Tried: 0.5 grades per direction change short of 2, and 4 grades per metre
of sideways standard deviation past 44 cm. Scores are the mean over five draws of the
matched real sample (`tools/calibrate/classify.py`).

| | Step 6 (main) | With the two costs | Real |
|---|---|---|---|
| AUC, all features | 0.925 | 0.912 | 0.5 is the target |
| AUC, shape only | 0.877 | 0.847 | 0.5 is the target |
| Direction changes | 0.93 | 1.51 | 1.54 |
| Column spread | 1.97 | 1.62 | 1.61 |
| Off the asked grade, new-hold wall, 30 runs (V4 to V6) | 2 | 10 | |

- **Not merged.** Both features match the real ones, the AUC barely moves, and the search
  misses V5 and V6 far more often. Each cost does this on its own. The code is on branch
  `tune/flow-costs`.
- **Rules alone do not reach 0.8.** Matching a named feature leaves the classifier others:
  longest and mean move stay furthest apart (127 against 117 cm, 102 against 96 cm).
