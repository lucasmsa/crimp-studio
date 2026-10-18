# Crimp Studio performance audit

Branch `feat/hold-styles` at d88deeb, production build, measured 2026-10-15 on this Mac in headless Chrome (`channel: 'chrome'`, `--use-angle=metal`), 1440x900 viewport, device pixel ratio 2 unless stated. No app code was changed; fixes were tested on patched copies of the built bundle. File and line references are at d88deeb; later commits on the branch moved some lines in `wallStore.ts`.

## How the numbers were taken

- Frame time is the interval between `requestAnimationFrame` callbacks with Chrome's frame-rate limit off. It measures how long the browser takes to produce a frame (CPU and GPU together), not what a vsynced screen shows. A 60 Hz screen needs 16.7 ms; a 120 Hz ProMotion screen needs 8.3 ms.
- Draw calls and triangles come from wrapping `drawElements`/`drawArrays`; textures and buffers from counting `createTexture`/`deleteTexture` and `createBuffer`/`deleteBuffer`; React commits from a stub devtools hook; long tasks from `PerformanceObserver`.
- Walls were seeded into `crimp.wall.current`: mixed jugs, crimps, slopers, pinches and pockets on a grid, 4% volumes across Ply, Glass and Macro, finishes cycling plain, dual-tex and wood, every fourth hold chalked.
- Absolute frame times moved by up to 1.5x between batches (the first 200-hold batch idled at 14.1 ms p50, a later one at 9.1 to 10.0 ms), so every fix below is compared against a baseline from its own batch. Within a batch, two baseline runs differed by about 1 ms.
- The harness is in `tools/perf/` (see its README); `tools/perf/baseline.json` holds the 2026-10-16 baseline at 0, 30, 100 and 200 holds.

## Headline at 200 holds (first batch, dpr 2)

| Interaction | p50 ms | p95 ms | Long tasks in 3 s |
|---|---|---|---|
| Idle | 14.1 | 16.0 | 0 |
| Drag one hold | 13.7 | 16.1 | 1 |
| Box select | 14.0 | 32.9 | 7 |
| Drag a group | 14.1 | 33.6 | 0 |
| Orbit | 14.9 | 18.6 | 0 |

- 777 draw calls and 3,472,542 triangles every frame, including frames where nothing moves.
- 1,514 live WebGL buffers; JS heap 183 MB idle, up to 298 MB during interactions, against 25 MB for an empty wall.
- The same wall at dpr 1 idles at 6.6 ms p50, so most of the frame at dpr 2 is per-pixel GPU work.
- Against a steady 60 fps (16.7 ms p95): idle, single drag and orbit are at the edge; box select and group drag miss by 2x. Against 120 Hz nothing passes.

Scaling (first batch, idle draw calls): 7 at 0 holds, 125 at 30, 393 at 100, 777 at 200.

## Findings, ranked by gain per effort

### 1. Fonts block first paint on every page (S)

- Measured: first contentful paint 2,452 to 2,588 ms on `/` from localhost, while the JS bundle arrives by 82 ms. The two fontshare stylesheets answer at about 2.4 s and are render-blocking. One `/editor` load hit 9,656 ms when fontshare was slow. With fontshare blocked, FCP on `/` is 124 to 136 ms.
- Cause: `apps/web/index.html:12-13` loads Satoshi and Clash Display as `<link rel="stylesheet">` from api.fontshare.com.
- Fix: self-host the woff2 files in `public/fonts` (confirm the Fontshare license terms first), declare `@font-face` with `font-display: swap`, and preload the two faces used above the fold.
- Expected gain: FCP from about 2.4 s to the low hundreds of ms locally, and no dependency on a third-party CDN for first paint.
- Result (2026-10-16, `perf/pass-1`): first contentful paint on `/`, `/about` and `/editor` went from 400, 400 and 376 ms to 152, 152 and 156 ms (medians of 5, same session; Fontshare answered quickly that day, so the 2.4 s case was not reproduced). The ITF Free Font License allows self-hosting ("You may self-host the Font Software on your own servers or infrastructure for use on your own websites and applications") but not distribution through "another font website, font library, marketplace, repository", and this repository is public, so `tools/fonts/fetch-fontshare.mjs` fetches the six weights from Fontshare's kit before dev and build and git ignores them.

### 2. The box-select rectangle re-renders the whole Canvas (S)

- Measured: during a box select, 25.7 to 29.9 textures are created and destroyed per second and 3 to 19 long tasks occur in 3 s. Texture creation stacks all lead to `EffectComposer.render` re-running `setupRenderTarget`: 363 render-target setups during one box select.
- Cause: `WallCanvas3D/index.tsx:15` keeps the selection rectangle in React state in the component that renders `<Canvas>`, so every pointer move re-renders the Canvas and its props, and the composer rebuilds its targets.
- Fix: let `HoldSelectionBox` own the rectangle (a small store or a ref it subscribes to), or memoize the `<Canvas>` element.
- Result (2026-10-16): the rectangle lives in `stores/selectionRectangle.ts` and only `HoldSelectionBox` subscribes. It had been held twice in component state, in the gesture hook (re-rendering the whole wall) and in `WallCanvas3D` (re-rendering the Canvas). Box select at 200 holds: p95 23.2 and 27.9 ms before, 13.2 and 10.9 ms after; long tasks 6 and 8 to 0; texture creation about 28/s to 0; R3F commits about 14/s to 0.
- Measured gain (memoized Canvas, A/B batch): box select p95 27.6 to 15.5 ms, long tasks 5 to 0, texture creation 26.1/s to 0.

### 3. Editor post-processing and pixel ratio (S, visual call)

A/B batch, idle p50/p95 at 200 holds, baseline 9.1/10.4 and 10.0/10.6:

| Change | Idle p50 | Idle p95 |
|---|---|---|
| `multisampling` 8 to 4 | 8.9 | 9.7 |
| `multisampling` 8 to 0, SMAA kept | 5.8 | 6.9 |
| Toon key shadow map 8192 to 2048 | 7.6 | 8.5 |
| Canvas `dpr` capped at 1.5 | 6.6 | 7.2 |
| 4x MSAA + 2048 shadow + dpr 1.5 | 4.8 | 6.3 |

- Causes: `WallScene.tsx:45` (`EffectComposer multisampling={8}` plus `SMAA` and `Vignette`), `EditorLights.tsx:35-36` (8192x8192 shadow map, at least 256 MiB at 4 bytes a texel), `WallCanvas3D/index.tsx:22` (no `dpr`, so R3F's default `[1, 2]` renders 4x the pixels on retina), `WallCanvas3D/index.tsx:33` (`antialias: true` on a canvas whose image comes from the composer).
- 8x to 4x MSAA gains nothing here. Dropping MSAA gains the most; the backlog records SMAA being added because MSAA alone stepped on dpr-1 screens, and how SMAA alone looks there is untested; a 4096 shadow map was not measured and halves the texel size of 2048 (2.4 mm against 4.9 mm over the 10 m frustum).
- Fix: cap `dpr` at 1.5 and take the shadow map to 4096 first; judge MSAA off in the editor on a dpr-1 screen before cutting it.
- Compared, not changed (2026-10-16): the same 200-hold wall built three ways and run alternately. Idle p50/p95 on a quiet machine, retina: today 9.5/10.2 ms; dpr capped at 1.5, 4x MSAA, SMAA, 4096 shadow 6.0/7.3 ms; dpr 1.5, SMAA only, 4096 shadow 4.5/5.2 ms. On a standard screen: 5.2/6.3, 4.3/5.3 and 3.8/4.5 ms. On retina the capped builds draw slightly softer outlines and grain, and SMAA alone shows a little more stepping on outlines; on a standard screen the three are hard to tell apart.
- Decided (2026-10-16): keep today's settings (full pixel ratio, 8x MSAA plus SMAA, 8192 shadow map). Compared side by side and kept. Idle at 200 holds on retina stays at 10.2 ms p95 on a quiet machine, inside a 60 Hz frame.

### 4. Every page downloads every hold model and all the 3D code (S to M)

- Measured: `/`, `/about` and `/editor` each fetch 41 GLBs, 6,653,608 bytes. The single JS chunk is 1,716 KB (about 530 KB gzip); three, postprocessing, @react-three/fiber and three-stdlib are 1,083.5 KB of it (65%), and editor page code is 107 KB.
- Cause: `appRoutes.tsx:2-6` imports every page eagerly, and `Hold3D.tsx:13` calls `useGLTF.preload` for all model paths at module load, so importing the editor anywhere starts the downloads.
- Fix: `React.lazy` per route; move the preload into the editor's mount (the loading overlay already waits on it); load Glass and Macro volume GLBs when their family is first picked.
- Expected gain: About, Scan and 404 skip the 3D chunk and 6.65 MB of models; the landing page keeps three for the shoe but drops the editor and hold models.
- Result (2026-10-16): pages are lazy chunks behind the shared header (the header is the Suspense fallback, so first paint does not wait for a page chunk), the current page's chunk starts when the main chunk runs, the preload is `usePreloadModels` on editor mount, and Fibre and Macro start loading when a volume's card opens rather than when a family is picked, so the hold never blanks while its model arrives. Medians of 5 loads: `/` fetches 1 GLB (the shoe) instead of 41, 2.85 MB instead of 8.14 MB; `/about` fetches none, 0.49 MB; `/editor` fetches 28 GLBs, 5.13 MB instead of 8.12 MB, and is ready at 953 ms instead of 1013 ms; first paint on every route is about 70 ms. Lazy routes without the header fallback put first paint at about 400 ms, which is why the fallback is there.

### 5. The canvas renders every frame while nothing moves (M)

- Measured: 777 draw calls per frame at idle with the default `frameloop`. With `frameloop="demand"` idle draws drop to 0, but a hold drag also drew 0 frames, so the drag path does not call `invalidate()`.
- Cause: `WallCanvas3D/index.tsx:22` uses the default `"always"` loop.
- Fix: `frameloop="demand"`, with `invalidate()` from drag, spring and camera paths that mutate in `useFrame`. OrbitControls already invalidates.
- Expected gain: zero GPU work at rest, which matters for laptop battery and fan noise more than for frame time.
- Result (2026-10-18): `frameloop="demand"`, with `useDemandFrames` asking for a frame on every wall store change and again after every frame in which a react-spring spring moved. A sprung value applied mid-frame never asks on its own (R3F only invalidates when no frame is pending, and one always is), so the scene asks for it through `Globals.willAdvance`. The camera refit, the selection swing and the bend springs ask for their next frame until they land; a carry, seam or bend asks on each pointer move; the empty-wall glow asks when it writes its uniforms. Reset view, the selection swing and the seam flash also ask from the effect that starts them, since that effect can run after the frame the store change asked for.
- Measured at 200 holds on one build carrying this and finding 7, before and after builds served side by side and run alternately, three runs each, one-minute load average 158 to 306 at the start of each run. Idle drew 275 to 289 frames in 3 s before and none after, and main-thread time at idle fell from about 1,000 ms per second (the harness runs uncapped) to 13 to 17. Box select drew 28 to 33 frames in 3 s instead of 3,085 to 3,690, since its rectangle is DOM. Work per drawn frame is unchanged, as it should be with 777 draw calls still in every frame: group drag p95 10.6 to 11.5 ms before, 10.0 to 10.2 after.
- Animations still play. On a 30-hold wall, placing a hold drew 84 frames, nine rotate steps 69, Reset view 96, a blade cut 73 and a trim 117, and each drew none once it had settled. With the camera pinned (reduced motion, then Reset view), the 200-hold wall, a 30-hold wall and that wall after a blade cut and a trim match before and after pixel for pixel; two loads of the before build match each other the same way, and the 30-hold wall before and after its cuts differs in 19.6% of pixels, so the comparison can see a change.
- The harness now also reports work per drawn frame and main-thread time per second, because a rAF interval stops measuring work once an idle tick costs nothing.

### 6. Per-frame CPU is draw-call overhead (L)

- Measured: in CPU profiles of a group drag, rendering is 73% of main-thread time (22.5 of 30.8 s profiled), most of it per-object program and uniform setup (`setProgram` 10.5 s, `uniformMatrix4fv` 3.2 s). Each hold draws its mesh, an outline hull, 0 to 3 finish layers, and again in the shadow pass.
- Causes: `HoldMesh.tsx:150-200` (mesh plus outline mesh per hold), `HoldSurfaceLayers.tsx:28` (a mesh per finish layer), `HoldMesh.tsx:166` (`castShadow` per hold).
- Fix: one `InstancedMesh` (or `BatchedMesh`) per model variant for holds and for outlines, with colour as an instance attribute; finishes as a material variant rather than extra meshes.
- Expected gain: draw calls from 777 to tens; CPU per frame mostly gone. Largest change in the list.
- Result (2026-10-18): every panel draws its holds through `InstancedMesh` batches (`utils/holdInstanceBatches.ts`), one per geometry, texture and transparency: bodies, ink hulls and finish or chalk layers, with shadows from the bodies. Colour, emissive and opacity move from material uniforms to per-instance flat varyings, so each fragment reads the value its own mesh had. A hold keeps its mesh as a stand-in on a layer the camera skips (`HOLD_PROXY_LAYER`): springs, picking, box selection and collision measurement read it as before, and the batches copy its transform in every drawn frame. A falling offcut, the thumbnail studio and the standard rig still draw each hold itself.
- `InstancedMesh` rather than `BatchedMesh`: instancing keeps finding 7's shared geometry (a batch points at the same vertex buffers), and a CPU profile of a single-hold drag at 200 holds puts three's `render` at 63.3% of busy samples before and 62.1% after, with `uniformMatrix4fv` still the top self time (29.5% and 27.4%) with about a quarter of the draw calls. The remaining frame time is spent waiting on the GPU inside GL calls, which fewer draw calls would not remove.
- Measured at 200 holds, before and after builds served side by side and run alternately, three runs each, one-minute load average 14 to 37: draw calls per drawn frame 776 to 783 before, 205 to 206 after. Work per drawn frame at p50: single-hold drag 3.6 to 3.9 ms before, 2.1 to 2.6 after; group drag 6.8 to 7.7 before, 3.1 to 4.5 after. The p95 did not settle: an earlier round of the same build before a memoisation fix, under heavier load (29 to 141), read 13.7 to 18.9 ms before and 9.3 to 10.9 after, this one 14.3 to 17.8 before and 12.7 to 19.7 after. Copying 64 moving holds into the batches costs 0.13 ms at p50 and 0.49 at p95 per frame in Node, so the tail is not that copy. Hover with Place Holds armed stays at 15 to 18 ms per drawn frame at p50 in both builds; it is not draw-bound.
- 205 draw calls, not tens: a batch is split by model and size, and again by finish texture (three pooled drawings per kind) and by plain versus textured geometry. Merging those through a texture array would cut the batches further; with the frame waiting on the GPU, it was not worth the shader work here.
- Live WebGL buffers 283 before and 706 after (each batch holds its instance matrices, colours and emissives); programs 11 and 15. The editor's loading overlay left 1,547 to 1,707 ms after load before and 1,519 to 1,657 after.
- Not pixel for pixel: with the camera pinned, stills differ in 0.003% to 0.032% of pixels (138 to 1,351 of 4,200,768), at most 95 of 255 on one channel, in single pixels at ink edges, bolt-hole rims and toon band boundaries. The GPU multiplies a hold's instance matrix and the batch's matrix in two steps where one mesh did it in one, and the float rounding moves those pixels. Two loads of either build match each other exactly. The still of a carry onto another hold is not repeatable on either build under load (two runs of one build differ in 94,387 pixels), so its dark-theme pair, where both builds left the carried hold in the same place (241 differing pixels), stands for it.

### 7. Hold geometry is copied per hold (M)

- Measured: heap grows from 25 MB (empty) to 183 MB idle at 200 holds; live WebGL buffers from 8 to 1,514.
- Causes: `useHoldGeometry.ts:40` clones and scales the model per hold, `HoldMesh.tsx:107` builds an outline hull per hold, `useHoldSurface.ts:25` builds a non-indexed surface copy per textured hold. All three depend only on model and size.
- Fix: cache geometry, outline and surface by `variant:size`; dispose on last use.
- Expected gain: memory roughly flat in hold count; faster mount for large walls. Prerequisite for finding 6.
- Result (2026-10-18): `holdGeometries` (`utils/holdGeometrySet.ts`) keeps one geometry, outline hull and textured surface per model and scale, and every hold of that shape draws them. Holds count themselves in from an effect; the last one out disposes all three a microtask later, so a hold unmounting while another of the same model mounts in the same commit does not rebuild it. Procedural shapes are randomised as they are built, so their key carries the hold id. Before this, the per-hold clone and outline were never disposed.
- Measured in the same alternating runs as finding 5, at 200 holds after the bench's interactions: live WebGL buffers 1,516 before and 283 after, JS heap 175 to 237 MB before and 57.2 to 58.5 MB after. The editor's loading overlay left 2,464 to 2,636 ms after load before and 1,528 to 1,851 ms after.

### 8. Group drag rebuilds every collision solid per held hold (S)

- Measured: 6% of group-drag main-thread time in `holdGroup` > `findHoldObstruction` > `collectWallSolids` and `boxPrism`.
- Cause: `wallStore.ts:1044-1068` calls `findHoldObstruction` once per held hold, and `wallLegality.ts:234` recomputes face transforms, surfaces and every other hold's solid each call: about k x n prism builds per pointer move (64 x 200 in the test).
- Fix: build transforms, surfaces and solids once per move and test each held hold against them.
- Expected gain: the 6%, and linear rather than k x n growth.
- Result (2026-10-16): `findHoldObstructions` in `wallLegality.ts` builds transforms, surfaces and solids once for the group, sharing a core with `findHoldObstruction`; a test checks the two answer the same, hold by hold. A 64-hold move on a 200-hold wall costs 1.57 ms of obstruction work instead of 6.37 ms (median of 40, Node). In the browser the machine was under heavy load (load average 130 to 770), so before and after builds were served side by side and run alternately: in runs where idle stayed near 10 ms, group drag p95 read 25.8 and 25.9 ms before and 12.9 and 17.1 ms after.

### 9. First placement (not ranked)

- Measured with a warm shader cache: 68 ms from click to the next frame, 3 ms of it linking shaders. The cold-cache cost on a first visit was not captured.

## Checked and fine

- React commits during drags: 0 DOM and 6 to 9 R3F commits per second; drags run on refs and springs.
- Finish textures stay pooled: 20 to 22 live textures at 30, 100 and 200 holds.
- Shader programs: 9 at 200 holds.

## Not measured

GLB compression (meshopt or Draco) and decimating 5k-face holds that draw at about 24 px; both would cut download and triangle counts, but no number here backs a gain.
