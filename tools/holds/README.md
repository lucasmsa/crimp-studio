# Holds pipeline

Fetches climbing hold meshes from Jérémy LAFAYE's Printables packs (generated with
[BHToolset](https://github.com/JeremSparte/BHToolset)) and converts them into
web-ready GLBs for the editor.

All packs are licensed Creative Commons Attribution Share-Alike. Converted GLBs keep
that license; attribution ships in `apps/web/public/models/holds/holds-manifest.json`.
The BHToolset itself is MIT and is not vendored here.

## Usage

```bash
cd tools/holds
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt

python3 download.py          # ~390 MB of STLs into raw/ (gitignored), idempotent
.venv/bin/python convert.py  # GLBs into apps/web/public/models/holds/
```

## What convert.py does per mesh

1. Decimate to ~5000 faces (raw print STLs are 100k+ faces).
2. Fix face winding (`trimesh.repair.fix_normals`); without it front faces get culled
   and holds render see-through.
3. Scale mm to m (print STLs are mm; the scene uses meters).
4. Center in XY, translate min Z to 0 so the wall-mount face sits flush and the hold
   protrudes toward +Z. Same convention as `flushBackFace` in `holdGeometry.ts`.
5. Export GLB with vertex normals (`include_normals=True`); without them
   normal-dependent lights (hemisphere) render the mesh black and shading looks flat.
6. Record real-world dimensions in `holds-manifest.json`.

GLBs are uncompressed (~100-200 KB each, lazy-loaded per variant). If total weight
becomes a problem, add a draco pass and configure the decoder path in `useGLTF`.

## Volumes

Volume GLBs are original assets generated parametrically in Blender (no external
license). Six shapes (tall, squat and ridge tetras, rail, ramp, box) in three
families (ADR-015), each shape fitted to the same bounding box in every family:

- Plywood (`vol_*`): faceted, 15mm bevels, countersunk bolts, T-nut grid.
- Fibreglass (`vol_glass_*`): skewed facets, 35mm rounded edges, light noise.
- Macro (`vol_macro_*`): remeshed, lobed and eroded.

Regenerate with:

```bash
/Applications/Blender.app/Contents/MacOS/Blender --background --python volume_styles/gen.py
.venv/bin/python convert.py --codegen-only   # merges volumes.json into manifest + TS
```

`gen.py -- <A|B|C> <outdir>` writes one family elsewhere for a look check, and
`volume_styles/check.py -- <dir>` prints face counts, non-manifold edges and sizes.
Fibreglass and Macro carry some non-manifold edges where the bolt booleans meet the
displaced surface.

## Changing the selection

`manifest.json` lists which files to pull per hold type. File ids come from the
Printables GraphQL API (`https://api.printables.com/graphql/`, anonymous access):
query `userModels(userId: "2080610")`, then `print(id:) { stls { id name fileSize } }`,
then mutation `getDownloadLink(id, printId, fileType: stl, source: model_detail)`.
