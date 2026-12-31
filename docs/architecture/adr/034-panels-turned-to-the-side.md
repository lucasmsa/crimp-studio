# ADR-034: The climber knows which way a panel faces, and picks a technique for it

## Status
Accepted 2026-12-30. The panels, the first half of round 1, are built; side-on is not. Amends the pose of ADR-029 and the wall contact of ADR-033.

## Context
The solver, the motion and the grip read how far a panel leans and not how far it is turned (`fitPose`, `wallOut`, `wallUp`), and
the body is kept off the endless plane of the nearest hold, not off the panels. On a turned panel the body goes through the wall.

Measured 2026-12-30 on the real wall with its second panel at three angles, eight climbs each, V2 to V5 at seeds 1 and 2:

| Second panel | A joint over 1 cm inside | Any part of the body over 1 cm inside | Deepest |
|---|---|---|---|
| Flat | 0% of frames | 0.4% | 2 cm |
| 35 degrees toward the climber, an inside corner | 5.3% | 11.5% | 23 cm |
| 35 degrees away, an outside corner | 5.6% | 14.8% | 16 cm |

The body here is the bones with an estimated thickness: 6 cm of radius at the thigh, 4 at the shin and upper arm, 3 at the forearm,
9 at the head and pelvis.

## Decision
- **Off the real panels.** The body keeps clear of the sheets themselves, edges included. A plane has no edge, so it is wrong past a corner.
- **The facing is searched, not a rule.** The solver tries several ways to face and several techniques in each stance, and the
  easiest for the body wins. The same problem always gets the same beta for a style.
- **Style leans the choice.** Technical favours side-on, Power favours square. The lean is a price in the search only, as for matched
  hands. The grade is the difficulty of the beta shown, so the same holds can grade differently under another style.
- **Four techniques:** square to a panel or between two, side-on, bridging in an inside corner, layback on an outside corner.
- **Side-on on every wall,** flat ones too, since it adds reach there as well. Grades on flat walls can move.
- **The bare edge is a hold,** only on a problem set with it. The generator decides, and the problem shows it in its colour and in its
  list of holds. Saved problems stay without it.
- **An edge is graded by how sharp it is.** Modelled, with no data behind it: a good pinch at 90 degrees of turn, close to a sloper at 35, not
  held under about 20.

## Rounds
A climber watches a few climbs after each.

1. **Panels, then side-on.** The panels go in alone first, and the flat wall must give the same betas and grades as before. Side-on follows.
2. **Bridging.** Needs a rule for feet that push against each other.
3. **Layback.** Needs the edge as a hold and a rule for hands that pull against feet.

## Passes when
- No joint is inside a panel, and any part of the body is over 1 cm inside in at most 0.5% of frames: flat, 35 degrees toward and 35 away.
- A wall turned 35 degrees as a whole gives the same beta and grade as the wall unturned. Gravity points down in both, so nothing about the climb changes.
- BetaMove agreement is at least 0.90 on the 704 MoonBoard problems (0.923 now).
- V3, V5 and V7 at seeds 1 to 3 on the real wall land within one grade (0.95 at worst now).
- A run that spends the whole budget stays under 30 s in Chrome (11 s now). Extra ways to face multiply the pose work, so this is the likeliest to fail.

## Round 1, panels, built 2026-12-30
A body is fitted in the climber's own axes (`beta/facing.ts`), square to each panel in use and halfway between them, and the least
stretched wins. In the motion the wall is its sheets with their edges (`nearestPlane` in `motion/body.ts`). `tools/calibrate/insideWall.ts`,
the same eight climbs an angle:

| Second panel | A joint inside | Any part of the body inside, before and now |
|---|---|---|
| Flat | 0% | 0.4%, 0.4% |
| 35 degrees toward the climber | 0% | 11.5%, 0.0% (1 frame of 3,319) |
| 35 degrees away | 0% | 14.8%, 0% |

- The flat wall gives the same eight betas, grades and joint positions, to the last digit. A wall turned as a whole gives the same moves and grade.
- Setting a problem took 10 s at worst on 12 runs with the panel turned toward the climber, 12 s flat (Node, not Chrome).
- **Limit.** At 60 degrees a part of the body is inside in 0.3% of frames toward the climber and 1.4% away, and an elbow jumps 30 cm in one frame.
- The move scorer of ADR-031 still measures sideways in the room's axes. It does not ship with the app.

## A body that could hold its weight, 2026-12-31
Two people who watched saw a climber who weighs nothing: hands matched on a sloper, hips floating above them, a foot placed above both hands,
and a thigh through an arm. The solver asks only whether the limbs reach, not what holds the body up. Two rules now, from 661 frames of the 22
real climbs with both hands on (`fitPose`, `footUnderHandPerHeight`): the hips stay under the lower hand, and a foot at least 25 cm under it.

| | Before | Now | Real climbers |
|---|---|---|---|
| Hips above the lower hand | 11% of steps | 0% | 0.6% of frames |
| Hips under the lower hand, median | 35 cm | 55 cm | 48 cm |
| A foot above the lower hand | 26% | 0% | 0 of 866 landings |
| Limbs or trunk overlap by over 2 cm | 19% of frames | 7% | |
| Toes off the shin, 95th percentile | 106 deg | 78 deg | |
| BetaMove agreement, 704 problems | 0.923 | 0.932 | |
| Same hand order as BetaMove | 23% | 37% | |

- **Does not pass: hands matched** in 48% of steps, from 34%, over the 35% of ADR-029. At a search price of 20 it is 34%, but the second hand
  then crosses past the first on a traverse, so the price stays at 9.
- **Does not pass: V7** on the real wall comes out 1.28 grades short at worst (0.95 before). V3 and V5 land within one.
- **Ruled out with it:** heel hooks beside the hands, and pressing up onto a ledge. The footage has neither: it is one vertical wall with two roped routes.
- **Left:** the rules stop the worst stances, but nothing yet works out how much weight each foot and hand carries.

## Off itself, 2026-12-31
The body also keeps off itself: at most 0.5% of frames with two parts over 2 cm into each other, the limit the panels have. Same 16 climbs an angle, V2 to V5
at seeds 1 to 4 (`tools/calibrate/offItself.ts`):

| Second panel | Before | Now |
|---|---|---|
| Flat | 7.3% | 0.3% |
| 35 degrees toward the climber | 9.2% | 0.9%, does not pass |
| 35 degrees away | 6.5% | 0.4% |

- **Pushed apart in the posture solver** (`motion/offItself.ts`), each part a rod of an estimated thickness, as the solver already does with the wall.
- **Two feet on one hold point nearly straight.** Turned out with the knees, their heels met: most of the shin through shin.
- **A limb in the air goes round the others** on a path planned over the whole climb (`motion/limbAside.ts`), so it cannot change sides between two frames.
- **A jump lets go when a limb runs out of reach,** and at 60% of the flight at the latest. Held until 60%, the limbs pinned a body that had to
  rise: one of four long jumps leaped 79 cm in a frame and was stretched to 7 s. All four now take 1.0 to 1.7 s. An earlier fixed moment lost the
  swing of the legs on short jumps.
- A push twice or four times as strong leaves about the same overlap, and jerks.

## Rejected
- **Facing the average of the holds in use.** No search time added, but every stance on the same holds would face the same way whatever the technique.
- **Facing the hands' panel.** The body swings the whole angle over two hand moves.
- **A draw between close techniques.** The grade of one problem could change between runs.
- **Layback on bolted holds only.** Simpler to grade, but a climber uses the edge.
- **All four techniques at once.** A wrong grade would have four suspects.

## Left out
- Holds of type volume are not panels: the body can still pass through one.
