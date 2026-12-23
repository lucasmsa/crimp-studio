# ADR-032: A climber figure acts out the solved beta

## Status
Accepted 2026-12-22. Builds on ADR-029. Goes ahead of the order in ADR-030, which held the figure
until the generator met its quality bar: watching a line climbed is also a way to spot a bad one.
ADR-033 replaces the poses and the timing.

## Context
The solver returns which limb moves to which hold, and drops the body pose it fitted for each
stance. Refitting them on 16 solved problems (the saved real wall, V2 to V5, own holds and new)
gave a valid pose for every step, 8 to 20 steps a problem. Each pose is fitted alone, so the pelvis
moves 28 to 52 cm a step on average and up to 93 cm. On the wall's own holds a foot is off in 3 to
6 steps a problem, since the solver stands only on holds and the floor.

## Decision
- **Purpose.** It teaches the beta: which limb goes where, in what order. Readable beats realistic.
- **Poses.** The page fits the poses of a beta as one path that keeps the pelvis travel short, then
  moves between them. Elbows and knees come from two-link geometry. No physics, no trained model.
- **Playback.** The figure waits on the start holds, climbs once on Play and stops at the top. About
  2 s a hand move and 1.1 s a foot move, slower on the crux, and longer when a limb has far to go.
  With reduced motion it steps from pose to pose.
- **Jumps (added 2026-12-22).** The solver keeps the feet on through a jump, though the body often
  cannot reach the catch with them on. Then the feet cut loose, and the lower hand too if the holds
  are too far apart. Stretching the limbs was rejected.
- **Crux arrow (added 2026-12-22).** Shown while the figure waits, hidden while it climbs, back at the top.
- **View.** The body is see-through, and the next hold is highlighted.
- **Step list.** One row per hand move with its foot moves folded in, naming a flag, feet off or a
  jump. Built 2026-12-23 as a ladder beside the wall, read from the bottom up, with each hand on
  its own side. Picked over written rows under the card and a numbered strip under the wall. It
  has its own column, since on the wall it covered the climber near the right edge. A row plays
  its move and stops, so the feet are seen moving.
- **Saving.** A kept problem stores its steps (limb, hold, difficulty, jump) and starting contacts,
  not poses, in a new save version. New holds get their bolted-on ids. If the wall under it has
  changed, or it has no beta, the page solves it again, saves the result and says so. If the grade
  changed, the saved one is updated and the card says what it was. If it no longer goes, the page says that and shows no figure.
- **Look (picked 2026-12-22).** A jointed mannequin: pale blue see-through body, dark balls at every
  joint, ink outline. Left hand and foot blue, right ones pink, and solid, since see-through blue
  turns muddy over an orange hold. Picked over a dressed character (its colours compete with the
  holds), a flat tape figure (thin from the side) and a ghost (bends hard to read). Rendered in the
  real scene on branch `feat/climber-figure`.
- **Who draws it.** Drafted in code as one 3D file with a separate piece per body part, then
  reshaped by hand in Blender.

## Technique rules

| Technique | Trigger | Figure | Source |
|---|---|---|---|
| Weight first | every move | body shifts, limb moves, body settles | Low 2005: about 0.9 to 1.0 s before the hand leaves, 0.8 to 1.1 s after it lands, on an overhanging wall. Quaine and Martin 1997, summary only: forces change before the foot leaves |
| Straight arms, hips in | holding still | long arms, hips near the wall | Gripped, Alpine Institute |
| Flag | one foot on, one off | free leg out to the side, for balance | Gripped, Alpine Institute |
| Rock-over | high foothold | hips over the foot before standing | modelled, no source found |
| Jump | the step is dynamic | sinks, drives from the hips, catches near the top, settles | coaching advice, not measured |
| Feet off | both feet off | legs hang | the solver's own stance |

Sources: Low, *Biomechanics of Rock Climbing Technique*, Leeds PhD 2005
(https://etheses.whiterose.ac.uk/id/eprint/5391/1/418786.pdf); https://gripped.com/?p=38334;
https://www.alpineinstitute.com/climbing-technique-outside-edge-flag-and-drop-knee/. "Hips in" is
not universal: a review cites one study where experienced climbers kept their centre of mass
further from the wall (https://shura.shu.ac.uk/13062/).

## Checks
- On every frame, planted hands and feet stay on their holds, no limb is longer than its bones, and
  the body stays out of the wall.
- Clips of three problems are watched by a climber, who names the moves that look wrong.

Measured 2026-12-22 on the saved real wall, 32 climbs (V2 to V5, own holds and new), 48,876 frames
at 60 fps: no joint behind a panel and none faster than 6.7 cm a frame. The hips move 31 cm a step
on average and up to 104 cm: pricing travel higher got 20 cm but left the arms bent and the hips
beside the holds. The head is also kept 12 cm off the panels of the held and next holds (added with
playback, checked on the test walls only). Not checked: the body against volumes and other holds, and against itself.

Found 2026-12-23, watched by a climber: the legs swing sideways and the body moves unlike a
person. Measured on two climbs: the knee bends mostly sideways in 71 and 79% of leg frames, and the
hips stop 11 times in 11 steps and 18 times in 19. `kneePoles` ranks a knee pointing out to its side
as the most natural, the pelvis cannot turn (`Body` is a position and a lean), and every step eases
to a stop.

## Rejected
- **NVIDIA Kimodo.** Takes hand and foot targets, but is not aware of objects around the figure,
  makes 10 s at most and needs an NVIDIA GPU (https://huggingface.co/nvidia/Kimodo-SOMA-RP-v1).
- **A physics-trained climber.** The 2019 version moves one or two limbs at a time with no leaps
  (Naderi et al.), and no reusable code was found. A 2025 paper (doi 10.1111/cgf.15284) is unread.
- **MoonBoard data.** It lists holds, not body movement.
- **Saving poses.** They would go stale with any change to the figure.

## Consequences
- The figure shows the solver's choices, odd ones included. A wrong-looking sequence is a solver
  fault, not an animation one.
- Left out: smearing (next, since it changes grades), drop knees, heel and toe hooks, other body
  sizes, and the loader animation.
