# ADR-035: The body has weight

## Status
Accepted 2026-12-31. Of round 1 the balance, the weight shift, the three signs of gravity and the fall of a jump are built; the shins and the pick of a strength are not. Round 2 replaces the foot share and the barn-door cost of ADR-029.

## Context
The solver asks whether the limbs reach a stance, not what holds the body up in it. Two people who watched saw a climber with no weight: feet that float,
jumps no one could do, and a body that rises like an elevator.

Measured on 12 climbs a wall, V3 to V5 at seeds 1 to 4, with the second panel flat, 35 degrees toward the climber and 35 away (`tools/calibrate/weightless.ts`):

| | Now |
|---|---|
| The most the hips speed up or slow down in a move, median | 4 to 5% of gravity |
| The same in a jump | 32 to 51% of gravity, where a body in the air has all of it |
| How far the hips sink after a catch, median | 0 to 0.1 cm |
| How much of a rise is done before the limb lifts, median | 6 to 8% |
| Hips above the lower holding hand | 3.9 to 6.0% of frames, 0.6% for real climbers (ADR-034) |
| Speed of the hips as a jump leaves, median | 8 to 20 cm a second, where a free rise that high needs 164 to 232 |

The grade has the same gap: a foot takes up to 42% of the body wherever the hips are (`footLoad`).

## Decision
- **Least effort balance.** For a stance and a place for the hips, find the forces at the hands and feet that hold the body up and keep it from tipping. Of all
  that do, take the ones that strain the hands least. A hold takes only so much, by its type, size and lean, and a foot only pushes.
- **Movement first, then the grade.** In round 1 every beta and grade stays the same, so anything odd that shows is the movement.
- **Weight shift, then reach.** The hips move until the hand about to leave carries almost nothing.
- **Three signs of gravity:** the legs push the body up from a small dip and it slows near the top; on long moves the hand arrives as the hips are at their
  highest and almost still; after a catch the body sinks until the arm is straight.
- **A body in the air falls as bodies do.** Once a jump holds nothing, only gravity moves the hips.
- **How strong is picked by eye,** from light, medium and strong side by side on one climb. The filmed climbs have 40 bodies each, too few to measure it.
- **Too hard is a price, not a ban.** A stance that no one could hold and a jump that has to leave very fast stay possible and grade much harder.

## Round 1, movement. Passes when
- The balance gives the answers that can be worked out by hand: half on each of two level hands with nothing underfoot, all of it on the feet when standing upright
  over them, and forces that always add up to the body's weight.
- Every beta and grade is the same as before.
- Hips are above the lower holding hand in at most 0.6% of frames.
- A hand carries at most 10% of the body as it lifts, wherever a balance without that hand exists. The 10% is modelled.
- With nothing held, the hips speed up downward within 10% of gravity.
- The limits of ADR-033 and ADR-034 still hold: inside the climbers' ranges, off the wall, off itself, no joint over 8 cm in a sixtieth of a second.
- Two people watch the picked strength on both corner walls and see a body with weight.

### Built 2026-12-31: the balance and the weight shift
`balanceOf` finds the forces, `weightSense` puts them in the posture solver. Three things came out of building it:
- **What a hand carries as it lifts is the least it has to.** Two hands always share the pull into the wall, so the easy share stays near a quarter wherever the
  hips are. A climber takes the weight off on purpose, and so does the figure: a limb about to leave hands its load over in the last .6 s.
- **A foot pushes against its hold, not only away from the wall.** On the top of an edge the shoe also claws in, as far as rubber rubs (40 degrees, modelled).
  Without that no stance on a 45 degree wall holds.
- **Hands and feet resist a small twist,** 8 cm of the body's weight (modelled). On one hand and one foot on a vertical wall no place for the hips is quite still.

12 climbs a wall, V3 to V5 at seeds 1 to 4, the same betas with the new weights off and on (`weightless.ts`, `offItself.ts`):

| | Limit | Flat | Inside corner, 35 | Outside corner, 35 |
|---|---|---|---|---|
| Hips above the lower holding hand | 0.6% of frames | 4.8% to 0.0% | 4.0% to 0.2% | 6.0% to 0.5% |
| Hands that lift with over 10% on them, of those that could be free | 0 | 6 to 3 of 82 | 1 to 1 of 86 | 4 to 0 of 80 |
| Parts of the body over 2 cm into each other | 0.5% of frames | 0.4% to 0.8% | 1.2% to 1.0% | 0.6% to 1.0% |
| Joints over 8 cm in a sixtieth of a second | 0 | 0 to 0 | 0 to 4, up to 10.7 cm | 0 to 0 |

The last two rows still fail, mostly shin into shin. A stiffer rule against it (`weigh.itselfCm` at .3) brings the overlap down and spins an arm by 27 degrees in a frame.

### Built 2026-12-31: the three signs of gravity and the fall
`pushAt` (`motion/gravity.ts`) has the hips dip before a reach, highest and still at the catch, and down onto the hold after it. The solver used to iron that out: it now
keeps the body smooth beside the push, not beside standing still. `throwOf` works out each jump that holds nothing on its way: how high the legs can push, how long a body
thrown that high stays up, and so how fast it leaves. What came out of building it:
- **Gravity sets the pace of a jump.** A move too fast for a joint is given longer, and a jump given longer had its hand at the hold before the body left. Those jumps keep their time.
- **A leap to the side goes up and over.** It crosses the wall at 200 cm a second at most (modelled), so one that hardly rises still has time in the air.
- **The lower hand lets go a tenth of a second before the feet,** or its elbow snaps straight. A loose limb starts still, and what it runs into stops it without throwing it back.
- **The drawn forearm flipped over** on an arm folded past a right angle. It is now laid by the plane the arm bends in.

The same 36 climbs, before this part and after:

| | Limit | Flat | Inside corner, 35 | Outside corner, 35 |
|---|---|---|---|---|
| Furthest from gravity with nothing held | 10% | 0.1% | 0% | 0% |
| The most the hips speed up or slow down in a move, median of gravity | none | 25% | 27% | 26% |
| Hips above the lower holding hand | 0.6% of frames | 0.2% | 0.1% | 0.5% |
| Hands that lift with over 10% on them, of those that could be free | 0 | 3 to 3 of 82 | 1 to 1 of 86 | 0 to 0 of 80 |
| Parts of the body over 2 cm into each other | 0.5% of frames | 0.8% to 0.6% | 1.0% to 0.8% | 1.0% to 0.7% |
| Joints over 8 cm in a sixtieth of a second | 0 | 0 to 0 | 4 to 2, up to 8.1 cm | 0 to 0 |

The last three rows still fail. `planMotion` takes the strength of the push, 1 for now, for light, medium and strong side by side.

## Round 2, grade. Passes when
- What the hands carry against what their holds allow replaces the 42% foot share and the barn-door cost. Reach stays as it is.
- BetaMove agreement is at least 0.90 (0.932 now).
- V3, V5 and V7 at seeds 1 to 3 land within one grade (V7 is 1.28 short now).
- Hands match in at most 35% of steps (48% now).
- A run that spends the whole budget stays under 30 s in Chrome.
- Hands carry more as the wall leans back, compared with the forces in Bonelli et al. 2025, cited in the PRD. Not opened for this record.

A limit that still fails is brought back with its numbers. It is not moved.

## Rejected
- **A share by how close the hips are to each hold.** It cannot tell that a body will swing off to one side, or that a sloper has to be pulled straight down.
- **A full physics simulation.** ADR-029 turned it down: it needs GPU servers to train on and there is no climbing data.
- **Weight on top of today's grade.** Feet would count twice.
- **Forbidding what cannot be held.** The holds' limits are estimates, and a wrong one would remove good problems.
- **Weight shift while reaching.** The hand would leave still loaded, close to what looks like floating now.

## Left out
- The swing when one foot comes off.
- Showing on the page what each hand and foot carries. It comes after the grade uses it.
