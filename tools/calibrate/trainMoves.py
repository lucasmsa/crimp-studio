"""
Trains the move scorer of ADR-031 on data/moves.json and writes data/moveModel.json.
Each real next hold is a positive; other cells from anywhere on the board are the negatives,
so no kind of move is only ever seen among the real ones. Needs numpy.
Run: tools/calibrate/run.sh exportMoves && python3 tools/calibrate/trainMoves.py
"""
import json
import math
import sys
from pathlib import Path

import numpy as np

DATA = Path(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).parent / 'data')
NEGATIVES, HIDDEN, EPOCHS, BATCH, RATE = 8, 16, 20, 512, 0.01
KICKBOARD_CM, COS_ANGLE = 37, math.cos(math.radians(40))


def features(history, to, grade):
    """Must match moveFeatures in packages/route-gen/src/moveScore.ts"""
    here = history[-1]
    row = []
    for back in (1, 2):
        if len(history) > back:
            a, b = history[-back], history[-back - 1]
            row += [1, (b[0] - a[0]) / 100, (b[1] - a[1]) / 100]
        else:
            row += [0, 0, 0]
    dx, dy = to[0] - here[0], to[1] - here[1]
    height = KICKBOARD_CM + here[1] * COS_ANGLE
    return row + [dx / 100, dy / 100, math.hypot(dx, dy) / 100, height / 300, (min(8, max(4, grade)) - 6) / 2]


MIRROR = np.array([1, -1, 1, 1, -1, 1, -1, 1, 1, 1, 1], dtype=np.float32)


def rows(problems, board, rng):
    X, y = [], []
    for problem in problems:
        hands = problem['hands']
        taken = {tuple(h) for h in hands}
        for i in range(1, len(hands)):
            history = hands[:i]
            others = [c for c in board if tuple(c) not in taken]
            picks = rng.choice(len(others), NEGATIVES, replace=False)
            for to, label in [(hands[i], 1)] + [(others[p], 0) for p in picks]:
                X.append(features(history, to, problem['grade']))
                y.append(label)
    return np.array(X, dtype=np.float32), np.array(y, dtype=np.float32)


def forward(params, X):
    activations = [X]
    for W, b in params[:-1]:
        activations.append(np.maximum(0, activations[-1] @ W + b))
    W, b = params[-1]
    return activations, (activations[-1] @ W + b)[:, 0]


def loss_of(params, X, y):
    logit = forward(params, X)[1]
    return float(np.mean(np.logaddexp(0, logit) - y * logit))


def main():
    rng = np.random.default_rng(1)
    data = json.load(open(DATA / 'moves.json'))
    order = rng.permutation(len(data['train']))
    cut = len(order) // 20
    valid = rows([data['train'][i] for i in order[:cut]], data['board'], rng)
    X, y = rows([data['train'][i] for i in order[cut:]], data['board'], rng)
    sizes = [X.shape[1], HIDDEN, HIDDEN, 1]
    params = [[(rng.standard_normal((i, o)) * math.sqrt(2 / i)).astype(np.float32), np.zeros(o, np.float32)] for i, o in zip(sizes, sizes[1:])]
    flat = [p for layer in params for p in layer]
    m, v, step = [np.zeros_like(p) for p in flat], [np.zeros_like(p) for p in flat], 0
    for epoch in range(EPOCHS):
        shuffled = rng.permutation(len(X))
        for start in range(0, len(X), BATCH):
            at = shuffled[start:start + BATCH]
            flips = np.where(rng.random((len(at), 1)) < 0.5, MIRROR, 1).astype(np.float32)
            activations, logit = forward(params, X[at] * flips)
            delta = ((1 / (1 + np.exp(-logit)) - y[at]) / len(at))[:, None]
            grads = []
            for (W, _), a in zip(reversed(params), reversed(activations)):
                grads = [a.T @ delta, delta.sum(0)] + grads
                delta = (delta @ W.T) * (a > 0)
            step += 1
            for p, g, mi, vi in zip(flat, grads, m, v):
                mi[:] = 0.9 * mi + 0.1 * g
                vi[:] = 0.999 * vi + 0.001 * g * g
                p -= RATE * (0.3 if epoch > EPOCHS * 0.7 else 1) * (mi / (1 - 0.9 ** step)) / (np.sqrt(vi / (1 - 0.999 ** step)) + 1e-8)
        if epoch % 5 == 4:
            print('epoch %d train %.3f valid %.3f' % (epoch + 1, loss_of(params, X, y), loss_of(params, *valid)))

    layers = [{'weights': [[round(float(x), 4) for x in row] for row in W], 'bias': [round(float(x), 4) for x in b]} for W, b in params]
    rounded = [[np.array(l['weights']), np.array(l['bias'])] for l in layers]
    checks = []
    for problem in data['train'][:5]:
        history, to = problem['hands'][:3], problem['hands'][3 % len(problem['hands'])]
        logit = forward(rounded, np.array([features(history, to, problem['grade'])]))[1][0]
        checks.append({'history': history, 'to': to, 'grade': problem['grade'], 'logit': float(logit)})
    # A move longer than people set must not score like one they do
    start = [[100, 80]]
    near, far = (forward(rounded, np.array([features(start, to, 6)], dtype=np.float32))[1][0] for to in ([100, 160], [100, 280]))
    assert far < near, 'a 200 cm move scores %.2f, an 80 cm one %.2f' % (far, near)

    out = DATA / 'moveModel.json'
    out.write_text(json.dumps({'layers': layers, 'checks': checks}, separators=(',', ':')))
    print('rows', len(X), 'bytes', out.stat().st_size)


main()
