"""How real climbers hold their knees and hips: python measure.py data/the-way-up/p1/orange.mp4 ..."""
import csv
import sys
from math import atan2, degrees

import cv2
import numpy as np

from pose import L_ANKLE, L_HIP, L_KNEE, R_ANKLE, R_HIP, R_KNEE, background, climber_box, joints, load, read

FRAMES = 70
STRAIGHT_LEG_M = .03


def climbing_frames(path):
    with open(path.replace('.mp4', '_holdUsage.csv')) as file:
        rows = [row for row in list(csv.reader(file))[1:] if row and row[2].strip()]
    return min(int(row[1]) for row in rows), max(int(row[2]) for row in rows)


def measure(predictor, path):
    video = cv2.VideoCapture(path)
    count = int(video.get(cv2.CAP_PROP_FRAME_COUNT))
    empty = background(video, count)
    first, last = climbing_frames(path)
    sideways, thigh, turned, tilted, used = [], [], [], [], 0
    for index in np.linspace(first, min(last, count - 5), FRAMES):
        frame = read(video, index)
        box = climber_box(frame, empty)
        body = joints(predictor, frame, box) if box else None
        if body is None:
            continue
        used += 1
        for hip, knee, ankle in ((L_HIP, L_KNEE, L_ANKLE), (R_HIP, R_KNEE, R_ANKLE)):
            leg, upper = body[ankle] - body[hip], body[knee] - body[hip]
            bend = upper - leg * (upper @ leg) / (leg @ leg)
            if np.linalg.norm(bend) > STRAIGHT_LEG_M:
                sideways.append(abs(bend[0]) > abs(bend[2]))
                thigh.append(degrees(atan2(abs(upper[0]), abs(upper[2]))))
        across = body[R_HIP] - body[L_HIP]
        turned.append(abs(degrees(atan2(across[2], across[0]))))
        tilted.append(abs(degrees(atan2(across[1], across[0]))))
    print(f'{path}: {used} of {FRAMES} frames, knee mostly sideways {np.mean(sideways):.0%}, thigh {np.median(thigh):.0f} deg off straight in, '
          f'hips turned {np.median(turned):.0f} (p90 {np.percentile(turned, 90):.0f}), tilted {np.median(tilted):.0f} (p90 {np.percentile(tilted, 90):.0f})', flush=True)


if __name__ == '__main__':
    predictor = load()
    for path in sys.argv[1:]:
        measure(predictor, path)
