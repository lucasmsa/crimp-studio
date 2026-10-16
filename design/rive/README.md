# Rive moments

The source for every Rive file the app plays (ADR-016). `gen_moments.py` writes
one RML project per candidate into `candidates/`, the `rive` CLI compiles each to
a `.riv`, and `build.sh` copies the results out. Nothing here is hand-edited: change
the generator and rebuild. A compiled `.riv` can still be opened and retouched in
the Rive editor; if one is, the retouched file becomes the source for that moment.

## Build

Needs the `rive` CLI (1.2.0) on the path and fonttools (`pyftsubset`) for the stamp
font.

```bash
cd design/rive
python3 gen_moments.py          # writes candidates/<project>/<project>.rml (+ Anton.ttf where text appears)
./build.sh out                   # rive --verify then rive --once per project, .riv files in out/<moment>/
./build.sh out --verify-only     # the check alone
```

Builds are unsigned (`--once`). That is fine for the web runtime because no
project carries Luau scripts; a scripted file would need `--publish`.

`rml.py` holds the building blocks (shapes, keyframes, view models, state machine
layers) and the palette: ink `#183F57` on cream plates, so every moment carries its
own ground and reads on both the light and the dark page. In RML, children listed
first draw on top.

## Runtime contract

Every artboard binds a view model with a `reduceMotion` boolean. The app sets it
from `usePrefersReducedMotion` (ADR-017) through `useRiveMoment`; under it a
moment drops travel and shows its final pose. `useRivePlayback` pauses every
canvas while the tab is hidden, the canvas is off screen, or a hold, seam or
shape is being dragged.

Durations come from the motion tokens (`lib/motion.ts`) at 60 fps: fast 150ms is 9
frames, base 200ms 12, emphasis 350ms 21, exit 700ms 42. Easings are
`ease.standard` and `ease.exit`.

## Candidates

Three directions per moment, none wired into a screen yet. Sizes are the compiled
files.

| Moment | Project | Artboard | State machine | Inputs | Behaviour | Size |
|---|---|---|---|---|---|---|
| Loading | loading-bolt-on | LoadingBoltOn | Loading | progress (0-100), reduceMotion | Five holds bolt onto a wall strip, one per fifth of the progress | 4.3 KB |
| Loading | loading-rope | LoadingRope | Loading | progress, reduceMotion | A carabiner clips along a rope drawn in ink behind it; the rope sways while waiting | 1.3 KB |
| Loading | loading-poster-bar | LoadingPosterBar | Loading | progress, reduceMotion | A skewed poster bar fills; a chalk cap pulses at its leading edge | 1.2 KB |
| Empty wall | empty-wall-ghost | EmptyWallGhost | Empty | reduceMotion | A ghost hold over a bolt with a tap ring rippling from it | 2.7 KB |
| Empty wall | empty-wall-drop-in | EmptyWallDropIn | Empty | reduceMotion | A jug drops onto a bolt, settles, fades, repeats | 2.8 KB |
| Empty wall | empty-wall-bolt-wave | EmptyWallBoltWave | Empty | reduceMotion | The T-nuts light up in a diagonal wave | 14.6 KB |
| Empty library | empty-library-frame | EmptyLibraryFrame | Empty | reduceMotion | A wall profile draws itself on a blank card, waits, clears | 0.8 KB |
| Empty library | empty-library-cards | EmptyLibraryCards | Empty | reduceMotion | Three blank cards fanned; the top one lifts and settles | 1.2 KB |
| Empty library | empty-library-peg | EmptyLibraryPeg | Empty | reduceMotion | An empty name tag sways on a peg | 1.0 KB |
| Saved | stamp-saved-rubber | StampSavedRubber | Stamp | stamp (trigger), reduceMotion; text run `Word` | Rubber stamp thumps down from 1.6x, settles tilted, holds, fades | 10.2 KB |
| Saved | stamp-saved-slab | StampSavedSlab | Stamp | stamp, reduceMotion; `Word` | Skewed poster slab slides in, holds, slides off | 9.9 KB |
| Saved | stamp-saved-tape | StampSavedTape | Stamp | stamp, reduceMotion; `Word` | Gym tape unrolls with the word, then lifts away | 10.1 KB |
| Cut | stamp-cut-rubber | StampCutRubber | Stamp | stamp, reduceMotion | The rubber stamp around a seam pictogram: the seam draws, the far piece hinges open | 1.8 KB |
| Cut | stamp-cut-slab | StampCutSlab | Stamp | stamp, reduceMotion | The slab with the seam pictogram | 1.6 KB |
| Cut | stamp-cut-tape | StampCutTape | Stamp | stamp, reduceMotion | The tape with the seam pictogram | 1.7 KB |
| Hero option | hero-route | HeroRoute | Hero | enter (trigger), hover, reduceMotion | Holds bolt on in turn, then the route line draws through them | 10.5 KB |
| Hero option | hero-stickers | HeroStickers | Hero | enter, hover, reduceMotion | Hold stickers slap onto a poster sheet with a tilt each | 5.2 KB |
| Hero option | hero-profile | HeroProfile | Hero | enter, hover, reduceMotion | The wall seen from the side bends from flat into slab, vertical and overhang | 2.6 KB |

Stamps without a trigger rest transparent. Under `reduceMotion` a stamp fades in
at its final pose, holds and fades out, with no scale, slide or unroll. The hero
options rest on the finished picture, so a page is complete before `enter` plays.

The saved stamp's word comes from `editor.saveState.saved` and is set at runtime
with `setText('Word', ...)`. Its font is Anton (SIL OFL, `fonts/OFL.txt`) subset
to the letters of SAVED, SALVA and GUARDADO; adding a locale means adding its
word to `SAVED_WORDS` and regenerating.

## The hand-drawn hero

The landing hero is drawn by hand to the contract in `hero-contract.md`. The three
hero options above exist to compare against it, not to ship.
