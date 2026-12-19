"""
How well a classifier tells generated problems from real MoonBoard ones (ADR-030).
AUC 0.5 means it cannot. Needs numpy and scikit-learn.
Run: PER_GRADE=60 tools/calibrate/run.sh generatedVsReal
     python3 tools/calibrate/classify.py tools/calibrate/data/generatedVsReal.json
"""
import collections
import json
import math
import sys

import numpy as np
from sklearn.ensemble import GradientBoostingClassifier
from sklearn.inspection import permutation_importance
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import StratifiedKFold, cross_val_predict

NAMES = ['hands', 'starts', 'height_span', 'start_row', 'end_row', 'mean_row', 'column_spread', 'column_mean',
         'left_share', 'move_mean_cm', 'move_max_cm', 'move_min_cm', 'nearest_mean_cm', 'direction_changes', 'path_per_height']
BOARD_CONVENTION = {'hands', 'starts', 'height_span', 'start_row', 'end_row', 'mean_row'}
CELL_CM = 20


def distance(a, b):
    return CELL_CM * math.hypot(a[0] - b[0], a[1] - b[1])


def hand_count(problem):
    return len(problem['start']) + len(problem['mid']) + len(problem['end'])


def features(problem):
    cells = sorted(problem['start'] + problem['mid'] + problem['end'], key=lambda c: (c[1], c[0]))
    cols = [c[0] for c in cells]
    rows = [c[1] for c in cells]
    moves = [distance(a, b) for a, b in zip(cells, cells[1:])] or [0]
    nearest = [min(distance(a, b) for j, b in enumerate(cells) if j != i) for i, a in enumerate(cells)] if len(cells) > 1 else [0]
    steps = [b - a for a, b in zip(cols, cols[1:])]
    span = max(rows) - min(rows)
    return [len(cells), len(problem['start']), span, np.mean([c[1] for c in problem['start']]),
            np.mean([c[1] for c in problem['end']]) if problem['end'] else 0, np.mean(rows), np.std(cols), np.mean(cols),
            np.mean([c < 5 for c in cols]), np.mean(moves), max(moves), min(moves), np.mean(nearest),
            sum(a * b < 0 for a, b in zip(steps, steps[1:])), sum(moves) / max(1, span * CELL_CM)]


data = json.load(open(sys.argv[1]))
data['real'] = [p for p in data['real'] if p['heldOut']]  # the judge never sees training problems (ADR-031)
real_grades = {p['grade'] for p in data['real']}
generated = [p for p in data['gen'] if p['grade'] in real_grades]
# Real problems are weighted to the generated mix of hand counts, or fewer hands reads as longer moves
wanted = collections.Counter(hand_count(p) for p in generated)
real = [p for p in data['real'] if p['grade'] in {p['grade'] for p in generated} and hand_count(p) in wanted]
have = collections.Counter(hand_count(p) for p in real)
assert set(wanted) == set(have), 'no real problem with %s hands' % sorted(set(wanted) - set(have))

X = np.array([features(p) for p in real + generated])
y = np.array([0] * len(real) + [1] * len(generated))
w = np.array([wanted[hand_count(p)] / have[hand_count(p)] for p in real] + [1] * len(generated))
scores = collections.defaultdict(list)
for seed in range(5):
    folds = StratifiedKFold(5, shuffle=True, random_state=seed)
    for label, dropped in [('all', set()), ('shape', BOARD_CONVENTION)]:
        keep = [i for i, name in enumerate(NAMES) if name not in dropped]
        predicted = cross_val_predict(GradientBoostingClassifier(random_state=0), X[:, keep], y, cv=folds,
                                      method='predict_proba', params={'sample_weight': w})[:, 1]
        scores[label].append(roc_auc_score(y, predicted, sample_weight=w))

print('AUC all %.3f, shape %.3f' % (np.mean(scores['all']), np.mean(scores['shape'])))
model = GradientBoostingClassifier(random_state=0).fit(X, y, sample_weight=w)
importance = permutation_importance(model, X, y, n_repeats=10, random_state=0, scoring='roc_auc', sample_weight=w).importances_mean
for i in np.argsort(-importance)[:6]:
    means = [np.average(X[y == side, i], weights=w[y == side]) for side in (0, 1)]
    print('  %-18s real %.2f  generated %.2f' % (NAMES[i], *means))
