"""Fits the shape a climber takes to where their hands and feet are, for packages/route-gen/src/config/shape.ts: python fit_shape.py"""
import numpy as np

from bodies import every_body

frames = every_body()


def features(ends):
    lh, rh, lf, rf = ends
    hands, feet = (lh + rh) / 2, (lf + rf) / 2
    odd = [rh[1] - lh[1], rf[1] - lf[1], hands[0] - feet[0]]
    even = [1, hands[1] - feet[1], rh[0] - lh[0], rf[0] - lf[0], abs(odd[1])]
    return odd, even


def fit(rows, targets):
    """Ridge regression, with the share of the spread it explains on climbs it has not seen"""
    rows, targets = np.array(rows), np.array(targets)
    solve = lambda pick: np.linalg.solve(rows[pick].T @ rows[pick] + .05 * np.eye(rows.shape[1]), rows[pick].T @ targets[pick])
    names = np.array([climb.split('-')[0] for climb, _, _ in frames])
    missed = np.concatenate([targets[names == name] - rows[names == name] @ solve(names != name) for name in set(names)])
    return solve(slice(None)), 1 - missed.var() / targets.var() if targets.var() else 0


odd, even = zip(*(features(body['ends']) for _, _, body in frames))
foot = [(body['ends'][2] + body['ends'][3]) / 2 for _, _, body in frames]
aims = {
    'turn': (odd, [b['turn'] for *_, b in frames]), 'tilt': (odd, [b['tilt'] for *_, b in frames]),
    'side': (odd, [b['side'] for *_, b in frames]), 'twist': (odd, [b['twist'] for *_, b in frames]),
    'over': (odd, [b['pelvis'][0] + .35 * (b['neck'][0] - b['pelvis'][0]) - f[0] for (*_, b), f in zip(frames, foot)]),
    'lean': (even, [b['lean'] for *_, b in frames]), 'offWall': (even, [b['off_wall'] for *_, b in frames]),
    'hipHeight': (even, [b['pelvis'][1] - f[1] for (*_, b), f in zip(frames, foot)]),
}
for name, (rows, targets) in aims.items():
    weights, explained = fit(rows, targets)
    left = np.std(np.array(targets) - np.array(rows) @ weights)
    print(f'  {name}: [{", ".join(f"{w:.3f}" for w in weights)}],  // explains {explained:.0%}, misses by {left if name in ("over", "offWall", "hipHeight") else np.degrees(left):.2f}')
