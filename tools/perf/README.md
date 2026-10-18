# Performance harness

Measures the production build the way `docs/features/performance-audit.md` did, so a fix
is compared against the same numbers. `baseline.json` is the record each change is
checked against (ADR-016 budgets Rive against it too).

## Run

```sh
pnpm --filter @crimp-studio/web build
cd apps/web && pnpm exec vite preview --port 4400 --strictPort   # leave running

node tools/perf/bench.mjs --port=4400 --holds=200 --label=mine   # one wall size
node tools/perf/load.mjs --port=4400                             # first paint and bytes per route
node tools/perf/baseline.mjs --port=4400 --label=main            # all of it, written to baseline.json
```

Every script takes `--port`; `bench.mjs` also takes `--holds`, `--dpr` (default 2) and
`--label`; `--out` sets where results and screenshots go (default `tools/perf/out/`,
ignored by git).

## What it measures

- Browser: headless Chrome (`channel: 'chrome'`) with `--use-angle=metal` and the frame-rate
  limit off. The bundled Playwright Chromium falls back to SwiftShader, which runs the editor
  at about 2fps, and a capped browser reports every frame as 16.7ms.
- Walls: `seed.mjs` writes a saved-wall document into `crimp.wall.current` before the app
  loads: 4% volumes across Ply, Fibre and Macro, the rest a grid of the five small types
  cycling models and finishes, every fourth hold chalked.
- `bench.mjs`: frame time p50/p95/p99 (rAF interval), draw calls and triangles per frame,
  React commits per second, long tasks, textures and buffers, for idle, a hover with Place
  Holds armed (`hoverPlace`, the placement glow's per-move work), a single-hold drag,
  a growing box select, a group drag and an orbit. Pointer positions assume a 1440x900
  viewport and the editor's default framing.
- Since the editor draws on demand (performance audit 5), a rAF interval no longer measures
  work: a tick with nothing to draw costs nothing and comes back fast or at vsync. Each
  sample also reports `drawnFrames`, `workP50`/`workP95` (main-thread time inside rAF
  callbacks in frames that drew), `drawsPerDrawnFrame`, and `busyMsPerSec` (Chrome's
  TaskDuration per second of sample, which counts pointer handlers as well as frames).
  These read the same under both frame loops, so they are the ones to compare across it.
- `load.mjs`: first contentful paint, GLBs and JS fetched, and the time until the editor's
  loading overlay leaves, as medians of three loads per route.

## Reading the numbers

Absolute frame times moved by up to 1.5x between batches on the same machine, so compare a
change against a baseline taken in the same session rather than against an old file.
Within a batch, two baseline runs differed by about 1ms.
