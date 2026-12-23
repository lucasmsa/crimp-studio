# Climb reference

Real climbers, measured, so the figure on the Problems page has numbers to match (ADR-033).

```
cd tools/climb-reference
uv venv -p 3.12 .venv && uv pip install -p .venv/bin/python remotezip mlx-vlm opencv-python-headless
.venv/bin/python fetch.py
.venv/bin/python measure.py data/the-way-up/p1/orange.mp4
```

- **Climbs:** The Way Up by Maschek and Schedl, CC BY 4.0, https://doi.org/10.5281/zenodo.15196867.
  22 videos of a vertical 8.5 m wall, with each hold used, by which limb and when. `fetch.py` skips the
  large videos and resumes where it stopped; Zenodo served about 10 MB a minute on 2026-12-23.
- **Body:** SAM 3D Body (SAM License) through `mlx-vlm`, 2.8 GB, about 3 s a frame on an M4 Pro.
- `climber_box` finds the climber by comparing with the empty wall, and loses them in 40 to 75% of
  frames. Boxing the climber from the labelled holds would fix that.
