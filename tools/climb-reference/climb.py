"""One labelled climb of The Way Up: which holds are in use at a frame, and where the climber is."""
import csv
import json

import numpy as np

LIMBS = ('lh', 'rh', 'lf', 'rf')


def climber_pixels(y):
    """How tall a climber standing at this row of the 720 x 1280 image looks: they shrink on the way up. Read off three frames."""
    return 210 + .12 * y


class Climb:
    def __init__(self, path):
        base = path.replace('.mp4', '')
        with open(base + '_routeAnnotation.json') as file:
            boxes = json.load(file)['holds']
        self.holds = np.array([[(b['topLeftCorner'][k] + b['bottomRightCorner'][k]) / 2 for k in 'xy'] for b in boxes])
        with open(base + '_holdUsage.csv') as file:
            rows = [row for row in list(csv.reader(file))[1:] if row and row[1].strip() and row[2].strip()]
        self.uses = [(*(row[0].split() + ['w'])[:2], int(row[1]), int(row[2])) for row in rows]

    def span(self):
        return min(use[2] for use in self.uses), max(use[3] for use in self.uses)

    def contacts(self, frame):
        """The middle of the hold under each limb at a frame, in pixels; NaN for a limb on nothing or on the bare wall"""
        at = np.full((4, 2), np.nan)
        for limb, hold, first, last in self.uses:
            if first <= frame <= last and hold.isdigit():
                at[LIMBS.index(limb)] = self.holds[int(hold)]
        return at

    def box(self, frame):
        """A box that holds the whole climber, from the holds in use; None without a hand and a foot on"""
        at = self.contacts(frame)
        on = ~np.isnan(at[:, 0])
        if not on[:2].any() or not on[2:].any():
            return None
        x, feet = at[on, 0], at[2:][on[2:], 1].max()
        tall = climber_pixels(feet)
        half = max(np.ptp(x) / 2 + .25 * tall, .45 * tall)
        middle = (x.min() + x.max()) / 2
        top = min(at[:2][on[:2], 1].min(), feet - .95 * tall) - .12 * tall
        return [float(v) for v in (max(0, middle - half), max(0, top), middle + half, feet + .15 * tall)]
