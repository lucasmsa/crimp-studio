"""How long real climbers take to move a hand or a foot, from the hold labels alone."""
import glob

import numpy as np

from climb import Climb, climber_pixels

FPS = 25
moves = {'h': [], 'f': []}
rest = {'h': [], 'f': []}
overlap = []
for path in glob.glob('data/the-way-up/*/*.mp4'):
    uses = [use for use in Climb(path).uses if use[1].isdigit()]
    holds = Climb(path).holds
    lifts = []
    for limb in ('lh', 'rh', 'lf', 'rf'):
        own = sorted((use for use in uses if use[0] == limb), key=lambda use: use[2])
        for a, b in zip(own, own[1:]):
            gap = (b[2] - a[3]) / FPS
            if a[1] != b[1] and 0 < gap < 4:
                moves[limb[1]].append((gap, np.linalg.norm(holds[int(a[1])] - holds[int(b[1])]) / climber_pixels(holds[int(b[1])][1]) * 170))
                lifts.append((a[3] / FPS, b[2] / FPS))
            rest[limb[1]].append((b[3] - b[2]) / FPS)
    lifts.sort()
    overlap += [next_lift - land for (_, land), (next_lift, _) in zip(lifts, lifts[1:])]
for kind, name in (('h', 'hand'), ('f', 'foot')):
    gap, far = np.array(moves[kind]).T
    print(f'{name}: {len(gap)} moves, off the wall {np.percentile(gap, [10, 25, 50, 75, 90]).round(2)} s, {np.median(far):.0f} cm, correlation with distance {np.corrcoef(gap, far)[0, 1]:.2f}')
overlap = np.array(overlap)
print(f'from one landing to the next lift: {np.percentile(overlap, [10, 25, 50, 75, 90]).round(2)} s, next limb lifts before the last one lands in {np.mean(overlap < 0):.0%}')
