# Climber figure

`build.py` drafts `apps/web/public/models/climber.glb`, the mannequin on the Problems page (ADR-032):

```bash
/Applications/Blender.app/Contents/MacOS/Blender --background --python tools/climber/build.py
```

**Running it again overwrites the file, hand edits included.**

To reshape it, import the GLB in Blender, edit, and export over it as GLB with +Y up. The page
places each part by its name and origin, so:

- Edit the mesh in Edit Mode. Do not rename a part, move its origin, or scale or rotate the object:
  the page ignores object transforms.
- A part's origin is its joint, and the next joint is straight along the part (glTF +Y), at the
  bone lengths in `build.py`. A shape can be fatter or thinner, but should still end there.
- Colours and see-through come from the five materials: `body`, `joint`, `left`, `right`, `rubber`. A part
  that is fully solid shows through the see-through ones.

- Finger bones have the lengths in `packages/route-gen/src/config/grips.ts`. Change both or the tips miss the hold.

To look at it on a wall, run `tools/perf/climb.mjs`, or `tools/climber/sheet.mjs` for a contact sheet at any
angle, with `--climb=close --type=crimp --model=2 --focus=RH --far=0.75 --turn=-40 --tall=0.5` for a hand on one hold model,
and `--focus=RF` for the foot.

## The human climbers

`human.py` drafts a man in a snap fleece and a woman in a hooded shell, who climb on the Problems page beside the mannequin (ADR-033):

```bash
/Applications/Blender.app/Contents/MacOS/Blender --online-mode --background --python tools/climber/human.py
```

It needs the MPFB add-on in Blender, and `--online-mode` or the add-on does not load. The body comes from
MakeHuman, whose core assets are CC0 (https://static.makehumancommunity.org/mpfb/faq/use_in_closed_source.html).
Clothes and hair are made by the script, and `SHAPES` in it holds the build and face of each. The files go to `apps/web/public/models/climbers`.

Compare them at http://localhost:5194/dev/human/index.html with the dev server on port 5194, or draw one with
`tools/climber/sheet.mjs --who=man` or `--who=woman`.
