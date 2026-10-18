# Motion and usability audit (2026-10-03)

A pass over every page and the editor's main gestures, looking at what moves, how
long it takes, whether it helps the user, and where the interface leaves them
guessing. Paths are relative to `apps/web/src/` unless they start with `docs/` or
`tools/`.

## Method

- Code inventory: every `useSpring`, `useFrame` lerp, CSS transition, keyframe and
  timer that animates something.
- Headless Chromium through Playwright at 1440x900 and 390x844, light and dark, on
  landing, editor, about, scan and a 404. Headless WebGL ran on Metal
  (`--use-angle=metal`) at 120 rAF per second; SwiftShader managed 2, too slow to
  judge timing.
- Editor walkthrough recorded to video (Playwright, 25 fps). A 24px square in the
  page corner flips black and white at each action, so frames line up with events
  exactly. Settle times are the last frame whose mean pixel change in the canvas
  exceeds 0.08 (on 0 to 255 grey), followed by 8 quiet frames.
- Spring settle and overshoot simulated from the code's own parameters (mass 1,
  1ms steps, settle = within 1% of the target).
- Frame strips cut with ffmpeg (`crop`, `scale`, `tile`), the review technique from
  `howseen-ai/claude-motion-design` (see the last section).

Screenshots, strips and videos from the run are not committed; the method above
reproduces them.

## Motion inventory

| What | Where | Timing | Easing or spring | Reduced motion |
|---|---|---|---|---|
| Hold pop-in, hover and select scale, move, rotate | `pages/editor/components/WallCanvas3D/components/HoldMesh.tsx:121-141` | settles in 0.62s | spring 300/15, damping ratio 0.43, 22% overshoot | no |
| Hold delete shrink | `HoldMesh.tsx:134` | 0.20s | spring 300/26, clamped | no |
| Panel bend | `pages/editor/components/WallCanvas3D/hooks/useFaceAngleSprings.ts:8-9` | 0.62s | hand-rolled spring 90/18, ratio 0.95 | no |
| Blade cut opens and settles | `useFaceAngleSprings.ts:13` | same spring, starts 8 degrees open | as above | no |
| Seam flash after a cut | `pages/editor/components/WallCanvas3D/config/seamStyle.ts:6`, `hooks/useWallFaceAppearance.ts:66-71` | 350ms | linear (react-spring duration default) | no |
| Trimmed piece falls | `pages/editor/components/WallCanvas3D/components/LeavingPanel3D.tsx:15-16,63` | 700ms, 120 degrees, fades out | easeInQuad | no |
| Blocking hold lit after a stopped bend | `pages/editor/components/WallCanvas3D/hooks/useBlockingHoldFlash.ts:5` | 900ms on, then off | colour snaps, scale uses the hold spring | no |
| Camera framing and Reset view | `pages/editor/components/WallCanvas3D/hooks/useEditorCamera.ts:70-108`, `constants/editor3d.ts:13` | 90% in 1.42s, 99% in 2.84s; Reset view measured moving for 3.8s | exponential approach, 1.6 of the remaining distance per second | no |
| Camera swing toward an edge-on panel | `hooks/useSelectionSwing.ts:76-86` | same rate | same | no |
| Selection cord | `pages/editor/components/SelectionPanel/utils/rope.ts:21-32`, `hooks/useSelectionRope.ts` | measured settling for 1.44s after a select | Verlet, gravity 3400 px/s2, slack 1.5, damping 0.9 per frame, 8 passes | no |
| Buttons, tool rail, swatches hover and press | `components/ui/button.tsx:15`, `pages/editor/config/editorControlStyles.ts:5`, `pages/editor/components/ColorSwatches.tsx:39` | 150ms | Tailwind default `cubic-bezier(0.4, 0, 0.2, 1)` (read at runtime) | buttons only (`motion-reduce:transition-none`) |
| Dialogs (save, load, confirm) | `components/ui/dialog.tsx:40,64` | overlay 150ms, card 200ms | fade, card zooms from 95%, CSS `ease` (read at runtime) | no |
| Loading bar | `pages/editor/components/EditorLoading.tsx:24` | 200ms per step | Tailwind default | no |
| Loading overlay exit | `EditorLoading.tsx:12`, `pages/editor/hooks/useEditorLoading.ts` | removed 400ms after loads go quiet, in one frame | none | n/a |
| Scan ticker | `index.css:145`, `pages/scan/components/TickerTape.tsx:16` | 22s loop | linear | yes |
| Landing shoe | `components/three/Scene.tsx:55-61,77-78` | continuous | drei `Float` speed 1.5, `autoRotateSpeed` 0.5 | no |

Distinct timing models in use: three spring settings, one exponential camera ease,
one Verlet cord, three CSS curves (Tailwind default, `ease`, linear), one
easeInQuad. Two of the 16 rows honour `prefers-reduced-motion`.

## Status (2026-10-16)

Findings 1 to 8 are fixed on branch `motion/tokens`, on the tokens in
`apps/web/src/lib/motion.ts` (ADR-017). Measured headless (Chrome, Metal) at
1440x900; the numbers come from the springs' own values read every frame.

| Finding | Fix | Measured after |
|---|---|---|
| 1. Reset view holds the camera | a press or wheel on the canvas ends a refit or reset | grab 325ms into a reset: 0m of camera travel afterwards (3.06m before it) |
| 2. No reduced motion | `usePrefersReducedMotion`: springs land at once, camera jumps, cord hangs straight, landing shoe still, dialogs fade without zoom, trim fades without swinging; seam flash and blocking red stay | place, rotate, refused drop and Reset view each finish in one frame; delete still removes the hold |
| 3. Hold overshoot | spring.hold 300/26 for every key | place peaks at 102.7% of final size (was 122%) |
| 4. Rotate and refused drop snap | `from` restates only scale; tracking reads whether the hold is carried, not the drag flag; target unwrapped to the nearest turn | R from 0 turns to -10 degrees over 15 frames (min -10.27); a refused drop travels 1.785m back over 27 frames, largest single frame 13% of it |
| 5. Cord | damping `0.9 ** (delta * 60)`, a floor 12px above the overlay's bottom, the rope kept between selections | a free point coasts the same distance at 60 and 120 Hz (was half at 120) |
| 6. Camera tail | spring.camera 220/32 for framing, reset and swing (picked on pixels over the 120/24 proposed below) | Reset view settles in 455ms (was 3.8s) |
| 7. Theme mixed frame | whole-page view transition over 200ms; control transitions off until it lands; instant swap without view transitions or under reduced motion | no mixed frame in the strip; the switching class clears about 300ms after the click |
| 8. Overlay cut | 200ms opacity fade, then unmount; clicks pass from the start of the fade | covered by `useEditorLoading` tests. The fade also plays under reduced motion, since it has no travel |

Cause of finding 4, isolated in the running editor: react-spring 10 records a
restated `from` as the next animation's start, so `rz` went 0 to 350 in one
frame; and `immediate` read the gesture's drag flag, which `finishGesture`
clears after `dropHold` has already sent the hold home.

## Status (2026-10-18)

| Finding | Outcome |
|---|---|
| 9. Blade straight on | Closed without code. A blade cut selects the new piece (`selectedFaceId: cut.newFaceId` in the blade branch of `releaseSeam`, `stores/wallStore.ts`, there since 61ae372 on 2026-08-14), so the panel focus dims every other panel 45% toward the scene colour (`useWallSceneState.ts`) and the new piece stays marked until the selection changes. The seam flash eases over `DURATION.emphasis` (350ms) with `EASING.standard` since a4cf332 (2026-10-16), once per cut since baf3847. Checked on straight-on frames of a blade cut on main 8ea261a: the premise below, that the linear flash carries the whole signal, no longer holds |
| 10. Landing copy | The Studio card has its own line on what the editor does today (`landing.studio.description`). `about.pillars.studio.description` was not reused: the hero subtitle already says that sentence word for word. The unused `landing.features` strings are gone from all three locales |
| 11. Reasons on hover only | Unavailable controls are `aria-disabled` and a press writes the reason beside them for 4s (`UNAVAILABLE_REASON_MS`): the rail's hint line, or a strip at the bottom of the hold or panel card (ADR-008, amended). Covers type, model, RANDOM, Rotate, bend presets and Remove panel. The hover tooltip stays |
| 12. 32px phone targets | A `touch-target` utility (`index.css`) centres an invisible hit box of at least 44px on a control under `(pointer: coarse)`, so the drawn size stays. Applied to theme, the nav links, Reset view, Undo, Redo, Save wall, the file menu, the phone rail toggle, the card's close button and the colour swatches. Rows widen their gap on coarse pointers to a 44px pitch: toolbar 8 to 12px, nav 2 to 6px and nav to theme 8 to 12px below 640px, swatches drawn at 32px 12px apart (22px 4px apart before). Measured in headless Chrome at 390x844, coarse pointer, light and dark: 22 controls probed with `elementFromPoint` through their centres, every hit run at least 44px wide and tall, so no box overlaps a neighbour; header 66px and toolbar 74px tall before and after, no horizontal scroll. Desktop at 1440x900 with a seeded `Math.random`: rail, toolbar and hold card screenshots byte-identical to main 8ea261a in both themes |
| Smaller notes | The blocking-state comment in `holdVisualConfig.ts` matches the code (grows 10%, opaque, red glow). The dialog overlay enters on `duration-200` like the card, `DURATION.base`; it ran on tw-animate's 150ms default |

## Findings, ranked

### 1. Reset view takes the camera back from the user for about 4 seconds (S)

After Reset view or a reshape that triggers a refit, `useProfileFraming` writes the
camera position every frame until it settles (`useEditorCamera.ts:70-108`). Nothing
cancels it when the user grabs the canvas. `useSelectionSwing` already does exactly
that (`useSelectionSwing.ts:37-44`, "the hand always wins"). Measured: a pan
released 0.5s into a reset kept moving for 4.0s, drifting back to centre; the same
pan with no reset pending stopped in 0.84s (OrbitControls damping).

Fix: on canvas `pointerdown`, clear `refitting` and `straighten` the same way the
swing clears its goal.

### 2. Nothing in the 3D scene respects reduced motion (M)

Only `button.tsx:15` and `TickerTape.tsx:16` check `prefers-reduced-motion`. Hold
springs, bends, camera moves, the cord, the panel fall, dialogs and the landing
shoe's float and auto-rotate all run regardless. The camera moves are the largest:
the whole scene travels for up to 3.8s.

Fix: one `usePrefersReducedMotion` hook. Under it: react-spring `immediate: true`,
camera jumps to its goal, the cord draws straight, the landing shoe holds still,
and dialogs fade without the zoom. Feedback that carries meaning (seam flash,
blocking hold) stays, as a colour change without travel.

### 3. Holds overshoot 22% when they appear (S)

The hold spring is 300/15, a damping ratio of 0.43 (`HoldMesh.tsx:135`). A placed
jug grows to about 1.22 times its size before settling; the pop-in strip shows it.
Holds are drawn at real size since 2026-09-25, so for those frames a hold is larger
than its collision box and larger than the gym hold it stands for. The delete
shrink already moved to 300/26 to stop a negative-scale flip.

Fix: use 300/26 (ratio 0.75, 2.7% overshoot, settles in 0.38s) for scale, position
and rotation alike. It is the value the delete path already uses.

### 4. Rotate and a refused drag's return snap instead of springing (M)

Pressing R, or letting go of a hold over a blocked spot, changes the picture in one
video frame: per-frame change on the hold region was 3.6 on the first frame after
R, then 0.45 or less. The blocked-release strip shows the hold back at its start in
the frame after release. ADR-007's amendment describes the return as a spring.
Likely causes, not yet isolated: `from` restates the current `px`, `py`, `rz` on
every render (`HoldMesh.tsx:129`), and `immediate` reads `isDraggingAny`, which can
still be true on the render that commits the release (`HoldMesh.tsx:136`).

Trap for the fix: `getNextRotation` wraps 0 to 350 with `ROTATION_STEP = -10`
(`pages/editor/components/WallCanvas3D/utils/holdActions.ts:5`,
`constants/editor3d.ts:51`). Once `rz` animates, the first R on any hold would spin
it 350 degrees the long way. Animate the shortest arc (unwrap the target against
the current value) in the same change, with a test.

### 5. The selection cord sags off the canvas and re-swings on every select (S)

Slack 1.5 makes the cord half again as long as the gap it spans (`rope.ts:29`).
With a panel selected the card sits top right and the anchor on the panel edge, and
the cord hangs below the bottom of the canvas, crossing the wall (panel-selected
screenshot). Each new selection restarts the simulation; measured motion lasted
1.44s. Damping 0.9 is applied per step, not per second (`rope.ts:30`, applied in
`stepRope`), so after one second a 60 Hz display keeps 0.18% of the cord's speed
and a 120 Hz one keeps 0.0003%: the cord settles faster and swings less on faster
screens.

Fix: damping as `0.9 ** (delta * 60)`; cap the sag so the lowest point stays
inside the overlay; carry the existing rope over when the selection changes rather
than starting from a straight line.

### 6. Camera moves have a long exponential tail (S)

`CAMERA_EASE = 1.6` covers 90% of a move in 1.42s and 99% in 2.84s
(`constants/editor3d.ts:13`); the measured Reset view moved for 3.8s. The last
second is a slow creep, and it makes finding 1 last longer.

Fix: a critically damped spring on the same goals. 120/24 (ratio 1.1) settles in
0.73s with no overshoot; keep one shared rate so the swing and the framing stay in
step.

### 7. Theme switch shows a mixed frame (S)

Page colours swap in one frame while every control with `transition-all` fades
over 150ms. The screenshot 60ms after the toggle shows dark chrome with half-faded
light buttons. `applyTheme` is in `stores/theme.ts:43`.

Fix: set an attribute that disables transitions for one frame during the swap, or
run the swap inside `document.startViewTransition` for a single cross-fade.

### 8. The loading overlay cuts instead of fading (S)

`EditorLoading.tsx:5` says the overlay fades itself out; line 12 returns `null` as
soon as `ready` is true, so the poster disappears in one frame and the wall appears
behind it.

Fix: 200ms opacity fade, then unmount. Under reduced motion, keep the cut.

### 9. The blade's open-and-settle is near invisible straight on (S)

A new piece starts 8 degrees open (`useFaceAngleSprings.ts:13`) so the cut is seen
to happen. From the default straight-on framing, an 8 degree turn about a
horizontal hinge shortens the panel's projected height by 1 - cos 8 = 1.0%, and the
blade strip shows no visible opening. The 350ms linear seam flash carries the whole
signal.

Fix: ease the flash out rather than linearly, and briefly tint the new piece (the
dim the focus system already uses, inverted) for the length of the settle.

### 10. Landing copy: the Studio card describes the project, not the editor (S)

`pages/landing/index.tsx:18` renders `about.subtitle` ("A personal project built by
a climber, for climbers.") under the Studio heading; About's Studio card uses the
editor's description. The locale files also carry unused `landing.features`
strings saying a genetic algorithm creates routes graded V0 to V10
(`i18n/en-us.json`), which the product does not do yet.

Fix: use `about.pillars.studio.description`; delete the unused feature strings in
all three locales.

### 11. Unavailable controls explain themselves only on hover (M)

A greyed type or model keeps its pointer events so the `title` tooltip can give the
reason (`pages/editor/config/editorControlStyles.ts:13-18`, ADR-008). Touch has no
hover, so on a phone the reason never appears.

Fix: on tap of an unavailable control, write the reason into the rail's existing
hint line for a few seconds.

### 12. Phone header targets are 32px (S)

Measured at 390x844: theme, Reset view, Undo and Redo are 32x32 (`button.tsx`,
size `icon-sm`), colour swatches 24x24 with a 6px gap (`ColorSwatches.tsx:30,39`).
Both pass WCAG 2.5.8 (24px) and sit under the 44px touch guidance, on the controls
a phone user reaches for most.

Fix: 40 to 44px on `(pointer: coarse)`.

### Smaller notes

- The blocking-state comment says the hold goes semi-transparent; its opacity is 1
  (`pages/editor/components/WallCanvas3D/config/holdVisualConfig.ts:27-35`).
- Dialog overlay (150ms) and card (200ms) enter on different durations.

## Proposed motion tokens

Taken from the values the code already uses most, so later work picks from these
instead of adding new ones.

| Token | Value | Comes from | Use |
|---|---|---|---|
| `duration.fast` | 150ms | Tailwind default on every control | hover, press, toggles |
| `duration.base` | 200ms | dialog card, loading bar | popovers and dialogs in and out, overlay fades |
| `duration.emphasis` | 350ms | seam flash | one-off highlights |
| `duration.exit3d` | 700ms | trim fall | objects leaving the scene |
| `ease.standard` | `cubic-bezier(0.4, 0, 0.2, 1)` | Tailwind default | CSS by default |
| `ease.exit` | easeInQuad | trim fall | things leaving |
| `spring.hold` | tension 300, friction 26 (ratio 0.75, 2.7% overshoot, 0.38s) | delete shrink | hold scale, position, rotation |
| `spring.panel` | 90 / 18 (ratio 0.95, 0.62s) | bend | panel angles, cut settle |
| `spring.camera` | 220 / 32 (ratio 1.08, 0.52s); 120 / 24 was proposed, 220 / 32 picked from rendered options | motion-design skill's "heavy" preset, quickened | framing, reset, swing |
| `reduced` | springs `immediate`, travel removed, fades kept | | `prefers-reduced-motion: reduce` |

Rules carried over from the motion-design skill: no spring below a damping ratio of
0.72, no linear easing on UI.

## From howseen-ai/claude-motion-design

A Claude Code skill for making promo films in code: one `seek(t)` HTML page,
screenshotted once per output frame by Playwright and encoded with ffmpeg. Three
parts apply to a product UI:

- Spring discipline (SKILL.md section 9): presets snappy 320/30, default 170/26,
  heavy 120/24; its anti-"AI motion" rules ask for a damping ratio of at least
  0.72, one thing moving at a time, and no linear motion. Findings 3 and 6 come
  from holding the editor to that.
- The critique loop (section 8): contact sheets and 12-frame strips around fast
  moves with ffmpeg `tile`, scored by a reviewer separate from the builder. Its
  `pops` check flags frame-diff spikes three times their neighbours. This audit
  used the same pieces on a real-time recording, plus a corner marker to align
  events, which a real-time app needs and a `seek(t)` film does not.
- Capture hygiene (sections 3 and 9c): wait for `document.fonts.ready`, pause
  `document.getAnimations()` and set `currentTime` to freeze CSS motion at an exact
  time for stills. Its WebGL advice is SwiftShader; on this Mac, headless Chromium
  with `--use-angle=metal` ran the editor at 120 frames per second.

Not applicable: the beat map, music and SFX pipeline, stock asset sourcing, and the
frame-locked remake mode.
