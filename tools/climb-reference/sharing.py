"""How often real climbers match hands, share a foothold, cross feet or press on bare wall, just after each landing."""
import collections
import csv
import glob
import re

import numpy as np

from climb import Climb, climber_pixels

CROSSED_CM = 10
AFTER_LANDING = 2  # frames
total, climbs = collections.Counter(), []


def uses_of(path):
    """Each hold use. Some labels have no space ("lh2"), and "w" is the bare wall."""
    with open(path.replace('.mp4', '') + '_holdUsage.csv') as file:
        for row in list(csv.reader(file))[1:]:
            label = row and re.match(r'\s*(lh|rh|lf|rf)\s*(\d+|w)?', row[0].lower())
            if label and row[1].strip() and row[2].strip():
                yield label[1], label[2] or 'w', int(row[1]), int(row[2])


for path in sorted(glob.glob('data/the-way-up/*/*.mp4')):
    holds, uses, n = Climb(path).holds, list(uses_of(path)), collections.Counter()
    for limb, hold, first, _ in uses:
        if limb[1] == 'f':
            n['foot landings'] += 1
            n['on bare wall'] += hold == 'w'
        on = {k: {u[1] for u in uses if u[0] == k and u[2] <= first + AFTER_LANDING <= u[3]} for k in ('lh', 'rh', 'lf', 'rf')}
        if not on['lh'] or not on['rh']:
            continue
        held = {k: on[k] - {'w'} for k in on}
        n['steps'] += 1
        n['hands matched'] += bool(held['lh'] & held['rh'])
        n['feet on one hold'] += bool(held['lf'] & held['rf'])
        n['one foot on nothing'] += (not on['lf']) != (not on['rf'])
        n['both feet on nothing'] += not on['lf'] and not on['rf']
        for key, pair in (('hands crossed', ('lh', 'rh')), ('feet crossed', ('lf', 'rf'))):
            if held[pair[0]] and held[pair[1]]:
                left, right = (holds[int(min(held[k]))] for k in pair)
                n[key] += (left[0] - right[0]) / climber_pixels(max(left[1], right[1])) * 170 > CROSSED_CM
    total += n
    climbs.append(n)

print(f"{len(climbs)} climbs, {total['steps']} landings with both hands on")
for key in ('hands matched', 'feet on one hold', 'one foot on nothing', 'both feet on nothing', 'feet crossed', 'hands crossed'):
    shares = [n[key] / n['steps'] for n in climbs]
    print(f"{key}: {total[key] / total['steps']:.0%}, a climb {min(shares):.0%} to {max(shares):.0%}")
print(f"foot landings on bare wall: {total['on bare wall']} of {total['foot landings']}")
