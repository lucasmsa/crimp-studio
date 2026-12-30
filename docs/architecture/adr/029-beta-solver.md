# ADR-029: Grade problems from a solved beta

## Status
Accepted 2026-12-08. The solver (`packages/route-gen/src/beta/`) and the page use it. Replaces the factor grade of ADR-026 and amends the
style rules of ADR-027. ADR-034 decides how the body faces panels turned to the side.

## Context

`packages/route-gen` orders hand holds by height, guesses the feet under each move and
scores every jump alone. With no beta (the way a body gets up the problem) it names the
wrong crux. The factor model also showed no skill on MoonBoard (ADR-028).

## Decision

### Solver
- A* search over stances (which hold, or the floor, each limb is on), after Naderi,
  Rajamäki and Hämäläinen, SIGGRAPH 2017. Pure TypeScript in the existing worker.
- A jointed skeleton with joint limits decides whether a stance is possible. Segment
  lengths are Drillis and Contini as reproduced in Winter, *Biomechanics and Motor Control
  of Human Movement* (not checked against the book), scaled by height and ape index.
  Joint ranges are modelled values.
- Feet may use foot holds, and any hand hold once both hands are above it.
- The grade comes from the step costs of the cheapest beta. The crux is its hardest step.

### What the setter keeps
- A hand hold the cheapest beta skips is dropped and the problem is graded again.
- The grade must match the target. No rule on how difficulty spreads across moves.
- 4 to 8 hand holds, never more than 12 (IFSC rules 2025 v2.0, rule 1.10, which sets 12
  per boulder and an average of 4 to 8 per round). A line thinned below 4 by dropped
  holds is kept and says so.

### Styles
A style is the intended way to climb, checked on the solved beta. Thresholds are modelled
values in config.

| Style | The beta must |
|---|---|
| Random | no rule |
| Crimps, Slopers | use that type for more than half the hand holds |
| Dynamic | have at least one move that cannot be reached without jumping |
| Power | have its crux as a big pull on an overhang |
| Technical | sit on vertical or slab with its crux a balance step on small feet |

A style the wall's angles cannot hold is disabled with the reason. Coordination and
electric styles are left out: they depend on linked momentum, which a search between
still stances does not model.

### Search
The genetic search keeps scoring with the factor grade as a cheap proxy (for Power and
Technical its style reward is the share of hand holds on overhanging or on vertical and
slab panels). The best lines by proxy form a shortlist, and only those go to the solver,
which costs about 0.4 s a problem. The grade shown always comes from the beta. The
factor grade and `moves.ts` go away once the proxy is replaced.

### Search budget
A problem may take up to 30 s, with a progress line and Cancel. The budget is one pool
of solver expansions sized to that, not a clock, spent on the shortlist in proxy order and
ended early once 3 different problems pass grade and style, so the same wall, grade and
seed still give the same result. When it runs out, the closest passing line is shown and says its grade
is off target. When no line passes the style rule, the page says so and offers Random.

### Page
The card keeps one crux sentence. The step-by-step beta appears with the climber model,
the next slice after the solver. Kept problems keep their saved grade; betas are not
saved.

### Gate
The solver replaces today's grade when:
- it solves hand-built walls with an obvious beta (ladder, traverse, match, big move
  with a high foot);
- its hand order agrees with the BetaMove sequences in MoonBoardRNN. BetaMove is itself
  an algorithm, so this checks agreement, not truth. Each problem scores the share of the
  solver's holds that sit in BetaMove's order (start pair as a set); the mean must be at
  least 0.90. First measurement, 354 benchmark problems (`tools/calibrate/agreeBetaMove.ts`,
  2026-12-09): mean 0.925, median 1.0, tenth percentile 0.75. The solver skips about 31%
  of BetaMove's holds (coverage 0.69), since reaching past a hold is cheaper; that is
  reported, not gated, because a skipped hold is already dropped and regraded.

MoonBoard grade error is measured against guessing V5 (1.08 grades, ADR-028) but does
not block: if the solver does not beat it, it ships with the grade labelled an estimate.

## Delivery
Three PRs, each off main: shortlist-then-solve in route-gen; the style checks on the beta
with disabled-style reasons; the worker progress line, Cancel, off-target label and page.

## Rejected
- NVIDIA MaskedMimic or reinforcement learning: needs GPU servers and has no climbing
  task.
- Stick-figure reach checks: chosen against in favour of the full joint model.
- Rejecting a problem with a skipped hold: throws away a usable line.
- Solving inside the genetic search: about 4,200 solves at 0.4 s is 28 minutes.

## Consequences
- The grade can be checked step by step against a real beta.
- `moves.ts` and the per-factor weights in `grade.ts` go away, with the factor sliders in
  How the grade works.
- Setting a problem gets much slower than today and needs a loading state.
- The climber model reuses the solver's skeleton and poses.

## Amendment 2026-12-16: faster solver, no proxy

On a wall of new holds, V3, V5 and V7 at seeds 1 to 3 take 1.6 to 13 s (Node bundle of
`generateSolved`). Pose fitting is about 55% of CPU time and the proxy search about 10%.
The target is under 5 s for a typical run.

- The genetic search checks only that a body can get up a line, plus style and diversity.
  The beta is the only grade source. Lines are solved in an order set by a cheap geometric
  difficulty corrected by the gap seen on earlier solves; it orders and never shows.
- `moves.ts`, the factor weights and the factor sliders are deleted. How the grade works
  shows the beta's settings read-only, so a kept problem stays reproducible.

Order of work, measuring after each step:

1. Delete the proxy. The nine runs still land within one grade.
2. Share one pose cache across the solves of a run. Same candidates, grades and expansion
   counts as before the step.
3. Only if V7 runs are still over 5 s: coarsen the pelvis search, then strengthen the A*
   heuristic. BetaMove agreement stays at least 0.90 and the hand-built walls still solve.

Step 1, done 2026-12-16: all nine runs land within one grade. Before and after, in seconds:

| Seed | V3 | V5 | V7 |
|---|---|---|---|
| 1 | 2.1, 1.5 | 2.1, 1.4 | 3.3, 4.1 |
| 2 | 3.8, 2.1 | 2.8, 1.9 | 5.3, 11.2 |
| 3 | 3.2, 3.2 | 3.3, 2.1 | 4.8, 3.5 |

The search keeps the quality rules that need no grade: unused feet, short top, share of new
holds, and a safe-fall check on the geometric estimate. The crossed-hand and downward-move
penalty went with `moves.ts`; the beta prices balance.

Step 2, done 2026-12-16: candidates, grades and expansion counts are identical on all nine
runs. V7 seeds 1 to 3 go from 4.3, 11.7 and 3.6 s to 3.5, 7.8 and 2.8 s; peak memory of the
slowest run goes from 149 to 181 MB. That run is still over 5 s, so step 3 applies.

Step 3, done 2026-12-17. Coarsened the pelvis search: one body depth, 0.10 of height from the wall,
in place of 0.08 and 0.16 (`bodyDepth` in `packages/route-gen/src/config/beta.ts`), and `fitPose`
stops a candidate once its extension cannot beat the best so far (same poses as before).
Seconds, before and after (one run in Node on the same machine):

| Seed | V3 | V5 | V7 |
|---|---|---|---|
| 1 | 1.3, 1.3 | 1.3, 1.4 | 3.6, 2.3 |
| 2 | 1.8, 1.4 | 1.5, 1.2 | 8.3, 4.4 |
| 3 | 2.6, 1.2 | 1.8, 1.0 | 3.1, 1.6 |

All nine runs land within one grade of the target (V7 seed 3 lands at 6.0 on its worst
candidate). BetaMove agreement 0.923 on 704 problems (0.923 before). Hand-built walls and the
69 route-gen tests pass. Candidates and expansion counts change, since poses change.

Tried and left out: other depths (0.08 breaks the ladder wall's alternating hands, 0.12 and 0.16
lose the jug dyno wall or drift V7 down by about one grade); fewer torso leans (V7 seed 2 still
5.4 s); a stronger A* heuristic, the cheapest hands-only route to the top with best-case feet
(admissible, but 20,904 to 20,798 expansions on V7 seed 2, because one real move costs several
units and the bound is under one).

## Amendment 2026-12-29: a beta a climber would use

The solver charges nothing for a match, a shared foothold or crossed feet, and has no foot on bare wall. Its steps on
24 problems of a real wall (ADR-033) against the hold labels of The Way Up, counted at the 902 landings with both
hands on a hold (22 climbs, one vertical wall, two easy roped routes; `tools/climb-reference/sharing.py`):

| Share of steps | Solver | Real climbers | Lowest to highest climb |
|---|---|---|---|
| Hands matched | 64% | 24% | 5 to 60% |
| Feet on one hold | 37% | 5% | 0 to 14% |
| A foot on nothing | 23% | one foot 20%, both 2% | one foot 5 to 42% |
| Feet crossed by more than 10 cm | 3% | 3% | 0 to 12% |

Of the real foot landings, 6% are on bare wall (28 of 459).

### Decision
Two steps, measured apart, so a change in grades or speed has one cause.

1. **Prices.** Matched hands and feet sharing a hold cost more the smaller the hold is, and nothing on a big jug.
   Crossed feet cost a fixed amount. All three count in the difficulty of the move, so they raise the grade. A match
   or a share also has a small search-only cost, as a jump has, so that the climber does not do it for no reason.
2. **Bare wall.** On vertical and slab a foot may press on the wall itself: one spot under its hip at a comfortable
   knee bend, on a 20 cm grid, kept until the foot moves. It carries more weight as the wall leans back, always less
   than a real foothold, and counts as a small foothold for Technical. The app sends the wall's panels with the holds,
   so that a foot never lands past an edge or on a hold; without panels there are no such spots.

### Passes when
- Hands are matched in at most 35% of steps and feet share a hold in at most 10%. Crossed feet and feet on nothing are
  no more common than before.
- BetaMove agreement stays at least 0.90, the nine timed runs land within one grade and the hand-built walls solve.
- The mean error against MoonBoard's grades is no larger than before, both as it is and with the average offset taken
  out: our grades run low there, so any price that raises them shrinks the plain error. If either grows, the prices
  stay in the search and leave the grade.
- Then a climber watches a few climbs.

MoonBoard is a 40 degree overhang, so it tests the prices and says nothing about feet on bare wall. Their effect on
the grade stays an estimate.

### Left out
- A wide foot on bare wall, or any spot on a grid: each spot multiplies the stances to search, and a run may take 30 s.
- Drawing a free leg closer to the wall. The free feet left after step 2 are counted first.

### Step 1, done 2026-12-29: prices
In `config/beta.ts`: 0.5 times how hard the hold is for matched hands and for feet sharing one, 0.5 for crossed feet; in
the search only, 5 for a match and 4 for a shared foothold. `tools/calibrate/oddMoves.ts` on the real wall, V2 to V5:

| Share of steps | Seeds 1 to 8, before and after | Seeds 9 to 16, before and after | Passes at |
|---|---|---|---|
| Hands matched | 64%, 38% | 65%, 42% | 35% |
| Feet on one hold | 38%, 9% | 31%, 6% | 10% |
| A foot on nothing | 26%, 44% | 22%, 46% | no more than before |
| Feet crossed | 3%, 1% | 0%, 1% | no more than before |

The prices were set on seeds 1 to 8. Matches and feet on nothing do not pass yet. Every foot on nothing is on vertical
or slab, where a problem has few footholds, so with sharing priced the second foot hangs. Step 2 gives it the wall.

| 704 MoonBoard problems | Before | After |
|---|---|---|
| BetaMove agreement | 0.923 | 0.932 |
| Same hand order as BetaMove | 7% | 21% |
| Mean grade error | 1.85 | 1.80 |
| Mean grade error, average offset out | 1.86 | 1.82 |

- **Grades.** They stay in the grade, since neither error grew. V3, V5 and V7 at seeds 1 to 3 on the real wall, which is
  vertical where the lines go: six land within one grade and the three V7s miss by 1.04 to 1.08 (0.99 at worst before).
  This is not the wall of the nine runs above, which was not kept. Slowest run 7.9 s, 7.6 before.
- **The match price stops at 5.** From 6 up, on a traverse of 2 m the second hand crosses a metre past the first to dodge
  a match on a jug.
- **Reaches were too wide.** Any match price, even 0.5, made the climber span the 170 cm of the traverse wall in one
  reach. See the next section.
- **A straight arm spun.** A new climb held an arm dead straight, and the drawn elbow side came from rounding. Each limb now
  carries the side it bends to (`bendsTo` in `motion/frameAt.ts`).

### Reach fixed, done 2026-12-30
Before bare wall, since every price depends on it. The skeleton spanned 199 cm for a climber of 175 with an even ape index.

- **Shoulders, not arms.** Shoulder to wrist is 0.332 of height in the skeleton and 0.321 on the 22 climbers. Their
  shoulder joints are 0.185 apart, and the skeleton used 0.259, the outside of the body
  (`tools/climb-reference/proportions.py`). The solver now uses 0.185. The figure keeps its drawn width.
- **A closed hand.** The solver measured to an open fingertip. It now counts 0.7 of the hand, as the motion does. Together
  the span is 175 cm.
- **Finer hip heights.** Every 7 cm in place of 14: with the right reach, a body that fits could fall between two steps.
- **Crossed hands.** Priced matches had turned into crossings: 3% of steps before step 1, 8% after it, and 3% on real
  climbers. Crossed hands now cost 7 in the search only. A match costs 9 there.
- **Test walls.** The traverse is 185 cm, just past the climber's span. The top jug of the dyno is 235 cm up, not 240: that
  is now the highest one it can jump to and match.

| Real wall, V2 to V5, seeds 1 to 8 and 9 to 16 | Before step 1 | Now | Passes at |
|---|---|---|---|
| Hands matched | 64%, 65% | 36%, 30%, 33% in all | 35% |
| Feet on one hold | 38%, 31% | 6%, 3% | 10% |
| Hands crossed | 3%, not counted | 2%, 4% | none set |
| A foot on nothing | 26%, 22% | 47%, 53% | no more than before |

| Checks | Before step 1 | Now |
|---|---|---|
| BetaMove agreement, 704 problems | 0.923 | 0.923 |
| Same hand order as BetaMove | 7% | 23% |
| Mean grade error, average offset out | 1.85, 1.86 | 1.76, 1.79 |
| V3, V5 and V7 at seeds 1 to 3, furthest from the target | 0.99 | 0.97 |
| Slowest of those runs | 7.6 s | 12 s |
| A run that spends the whole budget, in Chrome | not measured | 17 s |

Of the 26 problems set before step 1 (seeds 1 to 8), solved again: 5 have no way up at the right reach, and the other 21 grade
1.0 higher on average, 2.6 at most. A kept problem still shows the grade it was saved with.

Only the feet on nothing are left, for step 2. The hip joints have the same fault as the shoulders, 0.191 against 0.096 on
the climbers, and are not changed: the spot under a hip in step 2 uses the measured width.

### Step 2, done 2026-12-30: bare wall
The feet are placed after the search, in `beta/pressFeet.ts`, not inside it. With one spot per hip in the search, 4 of 32
runs on seeds 9 to 16 found no problem within the budget, and 138 of 147 hanging steps had a spot in reach that was left
unused: a foot step costs as much as any other step there and gains little. So the hands go where they went before, and
each foot the beta leaves on nothing is pressed on the wall where it can be.

- **Which spot.** Under the hip as it is or as it will be after the next hand move, knee bent 60 degrees. Of those, the one
  that serves the most moves to come. With only the hip as it is, 29% of steps still had a foot on nothing.
- **Clear of holds.** By the size each type is drawn at (`HOLD_FOOTPRINT_CM`), plus 5 cm. The panel in front counts where two
  overlap, and one turned more than 45 degrees to the side takes no foot.
- **After a jump** no still body holds the landing, so a foot stays on the wall through a jump only if it also fits the step after.
- **Support.** 0.1 of a foot's usual load on vertical, rising to 0.34 at 30 degrees of slab, under the 0.36 of the smallest
  crimp. Modelled: at 0.2 a V7 on the real wall fell 1.27 grades short, so 0.1 was taken.

| Real wall, V2 to V5, seeds 1 to 8 and 9 to 16 | Before step 2 | Now | Passes at |
|---|---|---|---|
| A foot on nothing | 47%, 53% | 14%, 9% | 24% |
| Hands matched | 36%, 30% | 37%, 32%, 34% in all | 35% |
| Feet on one hold | 6%, 3% | 6%, 3% | 10% |
| Feet crossed | 1%, 1% | 3%, 3% | real climbers 3% |
| BetaMove agreement, 704 problems | 0.923 | 0.923 | 0.90 |
| V3, V5 and V7 at seeds 1 to 3, furthest from the target | 0.97 | 0.95 | 1 |
| Slowest of those runs | 12 s | 12 s | |
| A run that spends the whole budget, in Chrome | 17 s | 11 s | 30 s |

- **More feet on the wall than real climbers.** 110 of 316 foot landings are on bare wall, against 28 of 459. Those climbs
  were on easy routes with footholds; a problem set here has few.
- **Feet crossed** rose with the feet that are now on: a foot goes to a hold across the one on the wall. The search does not see it.
- MoonBoard has no panels in the check, so its agreement and grades cannot move. The effect on the grade is an estimate.
- **Left:** a climber watches a few climbs.
