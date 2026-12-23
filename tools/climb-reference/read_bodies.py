"""Reads the climber's body from every climb into data/bodies/*.npz. Run again to resume. About 3 s a frame, 45 minutes in all."""
import glob
import os

import cv2
import numpy as np

from climb import Climb
from pose import joints, load, read

FRAMES = 40
HERE = os.path.dirname(os.path.abspath(__file__))

predictor = load()
os.makedirs(f'{HERE}/data/bodies', exist_ok=True)
for path in sorted(glob.glob(f'{HERE}/data/the-way-up/*/*.mp4')):
    out = f'{HERE}/data/bodies/{path.split(os.sep)[-2]}-{os.path.basename(path)[:-4]}.npz'
    if os.path.exists(out):
        continue
    video, climb = cv2.VideoCapture(path), Climb(path)
    first, last = climb.span()
    frames = [i for i in range(first, last) if climb.box(i)]
    kept = [frames[int(k)] for k in np.linspace(0, len(frames) - 1, FRAMES)]
    bodies, used, contacts = [], [], []
    for index in kept:
        frame = read(video, index)
        if frame is None:
            continue
        bodies.append(np.array(joints(predictor, frame, climb.box(index))))
        used.append(index)
        contacts.append(climb.contacts(index))
    np.savez(out, frame=used, joints=bodies, contacts=contacts)
    print(out, len(used), flush=True)
