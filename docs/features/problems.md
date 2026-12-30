# Problems

Current behavior of the Problems page (`apps/web/src/pages/problems/`, route `/problems`).
Spec: `docs/prd/problem-generator.md`; decisions: ADR-026 (and its 2026-12-07 amendment),
ADR-027, ADR-029 and ADR-032.
When behavior changes, update this doc in the same change.

## Page

- The page shows the wall you are working on, read-only, beside one panel. It loads and
  saves the same wall as the editor (`useWallPersistence`), so a problem kept here is in
  the editor's save too. Edit wall goes back to `/editor`.
- Nothing on the wall answers the pointer: no hover, selection or drag. You can orbit and
  zoom within the editor's limits; panning is off so the wall stays framed.

## Setting a problem

- Pick a grade with the minus and plus buttons (V0 to V10, V4 to start) and a style
  (Random, Crimps, Slopers, Dynamic, Power, Technical), then press Set a problem. The generator
  (`packages/route-gen`) runs in a web worker. It uses the wall's holds and may add new
  ones on free T-nuts: every second nut across each panel where a hold fits, clear of
  edges and other holds. Each free nut offers two types drawn from the style's mix, each
  in one of three sizes (the editor's 10, 12.0 and 14.4); a problem uses a nut once and leans on your own holds when a line through them is as
  good.
- A style draws mostly its own type for new holds (Crimps, Slopers) or catchable holds
  (Dynamic) and rewards problems that use them: the share of crimps or slopers among the
  hand holds, or for Dynamic how far the moves reach.
- Power and Technical are struck through, with the reason under the picker, on a wall whose
  angles cannot hold them; a selected style that becomes unavailable falls back to Random.
- A run longer than 300 ms shows Setting, a progress bar (share of the solver's budget) and
  Cancel. Cancel ends the worker and leaves the card as it was. A run takes 10 to 30 s.
- One problem shows at a time. The generator returns up to three; the page shows the one
  closest to the asked grade first, and Try another walks the rest before running again
  with the next seed. A new press of Set a problem starts from a fresh random seed.
- When no line lands within one grade, the closest is shown and the card says what was
  asked and what it got.
- When nothing can be shown the card says why. If lines exist but none is in the style, a
  button switches to Random and sets again.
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
  crux: the hardest hand move of the solved beta and what makes it hard (a jump, the
  hold's type, a steep panel, poor feet, else a long reach). The same move is drawn on the
  wall as a dashed arrow with a strip lettered CRUX.
- A problem thinned below four hand holds says it is short.
- How the grade works opens a sheet: the grade comes from a simulated way up, the crux is
  its hardest hand move, and it is an uncalibrated estimate for a 175 cm climber.

## The climber (ADR-032, ADR-033)

- A see-through mannequin waits on the start holds. Play climbs the solved beta once and
  stops at the top; Pause holds it there, with Play and Replay to go on or start over. The
  buttons sit in the wall's bottom left corner.
- Left hand and foot are blue, right ones pink, and both show through the body. A pink
  ring marks the hold the next hand goes to, and the head turns to it.
- The crux arrow hides during the climb and comes back at the top.
- The moves stand beside the wall as a ladder, read from the bottom up: left hand moves on the
  left, right hand moves on the right, with the feet under them when they move, flag or come
  off. A foot can also press on the bare wall, on vertical and slab, and the ladder says so.
  On a phone the ladder sits under the wall and scrolls on its own.
- Pressing a move plays that move and stops at its end; Play then goes on to the top. Pressing
  the start puts the climber back on the start holds. The current move is highlighted.
- The climb is slowest on the crux the card names, the hardest hand move (`hardestHandStep`).
- With reduced motion the figure steps from pose to pose.
- The climb is planned in its own worker (`useClimbMotion`), so the figure appears a moment
  after the problem. Showing another problem drops the plan and waits at the new start.
- The hips and chest turn, the hips keep moving through foot moves, and the legs swing when the
  feet cut loose. The hands open on the way and close by hold type: crimp, jug, sloper, pinch or
  pocket. `tools/climber/sheet.mjs` draws any climb as a contact sheet, on a wall at any angle.
- Man, Woman or Mannequin, picked on the wall and remembered (`crimp.problems.climber`). Only the body shown is
  loaded. The mannequin is see-through, so it shows the holds a dressed body covers.
- Fingers and toes land on the model each hold is drawn with, at its size and turn: `climbShapes` hands the shapes to
  the planner. A hold with no model is held at a fixed distance off the wall.
- The mannequin is `public/models/climber.glb`, one object per body part, colours included. See
  `tools/climber/README.md` to reshape it. `placeParts` puts each part on the motion's joints.
- A kept problem from an earlier visit shows no figure, since betas are not saved yet.

## Keeping problems

- Keep it saves the shown problem in the wall (save format version 7): name, colour,
  seed, grade and its holds with their roles. Its new holds are bolted on as real holds,
  painted in the problem's colour, through the editor's own placement check; problem and
  holds are one undo step. If a new hold no longer fits, nothing is added and the card
  says so. The button then reads Kept.
- A new problem takes the first colour no kept problem wears (red, orange, yellow,
  green, blue, purple, pink); after all seven, colours repeat and names get a number.
- A kept problem shows its saved grade. Betas are not saved, so its crux shows only during
  the visit that kept it.
- Your problems, in the page header, lists kept problems with their grade. Picking one
  shows it on the wall and closes the list; the bin removes it.

## Beta generation (ADR-029)

`generateSolved(request, { poolExpansions? })` shares the seeded genetic search with
`generate()`. It solves the archive in proxy order, preferring 4 to 8 distinct hand
holds and falling back to lines with at most 12 only when that shortlist is empty.
All solves, including failures and re-solves after removing skipped hand holds, spend
one expansion pool. Skipped foot holds stay. Only fully re-solved lines are returned.

The next line solved is the one with the best proxy fitness after moving its proxy grade by
the median gap (beta minus proxy) the solved lines showed so far, which is zero at first,
so a first run follows the proxy order. A line sharing more than half its holds with one
already solved is skipped, so the search can end with pool left. Same seed, same lines.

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
by holds at most 10 cm or by the bare wall: exclude the moving foot, reject floor support,
and require at least one foot on either. These are modelled thresholds in `config/style.ts`.

`disabledStyles(wall, slots?)` returns a partial Style-to-reason-code map. Power needs
an overhanging hold or slot (`no-overhang`); Technical needs a vertical or slab one
(`no-vertical-or-slab`). `generateSolved` refuses these with zero expansions.
The genetic proxy rewards the share of hand holds on the corresponding panel angles
for Power and Technical; the four existing styles retain their `generate()` behavior.

A jump grades as load plus a modelled 1, in place of the reach cost, so a jug-to-jug dyno
is about V3. The search still charges it 5 more, so the beta jumps only when the climber
cannot reach. On a 48-hold mixed vertical wall Dynamic lines start around V4.

`onProgress` reports the share of the pool spent after each solve. The page's pool is
36,000 expansions: 0.4 to 0.8 ms each in headless Chrome.
