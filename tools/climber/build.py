"""Drafts the climber figure as one GLB, one object per body part (ADR-032, ADR-033).

/Applications/Blender.app/Contents/MacOS/Blender --background --python tools/climber/build.py

Sizes are cm for a 175 cm climber. Each part is built around its own joint, in the
file's axes: +Y runs from the joint to the next one, +Z is the side the elbow or knee
bends to (the back, for the trunk and head), +X is the climber's right.
"""
import math
import os

import bpy

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../apps/web/public/models/climber.glb")
CM = 0.01
AROUND, RINGS = 28, 26

UPPER_ARM, FOREARM = 32.55, 25.55
THIGH, SHANK, TRUNK = 42.9, 43.05, 50.4
SHOULDER_X, HIP_X = 22.65, 16.7
ANKLE_UP, ANKLE_OUT = 6.8, 14.0
TOE = math.hypot(ANKLE_UP, ANKLE_OUT)
# Finger bones, index first, then the thumb's: HAND in packages/route-gen/src/config/grips.ts, times 175
FINGERS = [(4.29, 2.54, 2.19), (4.64, 2.89, 2.28), (4.29, 2.71, 2.28), (3.33, 2.01, 2.01)]
FINGER_WIDTH = (0.88, 0.92, 0.88, 0.78)
THUMB = (3.94, 3.15)

COLOURS = {
    "body": ("#A9CFE2", 0.68),
    "joint": ("#214F6B", 0.85),
    "left": ("#2F9BE0", 1.0),
    "right": ("#F0708E", 1.0),
    "rubber": ("#1B2A38", 1.0),
}


def material(name):
    hex_colour, alpha = COLOURS[name]
    channels = [int(hex_colour[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    linear = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in channels]
    made = bpy.data.materials.new(name)
    made.use_nodes = True
    shader = made.node_tree.nodes["Principled BSDF"]
    shader.inputs["Base Color"].default_value = (*linear, 1)
    shader.inputs["Alpha"].default_value = alpha
    made.surface_render_method = "BLENDED" if alpha < 1 else "DITHERED"
    return made


def smooth(stations, t):
    """A Catmull-Rom curve through the stations, each (y, half width, half depth, z)"""
    at = t * (len(stations) - 1)
    i = min(int(at), len(stations) - 2)
    f = at - i
    a, b, c, d = (stations[min(max(k, 0), len(stations) - 1)] for k in (i - 1, i, i + 1, i + 2))
    return [0.5 * (2 * q + (r - p) * f + (2 * p - 5 * q + 4 * r - s) * f * f + (3 * q - p - 3 * r + s) * f ** 3)
            for p, q, r, s in zip(a, b, c, d)]


def loft(stations, turn=0.0, origin=(0.0, 0.0)):
    """Ellipses along +Y closed to a point at both ends; turn tilts it about X, then origin moves it in (y, z)"""
    rings = [smooth(stations, k / RINGS) for k in range(RINGS + 1)]
    vertices, faces = [], []
    cos, sin = math.cos(turn), math.sin(turn)

    def put(x, y, z):
        y, z = y * cos - z * sin + origin[0], y * sin + z * cos + origin[1]
        vertices.append((x * CM, -z * CM, y * CM))

    first, last = rings[0], rings[-1]
    put(0, first[0], first[3])
    for y, rx, rz, z in rings[1:-1]:
        for k in range(AROUND):
            angle = 2 * math.pi * k / AROUND
            put(max(rx, 0.05) * math.cos(angle), y, z + max(rz, 0.05) * math.sin(angle))
    put(0, last[0], last[3])
    end, rows = len(vertices) - 1, RINGS - 1
    for k in range(AROUND):
        n = (k + 1) % AROUND
        faces.append((0, 1 + k, 1 + n))
        faces.append((end, end - AROUND + n, end - AROUND + k))
        for row in range(rows - 1):
            low, high = 1 + row * AROUND, 1 + (row + 1) * AROUND
            faces.append((low + k, high + k, high + n, low + n))
    return vertices, faces


def ball(rx, ry=None, rz=None):
    ry, rz = ry or rx, rz or rx
    turns = [math.pi * k / 10 for k in range(11)]
    return loft([(-ry * math.cos(a), rx * math.sin(a), rz * math.sin(a), 0) for a in turns])


def bone(length, start, end, belly=0.0, belly_at=0.35, back=0.0):
    """A limb with round ends, thickest at the belly"""
    stations = [(-start, 0, 0, 0), (-start * 0.75, start * 0.66, start * 0.66, 0), (0, start, start, 0)]
    for t in (0.15, 0.3, 0.45, 0.6, 0.75, 0.9):
        swell = belly * math.exp(-((t - belly_at) / 0.25) ** 2)
        r = start + (end - start) * t + swell
        stations.append((length * t, r, r, back * swell))
    return loft(stations + [(length, end, end, 0), (length + end * 0.75, end * 0.66, end * 0.66, 0), (length + end, 0, 0, 0)])


def laid_flat(stations):
    """Along the sole, heel to toe, then tilted so +Y runs from the ankle to the toes"""
    return loft(stations, turn=math.atan2(ANKLE_UP, ANKLE_OUT))


def shoe():
    """A climbing shoe: snug heel, high arch, and a toe box that turns down to a point"""
    return laid_flat([(-6.4, 0, 0, -2.6), (-6.0, 2.2, 2.6, -2.6), (-4.2, 3.3, 4.3, -1.9), (-0.5, 3.5, 4.9, -0.9), (3.5, 3.6, 3.7, -1.9),
                      (7.5, 4.2, 2.8, -3.1), (11, 4.3, 2.3, -4.2), (14, 3.4, 1.8, -5.3), (16.2, 1.9, 1.3, -6.1), (17, 0, 0, -6.4)])


def sole():
    """The rubber: a thin band under the shoe that wraps the heel and the toe"""
    return laid_flat([(-7.0, 0, 0, -3.3), (-6.6, 2.0, 1.6, -3.3), (-4.4, 3.2, 1.6, -4.6), (-0.5, 3.1, 1.3, -4.6), (3.5, 3.3, 1.1, -4.7),
                      (7.5, 4.3, 1.1, -5.2), (11, 4.5, 1.1, -5.9), (14, 3.7, 1.2, -6.5), (16.6, 2.2, 1.3, -6.9), (17.8, 0, 0, -7.0)])


def palm():
    """From the wrist to the knuckles, thickest at the heel of the hand; +Z is its back"""
    return loft([(-1.4, 0, 0, 0), (-0.9, 1.7, 1.3, 0), (0.6, 2.7, 1.7, -0.1), (3, 3.7, 1.8, -0.3), (6, 4.2, 1.6, -0.1), (8.6, 4.1, 1.25, 0.1), (9.9, 3.2, 0.9, 0.1), (10.4, 0, 0, 0.1)])


def direction(x, y, z):
    """Rotation, in Blender's axes, that points a part's +Y along (x, y, z) of the file's axes"""
    from mathutils import Vector
    return Vector((0, 0, 1)).rotation_difference(Vector((x, -z, y)).normalized())


def add(name, shape, colour, at, rotation=None):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(shape[0], [], shape[1])
    mesh.materials.append(colour)
    mesh.shade_smooth()
    mesh.update()
    part = bpy.data.objects.new(name, mesh)
    part.location = (at[0] * CM, -at[2] * CM, at[1] * CM)
    if rotation:
        part.rotation_mode = "QUATERNION"
        part.rotation_quaternion = rotation
    bpy.context.collection.objects.link(part)


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    body, joint, left, right, rubber = (material(name) for name in COLOURS)
    hips = ANKLE_UP + SHANK + THIGH
    neck = hips + TRUNK

    add("pelvis", loft([(-9, 0, 0, 0), (-8.2, 6, 5, 0), (-4, 11.5, 8.4, 0.6), (2, 13.6, 9.2, 0.8), (7, 12.6, 8.4, 0.4), (11, 9.5, 6.8, 0), (13, 0, 0, 0)]), body, (0, hips, 0))
    add("waist", ball(9.2, 6.6, 6.8), joint, (0, hips + 13.5, 0))
    add("trunk", loft([(15.5, 0, 0, 0), (17, 8.6, 6.4, 0), (22, 11.6, 8, 0), (31, 15.2, 9.8, 0.4), (40, 18.2, 10.4, 0.8), (46, 17.6, 9.0, 0.6), (51, 11, 6.4, 0.2), (54, 5, 4.4, 0), (55, 0, 0, 0)]), body, (0, hips, 0))
    add("neck", bone(11, 4.6, 4.4), joint, (0, neck + 1, 0))
    add("head", loft([(-12, 0, 0, -2.5), (-11.3, 3.6, 3.8, -2.4), (-7, 7.2, 8.0, -1.2), (0, 9.2, 10.6, 0), (6, 8.9, 10.4, 0.6), (10.6, 5.6, 6.6, 0.6), (12, 0, 0, 0.6)]), body, (0, neck + 20, 0))

    for side, sign, tint in (("L", -1, left), ("R", 1, right)):
        shoulder, hip = (sign * SHOULDER_X, neck, 0), (sign * HIP_X, hips, 0)
        arm = (sign * 0.35, -0.93, 0)
        span = math.hypot(*arm)
        along = lambda start, length: tuple(s + d / span * length for s, d in zip(start, arm))
        elbow = along(shoulder, UPPER_ARM)
        wrist = along(elbow, FOREARM)
        knee, ankle = (hip[0], hip[1] - THIGH, 0), (hip[0], hip[1] - THIGH - SHANK, 0)
        down = direction(0, -1, 0)
        add(f"shoulder_{side}", ball(6.6), joint, shoulder)
        add(f"upper_arm_{side}", bone(UPPER_ARM, 5.0, 4.0, belly=0.9), body, shoulder, direction(*arm))
        add(f"elbow_{side}", ball(4.8), joint, elbow)
        add(f"forearm_{side}", bone(FOREARM, 4.0, 2.5, belly=0.9, belly_at=0.25), body, elbow, direction(*arm))
        add(f"wrist_{side}", ball(2.7), joint, wrist)
        add(f"hand_{side}", palm(), tint, wrist, direction(*arm))
        for f, bones in enumerate(FINGERS):
            for k, length in enumerate(bones):
                width = FINGER_WIDTH[f] * (1 - 0.07 * k)
                add(f"finger{f}_{k}_{side}", bone(length, width, width * 0.94), tint, along(wrist, 9 + 5 * k), direction(*arm))
        for k, length in enumerate(THUMB):
            add(f"thumb_{k}_{side}", bone(length, 1.15 - 0.12 * k, 1.05 - 0.15 * k, belly=0.15 if k == 0 else 0), tint, along(wrist, 3 + 4 * k), direction(*arm))
        add(f"hip_{side}", ball(7.8), joint, hip)
        add(f"thigh_{side}", bone(THIGH, 7.0, 5.2, belly=1.4, belly_at=0.25), body, hip, down)
        add(f"knee_{side}", ball(6.1), joint, knee)
        add(f"shank_{side}", bone(SHANK, 5.0, 3.3, belly=1.5, belly_at=0.25, back=-0.6), body, knee, down)
        add(f"ankle_{side}", ball(4.1), joint, ankle)
        ahead = direction(0, -ANKLE_UP / TOE, -ANKLE_OUT / TOE)
        add(f"foot_{side}", shoe(), tint, ankle, ahead)
        add(f"sole_{side}", sole(), rubber, ankle, ahead)


build()
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_yup=True, export_texcoords=False, export_apply=False)
print("parts", len(bpy.data.objects), "faces", sum(len(o.data.polygons) for o in bpy.data.objects), "bytes", os.path.getsize(OUT))
