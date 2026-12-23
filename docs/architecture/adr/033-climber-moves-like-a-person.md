# ADR-033: The climber moves like a person, checked against real climbs

## Status
Accepted 2026-12-23. Replaces the pose and timing model of ADR-032; its look (but for the hands and feet),
playback and step list stay. Not built yet.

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
Both feet share one hold in 9 of 19 steps of the V4 problem measured. climbing-beta
(https://github.com/1SS28/climbing-beta, AGPL-3.0, so ideas only) met the same fault and fixed it with a
least torso span, at most two limbs a hold, and feet that press on bare wall.
