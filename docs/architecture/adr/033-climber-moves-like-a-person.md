# ADR-033: The climber moves like a person, checked against real climbs

## Status
Accepted 2026-12-23, hands, feet and the human bodies in the app 2026-12-28. Replaces the pose and timing model of ADR-032; its look (but for the hands and feet),
playback and step list stay. Body, swing, hands and feet built 2026-12-23, and the movement approved by a
climber who watched it. The hands and feet on real holds were approved the same way.
ADR-034 decides how the body keeps off panels turned to the side.

## Context
The goal of the app is a photo in and a beta out that helps a climber who is stuck, so the figure has
to move the way a climber would. ADR-032's does not: its knees swing sideways, its hips never turn, and
it stops after every step. It was checked for reach and wall contact, never against a person.

Measured 2026-12-23 with `tools/climb-reference`: three climbs by real climbers on a vertical wall
(98 frames) against the figure on two solved problems.

| | Figure | Real climbers |
|---|---|---|
| Knee bends mostly sideways, share of leg frames | 71 and 79% | 17, 34 and 36% |
| Thigh off the straight-in direction, median | 76 deg | 39 to 44 deg |
| Hips turned, median (90th percentile) | cannot turn | 17 to 19 deg (29 to 62) |
| Hips tilted, median (90th percentile) | cannot tilt | 6 to 12 deg (14 to 17) |

Measured again the same day on 880 frames of all 22 climbs, with the climber boxed from the hold labels and
the camera's upward tilt taken out, which the table above did not do. The figure is six climbs on a grid of
holds on a vertical wall; `likeAPerson.test.ts` keeps it inside the real range.

| | Real climbers, all (lowest to highest climb) | New figure |
|---|---|---|
| Knee bends mostly sideways | 27% (8 to 36) | 9% |
| Thigh off the straight-in direction, median | 27 deg (18 to 38) | 23 deg |
| Hips turned, median, 90th percentile | 19 (10 to 28), 39 (27 to 54) deg | 10, 30 deg |
| Hips tilted, median, 90th percentile | 5 (3 to 8), 14 (8 to 19) deg | 6, 16 deg |
| Hips off the wall, share of height | .24 (.19 to .30) | .28 |
| Longer arm, longer leg, shorter leg, share of full length | .92, .96, .75 | .94, .94, .79 |
| A hand off the wall, median | .68 s, 62 cm | about .86 s for 62 cm |

## Decision
- **Order.** The body first, then the beta, then holds from a photo. A turned hip changes what a
  climber reaches, so the solver should use the new body.
- **Joints.** The pelvis turns and tilts, and the chest twists on it. The hip is a ball joint with
  limits. The knee only hinges, in the plane the hip sets, and the toes follow the knee.
- **Motion.** The whole climb is solved at once, with hands and feet fixed to their holds, so the hips
  keep moving through foot moves instead of stopping at each.
- **Reference.** The Way Up (CC BY 4.0, 22 climbs, each hold use labelled by limb and time), with the
  body read from the video by SAM 3D Body. The figure's numbers must fall in the range of the real
  climbs before anyone is asked to look at it.
- **Hands and feet.** The mannequin stays while the movement is fixed, but gets hands with fingers
  and feet that read as climbing shoes. The fingers close to suit the hold: a crimp, a jug, a sloper,
  a pinch and a pocket each have their own grip. The foot stands on its toes and turns at the ankle.
  A full human body is shown beside the mannequin on the same climb afterwards, and picked then.
- **Swing.** When the feet come off, the body swings from the hands and settles, with the legs
  trailing. ADR-032 only let the legs hang.
- **Quality bar.** "Burden Bench", a 3D climber on Burden of Dreams (video:
  https://www.linkedin.com/posts/jonathan-nass_like-many-of-my-ode-with-anthropic-teammates-activity-7541532886017933312-A8-j).
  Seen in its frames: the chest turns toward the reaching hand, the holding arm hangs long, the hips
  sag and turn on the overhang, the legs swing after a cut loose, and the fingers close on the hold.
  It rebuilds one known climb from footage and laser scans
  (https://www.ode.com/engineering/testing-claude-opus-5-6), so it shows how good the motion can look,
  not how to find a beta. No code was linked.
- **Then a climber watches it.** The numbers catch a wrong knee, not an odd-looking climb.

## How it is built
- One least-squares solve picks a posture every 0.1 s for the whole climb (`solvePostures.ts`): limbs in
  reach, clear of the wall, little acceleration, and near the shape real climbers take over the same holds.
- That shape is a straight-line fit from where the hands and feet are (`config/shape.ts`). On climbs it had
  not seen it explains 49 to 67% of the tilt, side bend, balance and hip height, but only 20% of the turn and
  7% of the twist.
- On an overhang the lean and the sag are modelled, not measured.
- A knee or elbow direction rides along with its limb from a usual reach. A fixed direction flipped the joint
  whenever the limb pointed along it.
- After a cut loose the hips swing as a damped pendulum from their distance to hanging still, and each free
  limb follows the body as a weight on a spring.
- A move is given more time until no joint passes 4.2 m/s.
- The five grips are modelled by hand. The fingertips are put on the hold and the wrist follows.

Checked on 32 problems on the saved real wall (V2 to V5, 30 jumps), 52,881 frames at 60 fps: no joint in the
wall, no bone stretched. In 10 frames of two climbs a joint moves faster than 8 cm a frame: an arm
passing its own shoulder, worst 24 cm. Planning takes about 0.8 s, 2 s at worst, in its worker.

## The human beside it
Built 2026-12-23. Picked by a climber from three looks: a man in a snap fleece and a woman in a short hooded shell with
climbing tights. On the Problems page since 2026-12-28, with a switch between the man, the woman and the mannequin that
is remembered in the browser. Only the body shown is fetched, 1.4 MB each.
- **Body.** MakeHuman through its Blender add-on, because it is CC0 and has a bone for every finger joint.
- **Same motion.** `humanBones.ts` lays each bone between the joints `frameAt` and `fingerBones` give. Elbows, wrists,
  knees, ankles and finger joints land within 0.01 cm on four climbs. The drawn hips and shoulders sit further in than
  the motion's, which are at the outside of the body.
- **Ankles.** The first look showed odd feet. On nine climbs the toes were 75 degrees off a relaxed foot in the worst tenth
  of frames. The solver now pays for that (`ankle.ts`), and it is 61. Turning the foot afterwards instead moved the
  ankle, and the body then jumped.
- **Not used: NeDO**, a learned cloth solver (https://github.com/zhojyu/nedo, Apache-2.0). Its code is tested on Linux with
  an NVIDIA GPU only, and the climb can be scrubbed to any second, which a simulation that runs forward cannot follow.
- **Limits.** Jackets stop at the hip: a long coat would cut through a raised thigh. The body is solid, so it hides
  holds the see-through mannequin shows.

## Hands and feet on the real shape
Decided 2026-12-24. Fingertips aimed at a fixed 4 cm off the wall and toes at 2.5, whatever the hold. At default size
that point was up to 13 cm inside a crimp and 22 cm inside a volume.
- **As drawn.** They land on the hold the wall shows, though it draws a crimp 19 cm wide where a real one is 8.
- **Chosen once a grab.** The climb is planned roughly first, which tells where each arm is. The hand's place and each
  finger's bend are then picked to suit it and held for the whole stay, and the climb is planned again. Picked from
  the first estimate of the hips instead, wrists bent further: 47 degrees at the median, not 39.
- **How.** A grid round the hold holds the distance to its surface (`distanceField.ts`). Thousands of places are
  tried on it, and the best are closed finger by finger (`handGrasp.ts`). A foot stands on the ball of its toes.
- **Motion only.** Grades and betas still know a hold by its type and size.
- **No underclings.** A hold bolted upside down is held by its best upper edge, since the generator does not know the turn.
- **Passes when,** on every model, loaded fingertips and toes are within 0.5 cm of the surface and no finger is more
  than 0.5 cm inside it. Then a climber looks at close-ups, done 2026-12-28.

Measured 2026-12-24. On all 40 models at default size, and on 640 mixes of model, wall angle, turn and size, fingertips
and toes were within 0.38 cm of the surface and fingers at most 0.25 cm inside; `holdContact.test.ts` keeps the 40. On the
32 problems of the real wall (24 different ones, 52,319 frames), looked at 20 times a second:

| | Fixed distance | Real shape |
|---|---|---|
| Checks with a finger in the hold it is on | 23,440 | 0 |
| Checks with a finger in a hold on the way to one | 789 of 5,304 | 47 of 5,118 |
| Wrist bend, median, 90th, 99th percentile | 35, 75, 107 deg | 39, 74, 112 deg |
| Frames where a joint moves over 8 cm | 8 | 7 |

- **Left.** In 0.9% of moving checks a finger still clips a hold, by up to 2.8 cm. A free hand can pass through one.
- The mannequin stays in the app as a third choice beside the man and the woman: it alone shows the holds behind it.

## Limits of the reference
One vertical wall, two roped routes, climbers from first-timer to 15 years. It says nothing about
overhangs, jumps or hard bouldering. The depth in each body is the model's estimate from one image.

## Rejected
- **AscendMotion and CIMI4D** (climbers in motion capture suits, overhangs and bouldering included):
  requested by email, non-commercial only (http://www.lidarhumanmotion.net/license/).
- **A physics-trained climber** (Kang et al. 2025, doi 10.1111/cgf.15284): no released code found, and
  it would need training here.
- **Tuning `kneePoles`.** It would turn the knees in, but the hips would still face the wall square.

## Next, after the body
Watched on the Problems page 2026-12-28, a climber saw crossed legs, a foot hanging beside nothing and a body that
rises as if it floats. Measured on the 24 different problems (332 steps), all three start in the beta, not in the motion:

| In the beta or the motion it leads to | Now |
|---|---|
| Steps with both hands matched on one hold | 211 (64%) |
| Steps with both feet on one hold | 123 (37%) |
| Steps with one foot on nothing | 76 (23%); its toes are 8.7 cm off the wall at the median, 34 at the 90th percentile |
| Steps with the feet crossed by more than 10 cm | 11, in 5 problems |
| Moments the hips rise while no standing leg gets longer | 42%, most of them with the hands matched |

The solver (ADR-029) puts no price on a match, on crossed feet or on two feet sharing a hold, and does not know that a foot can press on
bare wall. Changing that changes grades, so the BetaMove and grade checks have to run again. Decided in ADR-029, amendment
2026-12-29, and built 2026-12-30.

Both feet share one hold in 9 of 19 steps of the V4 problem measured. climbing-beta
(https://github.com/1SS28/climbing-beta, AGPL-3.0, so ideas only) met the same fault and fixed it with a
least torso span, at most two limbs a hold, and feet that press on bare wall.
