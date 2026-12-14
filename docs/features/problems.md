# Problems

Current behavior of the Problems page (`apps/web/src/pages/problems/`, route `/problems`).
Spec: `docs/prd/problem-generator.md`; decisions: ADR-026 (and its 2026-12-07 amendment)
and ADR-027.
When behavior changes, update this doc in the same change.

## Page

- The page shows the wall you are working on, read-only, beside one panel. It loads and
  saves the same wall as the editor (`useWallPersistence`), so a problem kept here is in
  the editor's save too. Edit wall goes back to `/editor`.
- Nothing on the wall answers the pointer: no hover, selection or drag. You can orbit and
  zoom within the editor's limits; panning is off so the wall stays framed.

## Setting a problem

- Pick a grade with the minus and plus buttons (V0 to V10, V4 to start) and a style
  (Random, Crimps, Slopers, Dynamic), then press Set a problem. The generator
  (`packages/route-gen`) runs in a web worker. It uses the wall's holds and may add new
  ones on free T-nuts: every second nut across each panel where a hold fits, clear of
  edges and other holds. Each free nut offers two types drawn from the style's mix, each
  in one of three sizes (the editor's 10, 12.0 and 14.4); a problem uses a nut once and leans on your own holds when a line through them is as
  good.
- A style draws mostly its own type for new holds (Crimps, Slopers) or catchable holds
  (Dynamic) and rewards problems that use them: the share of crimps or slopers among the
  hand holds, or for Dynamic how far the moves reach.
- The card says Setting only when a run takes longer than 300 ms, so a quick answer does
  not flash.
- One problem shows at a time. The generator returns up to three; the page shows the one
  closest to the asked grade first, and Try another walks the rest before running again
  with the next seed. A new press of Set a problem starts from a fresh random seed.
- A wall that cannot set the grade says so and offers the grades it can set as buttons.
  With no grade in reach, it asks for holds within reach of the floor. With free nuts
  this is rare: an empty wall sets problems from new holds alone.
- Grades show in V. The climber is 175 cm with an even ape index; neither has a control
  yet.

## The shown problem

- Its holds take the problem's colour and every other hold turns grey. Hold paint in the
  wall never changes. Holds the problem would add show see-through in its colour, with
  a solid outline, and the card says how many.
- Start holds get masking tape under them pointing up, one strip per hand (two make a V);
  the top hold gets a strip lettered TOP. Tape is drawn about twice real size so it reads
  with the whole wall in view.
- The card shows the problem's name (its colour), its grade, and one sentence naming the
  crux: the move that counts most toward the grade and what makes it hard (a long reach,
  the hold's type, poor feet, a steep panel). The same move is drawn on the wall as a
  dashed arrow with a strip lettered CRUX.
- How the grade works opens a sheet: what the grade is built from, a bar per factor
  showing its part of this problem's grade, and the four weights as sliders (0 to 10).
  Moving a weight regrades the shown problem at once; Back to the starting weights resets
  them. Weights last for the visit and are not saved.

## Keeping problems

- Keep it saves the shown problem in the wall (save format version 7): name, colour,
  seed, grade and its holds with their roles. Its new holds are bolted on as real holds,
  painted in the problem's colour, through the editor's own placement check; problem and
  holds are one undo step. If a new hold no longer fits, nothing is added and the card
  says so. The button then reads Kept.
- A new problem takes the first colour no kept problem wears (red, orange, yellow,
  green, blue, purple, pink); after all seven, colours repeat and names get a number.
- Your problems, in the page header, lists kept problems with their grade. Picking one
  shows it on the wall and closes the list; the bin removes it.

## Library beta generation (ADR-029, library slices)

`generateSolved(request, { poolExpansions? })` shares the seeded genetic search with
`generate()`. It solves the archive in proxy order, preferring 4 to 8 distinct hand
holds and falling back to lines with at most 12 only when that shortlist is empty.
All solves, including failures and re-solves after removing skipped hand holds, spend
one expansion pool. Skipped foot holds stay. Only fully re-solved lines are returned.

The result reports total expansions. Candidates contain the beta grade, steps, crux
index, retained holds and retained new holds, with no factor breakdown. Lines thinned
below four hand holds carry `short: true`. Search stops at three style-matching lines within
one grade of the target, using the existing diversity rule after pruning. Fewer passing
lines are returned when the search ends; with none passing, the closest fully solved
style-matching line carries `offTarget: true`. Early stopping, diversity and the closest-line
fallback only consider lines that meet the style. Every failure includes an English
`reason` and a translation `code`: `invalid-pool`, `too-few-holds`, `no-start`,
`no-line`, `no-solution`, `no-style`, `no-overhang` or `no-vertical-or-slab`.
`no-style` means fully solved, pruned lines exist but none meets the style.

`meetsStyle(style, problem, wall, beta, climber)` checks the pruned problem:
Random always passes; Crimps and Slopers need a strict majority of distinct hand holds,
including starts and top; Dynamic needs a dynamic beta step. Power needs a hand crux
with an overhanging hand contact in its resulting stance and travel of at least half
the climber's span, measured from the preceding stance or sorted start hands.
Technical needs all hand holds on vertical or slab and a non-dynamic crux supported
by holds at most 10 cm: exclude the moving foot, reject floor support, and require
at least one foot on a hold. These are modelled thresholds in `config/style.ts`.

`disabledStyles(wall, slots?)` returns a partial Style-to-reason-code map. Power needs
an overhanging hold or slot (`no-overhang`); Technical needs a vertical or slab one
(`no-vertical-or-slab`). `generateSolved` refuses these with zero expansions.
The genetic proxy rewards the share of hand holds on the corresponding panel angles
for Power and Technical; the four existing styles retain their `generate()` behavior.

A jump grades as load plus a modelled 1, in place of the reach cost, so a jug-to-jug dyno
is about V3. The search still charges it 5 more, so the beta jumps only when the climber
cannot reach. On a 48-hold mixed vertical wall Dynamic lines start around V4.

The page still uses `generate()`. Progress, Cancel and page integration remain a later slice.
