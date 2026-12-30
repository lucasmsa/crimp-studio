# Climb reference

Real climbers, measured, so the figure on the Problems page has numbers to match (ADR-033).

```
cd tools/climb-reference
uv venv -p 3.12 .venv && uv pip install -p .venv/bin/python remotezip mlx-vlm opencv-python-headless
.venv/bin/python fetch.py         # the climbs
.venv/bin/python read_bodies.py   # 40 bodies a climb, about 20 minutes in all
.venv/bin/python measure.py       # the ranges in likeAPerson.test.ts
.venv/bin/python fit_shape.py     # the weights in config/shape.ts
.venv/bin/python timing.py        # how long hands and feet are off the wall
.venv/bin/python sharing.py       # how often they match, share a foothold, cross feet or use bare wall
.venv/bin/python proportions.py   # their arm lengths and shoulder width against the skeleton
```

- **Climbs:** The Way Up by Maschek and Schedl, CC BY 4.0, https://doi.org/10.5281/zenodo.15196867.
  22 videos of a vertical 8.5 m wall, with each hold used, by which limb and when. `fetch.py` skips the
  large videos and resumes where it stopped; Zenodo served about 10 MB a minute on 2026-12-23.
- **Body:** SAM 3D Body (SAM License) through `mlx-vlm`, 2.8 GB.
- **Finding the climber:** a box round the holds in use, from the labels. The dataset's own wall coordinates
  do not match its images, so sizes come from the pixels.
- **The camera looks up**, so each body is turned back until its hands and feet share the wall's plane.
