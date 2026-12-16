# ADR-028: Calibrate the grade on MoonBoard and Tension Board data

## Status
Accepted 2026-12-07. Amends ADR-026 (its starting weights) and answers the PRD's open
question on MoonBoard data.

## Context

On the Problems page a 35 cm move to a pinch scored as the crux of a V5. Scoring a
sample problem move by move showed why: a size-10 pinch adds 3 grades and a size-10 crimp
4, whatever the move; reach adds 0.3 on a short move; and a move with no listed foot hold
under it takes the full 3-grade feet charge even when the climber stands on the floor.
Every weight in `config/grading.ts` is a modelled starting point.

Two public sources of graded problems were checked (2026-12-07):

- **MoonBoard 2016** through MoonBoardRNN (github.com/jrchang612/MoonBoardRNN, the Duh &
  Chang 2021 code): about 25,000 problems with repeats, one board at 40 degrees, hold
  positions on an 11 by 18 grid, and an expert difficulty score (0 to 9) per hold. No
  hold type or size.
- **Tension Board 2** through BoardLib (github.com/lemeryfertitta/BoardLib): climbs graded
  at several wall angles each, hole positions and roles (start, hand, foot, finish). No
  hold type or size.

Neither has a stated licence for the problem data. Moon Climbing's terms could not be
read and no Aurora terms were found. Weights fitted on one board transfer poorly: a
MoonBoard model went from 0.86 to 2.35 grades mean error on an edition it did not see
(Petashvili and Rodda 2023, arXiv 2311.12419).

## Decision

- **Bugs first.** Fit only after the two model bugs are fixed: the floor counts as a
  foot for a move whose hands are low enough to stand on it, and new holds come in sizes
  10, 15 and 20. Fitting around a bug would bend the weights to hide it.
- **What each source sets.**
  - MoonBoard sets the balance between reach and hold, using its expert score in place
    of our type-and-size difficulty for its own holds, and the crux temperature.
  - Tension Board 2 sets the angle weight from the same climb graded at different
    angles: within one climb only the angle changes, so the difference isolates it.
  - Type-and-size difficulty and the feet weight stay modelled and stay adjustable.
- **The fit runs our own code.** A script in `tools/calibrate/` turns each problem into a
  `GenWall` and fits the weights by minimising the error of `gradeProblem` itself, so the
  numbers mean what the app computes.
- **Data stays out of the repository.** The script downloads into an ignored folder.
  Only the fitted numbers are committed, each with its source, dataset date, sample size
  and fit error in a comment.

Rejected: shipping the scraped data or per-climb tables (licence unknown), a learned
model in place of the factor model (the PRD keeps the grade interrogable), pooling both
boards for every factor (different boards grade about a grade apart, and only Tension
varies the angle).

## Outcome (2026-12-07)

- **MoonBoard has no skill to give.** On 12,962 problems with five or more repeats
  (10,352 to fit, 2,610 held out), the best free fit of all weights and the crux
  temperature reached 1.02 grades mean error and 78% within one grade; guessing V5 for
  every problem scores 1.08 and 82%. No MoonBoard weights are adopted.
- **One signal holds.** Held-out error rises with the hold weight: 1.02 grades at 0, 1.13
  at 1, 1.24 at 3, 1.42 at 5. The hold weight drops from 5 to 1.5, a modelled value. The
  feet weight and crux temperature profiles are flat (errors within 0.1 grades) and stay.
- **Sizes follow the editor.** New holds take the editor's resize steps 0, 2 and 4 (10,
  12.0 and 14.4, ADR-019): sizes 15 and 20 were not steps, and at 20 the widest model
  (40 cm) overlapped a neighbour two nuts away.
- Tension Board 2 was not fetched; the angle weight stays modelled. Your ratings on your
  wall are the next calibration.
- The fit is reproducible: `tools/calibrate/run.sh fitMoonboard` (removed with the factor grade, ADR-029; in git history) after converting the
  MoonBoardRNN scrape with `moonboard_to_json.py`.

## Consequences

- Every weight is still a modelled value; only the hold weight's direction is backed by
  data (MoonBoard), and the grade stays labelled as a model on the page.
- No numbers fitted on scraped data were adopted, so the licence risk did not land in
  the repository; the fitting script and converter are committed, the data is not.
- Your own ratings on your wall remain the final check (PRD success criteria).
