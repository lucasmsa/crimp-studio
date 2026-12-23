"""Real bodies in the wall's own axes, described with the same angles as the figure (packages/route-gen/src/motion/posture.ts)."""
import glob
import os

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
# Rows of the model's 70 keypoints (sam_3d_body/metadata/mhr70.py)
SHOULDERS, ELBOWS, HIPS, KNEES, ANKLES, WRISTS = (5, 6), (7, 8), (9, 10), (11, 12), (13, 14), (62, 41)
FINGERS = ((46, 50, 54), (25, 29, 33))
TOES = ((15, 16), (18, 19))
WAIST_SHARE = .077 / .288


def unit(v):
    return v / np.linalg.norm(v)


# Own side, up, ahead: a usual reach, and the way the joint bends at zero and at a quarter turn (elbowHinge and kneeHinge in config/motion.ts)
ELBOW = ((.3, .6, .75), (1, 0, 0), (0, -1, 0))
KNEE = ((.25, -.8, .55), (0, 0, 1), (1, 0, 0))


def swivel(hinge, reach, bend):
    """The figure's knee or elbow angle: the bend carried back to the usual reach by the shortest turn"""
    usual = unit(np.array(hinge[0], float))
    square = lambda axis, a: unit(a - axis * (a @ axis))
    zero = square(usual, np.array(hinge[1], float))
    quarter = square(usual, square(zero, np.array(hinge[2], float)))
    now = unit(reach)
    flat = square(now, bend)
    back = flat - (now + usual) * (flat @ usual) / (1 + now @ usual)
    return np.arctan2(back @ quarter, back @ zero)


def tips(joints):
    return np.array([joints[list(rows)].mean(0) for rows in FINGERS + TOES])


def camera_tilts(joints, contacts):
    """How far the camera looks up, per frame: hands and feet on holds share the wall's plane. Straightened over the climb, since one frame is noisy."""
    at, tilt = [], []
    for body, contact in zip(joints, contacts):
        on = ~np.isnan(contact[:, 0])
        ends = tips(body)
        rise = ends[:2][on[:2]].mean(0) - ends[2:][on[2:]].mean(0)
        tilt.append(np.arctan2(rise[2], -rise[1]))
        at.append(contact[on, 1].mean())
    slope, start = np.polyfit(at, tilt, 1)
    return start + slope * np.array(at)


def in_wall_axes(body, tilt):
    """x is right, y is up the wall, z is off it, as shares of the climber's size"""
    x, y, z = body[:, 0], -body[:, 1], -body[:, 2]
    y, z = y * np.cos(tilt) - z * np.sin(tilt), y * np.sin(tilt) + z * np.cos(tilt)
    turned = np.stack([x, y, z], 1)
    legs = [np.linalg.norm(turned[HIPS[s]] - turned[KNEES[s]]) + np.linalg.norm(turned[KNEES[s]] - turned[ANKLES[s]]) for s in (0, 1)]
    return turned / (np.mean(legs) / .491)


def describe(p):
    """Every angle and length the solver aims at, for one body"""
    hips, shoulders = p[list(HIPS)], p[list(SHOULDERS)]
    pelvis, neck = hips.mean(0), shoulders.mean(0)
    right, spine = unit(hips[1] - hips[0]), neck - pelvis
    up = unit(spine - right * (spine @ right))
    back = np.cross(right, up)
    lean = np.arctan2(up[2], up[1] / 1)
    # R = Rx(lean) Rz(tilt) Ry(turn), so its second column is Rx(lean) (-sin tilt, cos tilt, 0)
    tilt = np.arcsin(np.clip(-up[0], -1, 1))
    flat = np.array([np.cos(tilt), np.sin(tilt) * np.cos(lean), np.sin(tilt) * np.sin(lean)])
    turn = np.arctan2(-(right @ np.cross(flat, up)), right @ flat)
    side = np.arcsin(np.clip(-(spine @ right) / ((1 - WAIST_SHARE) * np.linalg.norm(spine)), -1, 1))
    line = unit(shoulders[1] - shoulders[0])
    twist = np.arctan2(-(line @ back), line @ right)
    ends = tips(p)
    wall = np.median(ends[:, 2])
    knees, elbows, arms, legs, sideways, thighs = [], [], [], [], [], []
    for s, sign in ((0, -1), (1, 1)):
        leg, upper = p[ANKLES[s]] - hips[s], p[KNEES[s]] - hips[s]
        bend = upper - leg * (upper @ leg) / (leg @ leg)
        legs.append(np.linalg.norm(leg) / .491)
        if np.linalg.norm(bend) > .018:
            own = lambda v: np.array([sign * (v @ right), v @ up, -(v @ back)])
            knees.append(swivel(KNEE, own(leg), own(bend)))
            sideways.append(abs(bend[0]) > abs(bend[2]))
            thighs.append(np.arctan2(abs(upper[0]), abs(upper[2])))
        arm, above = p[WRISTS[s]] - shoulders[s], p[ELBOWS[s]] - shoulders[s]
        arms.append(np.linalg.norm(arm) / (np.linalg.norm(above) + np.linalg.norm(arm - above)))
        out = above - arm * (above @ arm) / (arm @ arm)
        if np.linalg.norm(out) > .018:
            chest_right = unit(line)
            chest_up = unit(spine - chest_right * (spine @ chest_right))
            chest_back = np.cross(chest_right, chest_up)
            own = lambda v: np.array([sign * (v @ chest_right), v @ chest_up, -(v @ chest_back)])
            elbows.append(swivel(ELBOW, own(arm), own(out)))
    return dict(lean=lean, tilt=tilt, turn=turn, side=side, twist=twist, off_wall=pelvis[2] - wall, pelvis=pelvis, neck=neck, ends=ends,
                knees=knees, elbows=elbows, arms=arms, legs=legs, sideways=sideways, thighs=thighs, hip_line=hips[1] - hips[0])


def every_body():
    """(climb, frame's holds in use, body) for each frame read"""
    found = []
    for path in sorted(glob.glob(f'{HERE}/data/bodies/*.npz')):
        data = np.load(path)
        joints, contacts = data['joints'].astype(float), data['contacts']
        for body, contact, tilt in zip(joints, contacts, camera_tilts(joints, contacts)):
            found.append((os.path.basename(path)[:-4], ~np.isnan(contact[:, 0]), describe(in_wall_axes(body, tilt))))
    return found
