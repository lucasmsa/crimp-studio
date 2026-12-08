# PRD: Problem generator

## Thesis

Set boulder problems on the wall you already have, the way a board setter picks from a
fixed set of holds, and give each one a grade you can take apart.

## Problem

A problem in the editor today is the holds painted one colour (`selectHoldsLike` in
`wallStore.ts`). A hold can belong to one problem only, start and top cannot be marked,
and nothing says how hard a problem is. Setting problems by hand on a wall with dozens of
holds is the slow part of using it.

## Model

- **Problem record** (save format version 7): name, colour, seed, grade, and its holds
  with roles: `start` (with how many hands start there, 1 or 2), `hand`, `foot`, `top`.
  A hold can sit in any number of problems. Hold paint never changes; showing a problem
  lights its holds in its colour and dims the rest.
- **Climber**: one body, height and ape index (default 175cm, ape index +0). The page
  has no climber controls yet; editing them is a follow-up. Reach is a geometric check behind one interface, so a motion model can replace it later
  (NVIDIA models are evaluated in the Scan beta step).
- **Grade**: one internal number, shown as V-scale (default) or Font. The scale is a
  stored preference, not a toggle on the page, so one scale shows at a time.

## Flow

1. Open the Problems page: the wall, read-only, with a grade picker beside it.
2. Pick a target grade and a style (Random, Crimps, Slopers, Dynamic) and press Set a
   problem.
3. One problem comes back, the one closest to the asked grade, lit on the wall with its
   tape marks. The card says in one sentence where it is hard, and the crux move is drawn
   on the wall with tape lettered CRUX. The full breakdown and the weights sit behind
   "How the grade works".
4. Keep it, or press Try another for the next one at the same grade. Kept problems live
   behind a Your problems button; picking one lights it again. A wall that cannot make the grade offers the nearest grades it
   could set and says what blocked the asked one (for example, no hold within reach above
   2.1m).

## Grade and fitness

The grade scores the ordered hand sequence, move by move. Each factor's share is shown,
the weights are adjustable, and the breakdown is labelled as a model.

| Factor | Source | What the source measured |
|---|---|---|
| Move distance relative to the climber's reach | [Duh & Chang 2021](https://arxiv.org/abs/2102.01788) | Move-based grading on 25,096 MoonBoard problems: 84.7% within one grade; three experts 87.5% |
| Per-hold difficulty from type and size | [Amca et al. 2012](https://pubmed.ncbi.nlm.nih.gov/22339482/) | Maximal finger force by hold depth and grip, 10 advanced climbers |
| Panel angle: steeper is harder, feet count for less | [Bonelli et al. 2025](https://colombo.faculty.polimi.it/papers/Climbers%20muscle%20excitation%20and%20force%20distribution%20at%20different%20wall%20angles%20and%20body%20positions%20[Bonelli25b].pdf), [Baláš et al. 2014](https://pmc.ncbi.nlm.nih.gov/articles/PMC3921997) | Load shifts from feet to hands with steepness; ability vs angle at exhaustion r = 0.89 |
| Reach scales with height and ape index | [Elite boulderers 2025](https://pmc.ncbi.nlm.nih.gov/articles/PMC12198683/) | Ape index 1.06 international vs 1.03 national, 34 elite boulderers |
| Order matters | [O'Mara & Mahmud 2025](https://pmc.ncbi.nlm.nih.gov/articles/PMC11881084/) | Review of 22 papers: sequence-aware models predicted grade best |

Quality rules in the fitness function:

- No unused holds and no awkward (crossed, tangled) hand sequences ([Duh & Chang 2021](https://arxiv.org/abs/2102.01788), expert rubric).
- Safe falls: no hard move high over a steep drop or a swing into another panel (IFSC
  setting guidelines; only the search summary was read).
- Not enforced, by choice: even move difficulty (a single crux is fine) and limits on
  crimp runs (crimp-only problems are good problems).

Weights start from the sources above; grades given to climbed problems retune them later.

## Beta solver (ADR-029, not built yet)

The grade, crux and styles come from a solved beta instead of the factor table above.
Problems run 4 to 8 hand holds (max 12), styles are Random, Crimps, Slopers, Dynamic,
Power and Technical, and a press may take up to 30 s with progress and Cancel. An
animated climber showing the beta step by step is the following slice. Rules and the
ship gate are in ADR-029.

## Scope

### In
- `packages/route-gen`: pure TypeScript, seeded genetic algorithm (ADR-002), run in a web
  worker.
- Problem record, save format version 7 with migration (older saves load with no problems).
- Problems page (layout picked 2026-12-07 from rendered options: wall left, one panel
  right, plain words, no decimals on the main view), set one problem per press, keep,
  show, delete.
- Crux sentence and crux mark on the wall; grade breakdown with adjustable weights behind
  "How the grade works". V-scale shown; the settings control for V or Font is a
  follow-up.
- Start tape (1 or 2 strips per start hold) and a top mark. Look chosen 2026-12-07 from
  rendered options: off-white masking tape (#F3EEE2) with an ink outline and torn ends,
  start strips under the hold pointing up at it, and a strip lettered TOP under the top.

- New holds on free T-nuts (ADR-027): shown as ghosts in the problem's colour, added to
  the wall when the problem is kept. A style weights which types they are.

### Out
- Rating feedback loop, photo-to-wall angles (follow-ups).
- Climber height and ape index controls, the settings control for V or Font (follow-ups).
- Animated beta, until the slice after the solver (ADR-029).

## Success criteria

- Every move of every generated problem is within the climber's reach, checked by tests.
- Same wall, grade and seed give the same three problems.
- Rated on the real wall with the DeepRouteSet protocol: of 20 generated problems, at
  least 19 reasonable and 16 high quality (95% and 80%, what DeepRouteSet's generator got
  from an expert in [Duh & Chang 2021](https://arxiv.org/abs/2102.01788)).

## Risks

- Hold difficulty by type and size is a model; the shipped GLB holds have no measured
  edge depth, so size stands in for it.
- No published grade study covers adjustable-angle boards, so the angle weight starts as
  an estimate.

## Open questions

- Answered 2026-12-07 (ADR-028): MoonBoard 2016 sets the reach and hold balance and Tension
  Board 2 the angle weight, fitted locally; neither dataset states a licence.
