"""How long real climbers' arms are and how far apart their shoulder joints sit, against the solver's skeleton (config/skeleton.ts)."""
import glob

import numpy as np

from bodies import ANKLES, ELBOWS, HERE, HIPS, KNEES, SHOULDERS, WRISTS

LEG = .245 + .246  # thigh and shank of the skeleton, which set the scale
SKELETON = {'upper arm': .186, 'forearm': .146, 'between shoulder joints': .259, 'between hip joints': .191}


def lengths(body):
    apart = lambda a, b: np.linalg.norm(body[a] - body[b])
    both = lambda upper, lower: np.mean([apart(upper[s], lower[s]) for s in (0, 1)])
    scale = LEG / (both(HIPS, KNEES) + both(KNEES, ANKLES))
    return np.array([both(SHOULDERS, ELBOWS), both(ELBOWS, WRISTS), apart(*SHOULDERS), apart(*HIPS)]) * scale


climbs = np.array([np.median([lengths(body) for body in np.load(path)['joints'].astype(float)], 0) for path in sorted(glob.glob(f'{HERE}/data/bodies/*.npz'))])
print(f'{len(climbs)} climbs, shares of height')
for (name, ours), real in zip(SKELETON.items(), climbs.T):
    print(f'{name:<26} skeleton {ours:.3f}, climbers {np.median(real):.3f} ({real.min():.3f} to {real.max():.3f})')
