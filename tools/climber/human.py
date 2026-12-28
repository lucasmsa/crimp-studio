"""Drafts the human climbers as GLBs: a man in a snap fleece and a woman in a hooded shell (ADR-033).

/Applications/Blender.app/Contents/MacOS/Blender --online-mode --background --python tools/climber/human.py

The body, face and clothing layer come from MPFB (MakeHuman); its base mesh and shapes are CC0.
Works in the axes of build.py, in cm for a 175 cm climber: +X the climber's right, +Y up, +Z the back.
Bones have no parents. Each one's +Y runs to the next joint and its rest length is saved with it, so the
page can lay it between two joints of a frame (see humanBones.ts in apps/web/src/pages/problems/utils).
"""
import math
import os
import sys

import addon_utils
import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

addon_utils.enable("bl_ext.blender_org.mpfb", default_set=True)
from bl_ext.blender_org.mpfb.services.humanservice import HumanService  # noqa: E402
from bl_ext.blender_org.mpfb.services.locationservice import LocationService  # noqa: E402
from bl_ext.blender_org.mpfb.services.targetservice import TargetService  # noqa: E402

TARGETS = LocationService.get_mpfb_data("targets")

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../apps/web/public/models/climbers")
HEIGHT = 175.0
WAIST_SHARE = 13.5 / 50.4
SIDES = {"L": -1, "R": 1}

# MakeHuman's own shape controls on top of the build. "l-" ones are done on both sides.
SHAPES = {
    "man": {
        "torso/torso-vshape-incr": 0.75, "torso/torso-muscle-dorsi-incr": 0.8, "torso/torso-muscle-pectoral-incr": 0.35, "torso/measure-shoulder-dist-incr": 0.35,
        "arms/l-upperarm-shoulder-muscle-incr": 0.5, "arms/l-upperarm-muscle-incr": 0.45, "arms/l-lowerarm-muscle-incr": 0.55, "neck/neck-scale-horiz-incr": 0.25,
        "chin/chin-width-incr": 0.35, "chin/chin-bones-incr": 0.4, "chin/chin-prominent-incr": 0.25, "cheek/l-cheek-bones-incr": 0.35, "cheek/l-cheek-volume-decr": 0.3,
        "nose/nose-scale-horiz-decr": 0.35, "nose/nose-nostrils-width-decr": 0.3, "eyes/l-eye-height2-incr": 0.6, "eyes/l-eye-scale-incr": 0.25, "eyes/l-eye-bag-decr": 0.6,
        "mouth/mouth-angles-up": 0.35, "mouth/mouth-lowerlip-volume-decr": 0.3,
    },
    "woman": {
        "buttocks/buttocks-volume-incr": 0.85, "torso/measure-waist-circ-decr": 0.4, "torso/measure-hips-circ-incr": 0.35, "legs/l-upperleg-muscle-incr": 0.35,
        "torso/torso-muscle-dorsi-incr": 0.3, "arms/l-upperarm-shoulder-muscle-incr": 0.2, "stomach/stomach-tone-incr": 0.5,
        "chin/chin-width-decr": 0.4, "chin/chin-triangle": 0.3, "cheek/l-cheek-bones-incr": 0.3, "cheek/l-cheek-volume-decr": 0.15, "nose/nose-scale-horiz-decr": 0.5, "nose/nose-scale-vert-decr": 0.25,
        "nose/nose-nostrils-width-decr": 0.45, "nose/nose-point-up": 0.25, "nose/nose-volume-decr": 0.3, "eyes/l-eye-height2-incr": 0.8, "eyes/l-eye-scale-incr": 0.5, "eyes/l-eye-bag-decr": 0.7,
        "mouth/mouth-angles-up": 0.45, "mouth/mouth-scale-horiz-decr": 0.15,
    },
}

BODIES = {
    "man": dict(gender=1.0, age=0.45, muscle=0.85, weight=0.46, proportions=1.0, height=0.55, cupsize=0.4, firmness=0.6),
    "woman": dict(gender=0.0, age=0.44, muscle=0.62, weight=0.46, proportions=1.0, height=0.6, cupsize=0.42, firmness=0.8),
}
RACE = dict(asian=0.25, caucasian=0.45, african=0.3)

COLOURS = {
    "skin": "#C98F6B", "lips": "#B5735B", "white": "#F7F3EC", "iris": "#4A3426", "pupil": "#17110D", "lash": "#2A1D17", "hair_man": "#3A2A20", "hair_woman": "#5A3A26",
    "ink": "#183F57", "left": "#2F9BE0", "right": "#F0708E",
    "oat": "#E4D8C0", "pine": "#3E5A4C", "bark": "#6B5644",
    "lichen": "#A7B08C", "fir": "#40584A", "clay": "#A8674C", "slate": "#465058",
}


# ---------- MakeHuman to our axes ----------

def make_body(name):
    for thing in list(bpy.data.objects):
        bpy.data.objects.remove(thing)
    human = HumanService.create_human(mask_helpers=False, feet_on_ground=True, macro_detail_dict={**BODIES[name], "race": RACE})
    for shape, amount in SHAPES[name].items():
        for each in ([shape, shape.replace("/l-", "/r-")] if "/l-" in shape else [shape]):
            TargetService.load_target(human, os.path.join(TARGETS, f"{each}.target.gz"), weight=amount)
    HumanService.add_builtin_rig(human, "default")
    bpy.context.view_layer.update()
    rig = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    shaped = human.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    at = np.array([human.matrix_world @ v.co for v in shaped.vertices])
    groups = {g.index: g.name for g in human.vertex_groups}
    member = [{groups[g.group]: g.weight for g in v.groups} for v in human.data.vertices]
    body = np.array(["body" in m for m in member])
    scale = HEIGHT / (at[body, 2].max() - at[body, 2].min())
    ours = lambda p: np.array([-p[0], p[2], p[1]]) * scale
    points = np.stack([-at[:, 0], at[:, 2], at[:, 1]], 1) * scale
    heads = {b.name: ours(rig.matrix_world @ b.head_local) for b in rig.data.bones}
    tails = {b.name: ours(rig.matrix_world @ b.tail_local) for b in rig.data.bones}
    faces = [tuple(p.vertices) for p in human.data.polygons]
    return points, faces, member, heads, tails


unit = lambda v: np.asarray(v, float) / np.linalg.norm(v)
square = lambda v, axis: unit(np.asarray(v, float) - axis * np.dot(v, axis))


def bones_of(heads, tails, points, member):
    """name -> (from, to, the way it faces)"""
    hips = (heads["upperleg01.L"] + heads["upperleg01.R"]) / 2
    neck = (heads["upperarm01.L"] + heads["upperarm01.R"]) / 2
    waist = hips + (neck - hips) * WAIST_SHARE
    skull = np.array([p for p, m in zip(points, member) if "body" in m and m.get("head", 0) > 0.5])
    head = np.array([0, HEIGHT - 11.6, (skull[:, 2].min() + skull[:, 2].max()) / 2])
    back = np.array([0, 0, 1.0])
    bones = {
        "pelvis": (hips, waist, back), "waist": (waist, (waist + neck) / 2, back), "trunk": (waist, neck, back),
        "neck": (neck, head, back), "head": (head, head + [0, 11.6, 0], back),
    }
    for s in SIDES:
        j = lambda n: heads[f"{n}.{s}"]
        shoulder, elbow, wrist = j("upperarm01"), j("lowerarm01"), j("wrist")
        hip, knee, ankle = j("upperleg01"), j("lowerleg01"), j("foot")
        out = elbow - (shoulder + wrist) / 2
        bones[f"clavicle_{s}"] = (j("clavicle"), shoulder, back)
        for k in range(3):
            bones[f"arm{k}_{s}"] = (shoulder, elbow, out)
            bones[f"fore{k}_{s}"] = (elbow, wrist, out)
            bones[f"leg{k}_{s}"] = (hip, knee, -back)
        bones[f"shank_{s}"] = (knee, ankle, -back)
        bones[f"foot_{s}"] = (ankle, tails[f"toe1-1.{s}"], [0, 1, 0])
        knuckles = np.mean([j(f"finger{f}-1") for f in (2, 3, 4, 5)], 0)
        along = unit(knuckles - wrist)
        across = square(j("finger2-1") - j("finger5-1"), along)
        nails = np.cross(along, across)
        if np.dot(tails[f"finger3-3.{s}"] - j("finger3-1"), nails) > 0:
            nails = -nails
        bones[f"hand_{s}"] = (wrist, knuckles, nails)
        for f in range(4):
            for k in range(3):
                name = f"finger{f + 2}-{k + 1}.{s}"
                bones[f"finger{f}_{k}_{s}"] = (heads[name], tails[name], nails)
        for k, name in enumerate(("thumb_m", "thumb_0", "thumb_1")):
            bones[f"{name}_{s}"] = (heads[f"finger1-{k + 1}.{s}"], tails[f"finger1-{k + 1}.{s}"], nails + 0.5 * across)
    return bones


def weights_of(points, member, bones, rig_bones):
    names = list(bones)
    index = {n: i for i, n in enumerate(names)}
    weights = np.zeros((len(points), len(names)))

    def share(i, limb, side, amount):
        """A limb's weight goes along its three bones, so its roll is spread from one end to the other"""
        a, b, _ = bones[f"{limb}0_{side}"]
        t = float(np.clip(np.dot(points[i] - a, b - a) / np.dot(b - a, b - a), 0, 1)) * 2
        k = min(int(t), 1)
        weights[i, index[f"{limb}{k}_{side}"]] += amount * (1 - (t - k))
        weights[i, index[f"{limb}{k + 1}_{side}"]] += amount * (t - k)

    whole = {"root": "pelvis", "spine05": "pelvis", "spine04": "waist", "spine03": "waist", "spine02": "trunk", "spine01": "trunk"}
    for i, m in enumerate(member):
        for group, w in m.items():
            if w <= 0 or group not in rig_bones:
                continue
            base, _, side = group.partition(".")
            if base in whole:
                weights[i, index[whole[base]]] += w
            elif base == "pelvis":
                weights[i, index["pelvis"]] += w
            elif base == "breast":
                weights[i, index["trunk"]] += w
            elif base.startswith("neck0"):
                weights[i, index["neck"]] += w
            elif base in ("clavicle", "shoulder01"):
                weights[i, index[f"clavicle_{side}"]] += w
            elif base.startswith("upperarm"):
                share(i, "arm", side, w)
            elif base.startswith("lowerarm"):
                share(i, "fore", side, w)
            elif base.startswith("upperleg"):
                share(i, "leg", side, w)
            elif base.startswith("lowerleg"):
                weights[i, index[f"shank_{side}"]] += w
            elif base == "foot" or base.startswith("toe"):
                weights[i, index[f"foot_{side}"]] += w
            elif base == "wrist" or base.startswith("metacarpal"):
                weights[i, index[f"hand_{side}"]] += w
            elif base.startswith("finger1-"):
                weights[i, index[f"{('thumb_m', 'thumb_0', 'thumb_1')[int(base[-1]) - 1]}_{side}"]] += w
            elif base.startswith("finger") and "-" in base:
                weights[i, index[f"finger{int(base[6]) - 2}_{int(base[-1]) - 1}_{side}"]] += w
            elif base.startswith(("head", "jaw", "eye", "tongue", "oris", "special", "levator", "orbicularis", "oculi", "risorius", "temporalis")) and side in ("", "L", "R") and base != "eyebrows":
                weights[i, index["head"]] += w
    return names, weights


# ---------- pieces ----------

def material(name):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    channels = [int(COLOURS[name][i:i + 2], 16) / 255 for i in (1, 3, 5)]
    linear = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in channels]
    made = bpy.data.materials.new(name)
    made.use_nodes = True
    made.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*linear, 1)
    return made


class Piece:
    """A patch of mesh that keeps its bone weights through every cut"""

    def __init__(self, points, faces, weights, subdivide=0):
        used = sorted({i for f in faces for i in f})
        new = {old: k for k, old in enumerate(used)}
        mesh = bpy.data.meshes.new("piece")
        mesh.from_pydata([tuple(points[i]) for i in used], [], [tuple(new[i] for i in f) for f in faces])
        thing = bpy.data.objects.new("piece", mesh)
        bpy.context.collection.objects.link(thing)
        for b in range(weights.shape[1]):
            group = thing.vertex_groups.new(name=str(b))
            for old in used:
                if weights[old, b] > 1e-4:
                    group.add([new[old]], float(weights[old, b]), "REPLACE")
        if subdivide:
            thing.modifiers.new("smoother", "SUBSURF").levels = subdivide
        self.bm = bmesh.new()
        self.bm.from_object(thing, bpy.context.evaluated_depsgraph_get())
        self.deform = self.bm.verts.layers.deform.active or self.bm.verts.layers.deform.new()
        self.colours = []
        self.count = weights.shape[1]
        bpy.data.objects.remove(thing)

    def share(self, vert, which):
        held = vert[self.deform]
        return sum(held.get(b, 0) for b in which) / max(1e-6, sum(held.values()))

    def smooth(self, times, factor=0.5):
        inner = [v for v in self.bm.verts if not v.is_boundary]
        for _ in range(times):
            bmesh.ops.smooth_vert(self.bm, verts=inner, factor=factor, use_axis_x=True, use_axis_y=True, use_axis_z=True)

    def puff(self, amount):
        """Moves each point out along its normal, by amount(vert) cm"""
        self.bm.normal_update()
        for v, to in [(v, v.co + v.normal * amount(v)) for v in self.bm.verts]:
            v.co = to

    def cut(self, at, normal, near=lambda c: True):
        """Splits faces along a plane, so an edge there is clean"""
        faces = [f for f in self.bm.faces if near(f.calc_center_median())]
        parts = list({e for f in faces for e in f.edges} | {v for f in faces for v in f.verts}) + faces
        bmesh.ops.bisect_plane(self.bm, geom=parts, plane_co=Vector(at), plane_no=Vector(normal), dist=1e-4)

    def keep(self, wanted):
        gone = [f for f in self.bm.faces if not wanted(f.calc_center_median(), f)]
        bmesh.ops.delete(self.bm, geom=gone, context="FACES")

    def only_largest(self):
        """Drops scraps a cut left behind"""
        left, patches = set(self.bm.faces), []
        while left:
            patch, edge = set(), [left.pop()]
            while edge:
                f = edge.pop()
                patch.add(f)
                near = {n for e in f.edges for n in e.link_faces} & left
                left -= near
                edge += near
            patches.append(patch)
        largest = max(patches, key=len)
        bmesh.ops.delete(self.bm, geom=[f for f in self.bm.faces if f not in largest], context="FACES")

    def rim(self, depth=0.9):
        """Turns the open edges inward, so cloth reads as thick"""
        self.bm.normal_update()
        edges = [e for e in self.bm.edges if e.is_boundary]
        normals = {v: v.normal.copy() for e in edges for v in e.verts}
        made = bmesh.ops.extrude_edge_only(self.bm, edges=edges)["geom"]
        for v in (g for g in made if isinstance(g, bmesh.types.BMVert)):
            source = min(normals, key=lambda o: (o.co - v.co).length_squared)
            v.co -= normals[source] * depth
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)

    def colour(self, pick):
        """pick(centre, face) -> a colour name"""
        for f in self.bm.faces:
            name = pick(f.calc_center_median(), f)
            if name not in self.colours:
                self.colours.append(name)
            f.material_index = self.colours.index(name)
        return self


def solid(vertices, faces, weights_for, count):
    """A made-up shape, with weights_for(point) -> {bone: share}"""
    weights = np.zeros((len(vertices), count))
    for i, p in enumerate(vertices):
        for b, w in weights_for(p).items():
            weights[i, b] = w
    return Piece(np.array(vertices), faces, weights)


def tube(path, radii, around=16, closed=False):
    """Round sections along a path; radii are (across, out of the bend) pairs"""
    path = [np.array(p, float) for p in path]
    n, vertices, faces = len(path), [], []
    side = None
    for i, p in enumerate(path):
        ahead = unit(path[(i + 1) % n if closed else min(i + 1, n - 1)] - path[(i - 1) % n if closed else max(i - 1, 0)])
        side = square(side if side is not None else ([1, 0, 0] if abs(ahead[0]) < 0.9 else [0, 1, 0]), ahead)
        other = np.cross(ahead, side)
        a, b = radii[i] if isinstance(radii[i], tuple) else (radii[i], radii[i])
        vertices += [tuple(p + side * a * math.cos(t) + other * b * math.sin(t)) for t in (2 * math.pi * k / around for k in range(around))]
    for i in range(n if closed else n - 1):
        for k in range(around):
            low, high, m = i * around, ((i + 1) % n) * around, (k + 1) % around
            faces.append((low + k, low + m, high + m, high + k))
    if not closed:
        faces += [tuple(range(around))[::-1], tuple((n - 1) * around + k for k in range(around))]
    return vertices, faces


def bump(value, centre, width):
    return math.exp(-((value - centre) / width) ** 2)


def ramp(value, low, high):
    t = min(1.0, max(0.0, (value - low) / (high - low)))
    return t * t * (3 - 2 * t)


def dress(name):
    points, faces, member, heads, tails = make_body(name)
    bones = bones_of(heads, tails, points, member)
    names, weights = weights_of(points, member, bones, heads)
    count, index = len(names), {n: i for i, n in enumerate(names)}
    group = lambda *starts: [i for n, i in index.items() if n.startswith(starts)]
    ARMS, LEGS, HANDS, FEET = group("arm", "fore"), group("leg", "shank", "foot"), group("hand", "finger", "thumb"), group("foot")
    man = name == "man"
    hips, neck, head = bones["pelvis"][0], bones["trunk"][1], bones["head"][0]
    ankle, knee = bones["shank_R"][1], bones["shank_R"][0]
    shoulder, elbow, wrist = bones["arm0_R"][0], bones["arm0_R"][1], bones["hand_R"][0]

    tagged = lambda tag: [f for f in faces if all(tag in member[i] for i in f)]
    pieces = {}
    torso = lambda c: abs(c[0]) < 33

    def along_arm(c):
        """0 at the shoulder, 1 at the elbow, 2 at the wrist, on either side"""
        p = np.array([abs(c[0]), c[1], c[2]])
        upper, lower = elbow - shoulder, wrist - elbow
        t = np.dot(p - elbow, lower) / np.dot(lower, lower)
        return 1 + t if t > 0 else min(1.0, np.dot(p - shoulder, upper) / np.dot(upper, upper))

    on_arm = lambda c: abs(c[0]) > shoulder[0] + 1 and (c[1] > hips[1] + 12 or abs(c[0]) > 32)

    def cut_arms(piece, t):
        a, b = (shoulder, elbow) if t < 1 else (elbow, wrist)
        at = a + (b - a) * (t if t < 1 else t - 1)
        for sign in (-1, 1):
            flip = np.array([sign, 1, 1])
            piece.cut(at * flip, unit(b - a) * flip, lambda c: c[0] * sign > 18)

    # ----- the skin -----
    body = tagged("body")
    lips = {i for i, m in enumerate(member) if "lips" in m}

    def skin(wanted, cuts=lambda p: None, tint=lambda c, f: "skin"):
        piece = Piece(points, body, weights)
        cuts(piece)
        piece.keep(wanted)
        return piece.colour(tint)

    head_faces = [f for f in body if points[list(f), 1].mean() > neck[1] + 2 and abs(points[list(f), 0]).mean() < 9]
    face = Piece(points, head_faces, weights)
    lip_centres = {tuple(np.round(points[list(f)].mean(0), 2)) for f in head_faces if all(i in lips for i in f)}
    face.colour(lambda c, f: "lips" if tuple(np.round(np.mean([v.co for v in f.verts], 0), 2)) in lip_centres else "skin")
    pieces["head"] = face
    # The ink line follows a smoothed head, so none is drawn inside the eyes, nose and mouth
    mouth = np.mean([points[i] for i in lips], 0)
    ink = Piece(points, [f for f in head_faces if np.linalg.norm(points[list(f)].mean(0) - mouth) > 4.2], weights)
    ink.smooth(6)
    pieces["head_ink"] = ink.colour(lambda c, f: "ink")

    def hands(p):
        cut_arms(p, 1.72)
    pieces["hands"] = skin(lambda c, f: abs(c[0]) > 30 and c[1] > 60 and along_arm(c) > 1.72, hands)
    pieces["ankles"] = skin(lambda c, f: ankle[1] - 1.5 < c[1] < ankle[1] + 15,
                                lambda p: (p.cut((0, ankle[1] - 1.5, 0), (0, 1, 0)), p.cut((0, ankle[1] + 15, 0), (0, 1, 0))))
    # A foot is wider than the shoe's neck: it narrows on the way in, so no skin shows through the sides
    for v in pieces["ankles"].bm.verts:
        side = np.sign(v.co[0])
        across, ahead = v.co[0] - side * abs(ankle[0]), v.co[2] - ankle[2]
        widest = 2.6 + 6 * ramp(v.co[1] - ankle[1] - 1.5, 0, 6)
        share = min(1, widest / max(1e-6, math.hypot(across, ahead)))
        v.co[0], v.co[2] = side * abs(ankle[0]) + across * share, ankle[2] + ahead * share

    def on_head(vertices, shape_faces):
        return solid(vertices, shape_faces, lambda p: {index["head"]: 1}, count)

    skull = np.array([p for p, m in zip(points, member) if "body" in m])
    for s, sign in SIDES.items():
        ball = np.array([p for p, m in zip(points, member) if f"helper-{s.lower()}-eye" in m])
        eye, r = ball.mean(0), (ball.max(0) - ball.min(0)).max() / 2
        around_eye = lambda reach, size, colour: on_head(*tube([eye + [0, 0, -r * math.sin(t) * size - reach] for t in np.linspace(math.acos(min(1, 0.999)), math.pi / 2, 7)],
                                                              [max(0.02, r * math.cos(t) * size) for t in np.linspace(0, math.pi / 2, 7)], around=20)).colour(lambda c, f: colour)
        pieces[f"eye_{s}"] = around_eye(0, 1.0, "white")
        # Looking straight ahead: caps cut from slightly larger balls, so they lie on the eye
        for part, wide, lift in (("iris", 0.5, 0.03), ("pupil", 0.24, 0.05)):
            rings = [(wide * r * k, -(math.sqrt(1 - (wide * k) ** 2) * r + lift)) for k in (1.0, 0.75, 0.5, 0.25, 0.02)]
            pieces[f"{part}_{s}"] = on_head(*tube([eye + [0, 0, z] for _, z in rings], [w for w, _ in rings], around=20)).colour(lambda c, f, part=part: part)
        lashes = Piece(points, tagged(f"helper-{s.lower()}-eyelashes-1") + tagged(f"helper-{s.lower()}-eyelashes-2"), weights)
        pieces[f"lash_{s}"] = lashes.colour(lambda c, f: "lash")
        brow = []
        for k in range(7):
            u = k / 6
            x, y = eye[0] + sign * (-1.9 + 4.6 * u), eye[1] + (1.95 if man else 2.15) + 0.75 * math.sin(math.pi * min(1, u * 1.15)) - 0.5 * u
            near = skull[(abs(skull[:, 0] - x) < 0.8) & (abs(skull[:, 1] - y) < 0.8)]
            brow.append((x, y, near[:, 2].min() + 0.05 if len(near) else eye[2]))
        thick = 0.5 if man else 0.34
        pieces[f"brow_{s}"] = on_head(*tube(brow, [(thick * w, thick * w) for w in (0.7, 1, 1, 0.95, 0.8, 0.6, 0.25)], around=8)).colour(lambda c, f: f"hair_{name}")

    # ----- hair -----
    scalp = tagged("scalp")
    crown, brow_line = HEIGHT, head[1] + 3
    hair = Piece(points, scalp, weights, subdivide=1)

    def hair_out(v):
        x, y, z = v.co
        front = ramp(-z, -head[2], -head[2] + 9)
        top = ramp(y, head[1] + 2, crown)
        lock = 0.35 * math.sin(x * 1.7 + z * 0.9) + 0.25 * math.sin(z * 1.9 - x * 0.8 + 1)
        if man:
            return 0.7 + 1.9 * top + 1.1 * front * top + lock * (0.4 + top)
        return 0.9 + 0.7 * top + 0.12 * math.sin(math.atan2(x, 6) * 22)
    hair.smooth(2)
    hair.puff(hair_out)
    hair.rim(1.6)
    pieces["hair"] = hair.colour(lambda c, f: f"hair_{name}")
    nape = np.array([0, head[1] - 1, max(p[2] for p in points[[i for f in scalp for i in f]]) + 0.6])
    if not man:
        tail = [nape + [0, 3, -1], nape + [0, 4, 1.6], nape + [0, 2.4, 4.2], nape + [0, -2.5, 5.4], nape + [0, -8, 5.2], nape + [0, -13, 4.3], nape + [0, -17, 3.9]]
        pieces["tail"] = on_head(*tube(tail, [1.0, 1.5, 2.3, 2.7, 2.3, 1.5, 0.3])).colour(lambda c, f: "hair_woman")
        pieces["band"] = on_head(*tube([nape + [0, 3.7, 0.7], nape + [0, 4.1, 1.7]], [1.75, 1.85])).colour(lambda c, f: "clay")

    # ----- cloth -----
    layer = tagged("helper-tights")
    waistline, hem = hips[1] + 11, hips[1] + (2.5 if man else 6)

    def fold_at(c, k=1.0):
        turn = math.atan2(c[2], c[0] - (18 if c[0] > 0 else -18))
        return math.sin(c[1] * 0.95 * k + 1.3 * math.sin(turn * 2 + c[1] * 0.12))

    def drape(piece, low, high, fades, strength=1.0):
        """Cloth spans hollows instead of following them: fills each slice toward a rounded box, wide as the widest slice above it"""
        inside = [v for v in piece.bm.verts if not on_arm(v.co) and low - 12 < v.co[1] < high]
        slices = {}
        for v in inside:
            k = round(v.co[1] / 2)
            for near in (k - 1, k, k + 1):
                w, f, b = slices.get(near, (0, 99, -99))
                slices[near] = (max(w, abs(v.co[0])), min(f, v.co[2]), max(b, v.co[2]))
        for v in inside:
            wide, front, back = slices[round(v.co[1] / 2)]
            middle, deep = (front + back) / 2, (back - front) / 2
            reach = (abs(v.co[0] / wide) ** 2.5 + abs((v.co[2] - middle) / deep) ** 2.5) ** (1 / 2.5)
            grow = 1 + (max(1, 0.97 / max(reach, 0.3)) - 1) * strength * ramp(v.co[1], *fades) * (1 - ramp(v.co[1], high - 10, high))
            v.co[0] *= grow
            v.co[2] = middle + (v.co[2] - middle) * grow

    def hang_from(piece, limbs, part):
        """Moves cloth with a part of the body instead of a limb, so a raised thigh or arm does not drag its edge"""
        for v in piece.bm.verts:
            held, to = v[piece.deform], index[part(v.co)]
            for b in limbs:
                if b in held:
                    held[to] = held.get(to, 0) + held[b]
                    del held[b]

    def trousers(main, slim=False):
        piece = Piece(points, layer, weights, subdivide=1)
        piece.keep(lambda c, f: c[1] < waistline + 8 and torso(c))
        piece.smooth(4 if slim else 10)

        def loose(v):
            y = v.co[1]
            seat = 0.9 + 0.5 * bump(y, hips[1] - 6, 12)
            leg = 1.3 * ramp(hips[1] - y, 6, 40) + 0.8 * bump(y, knee[1] - 14, 16)
            gather = ramp(ankle[1] + 11 - y, 0, 5)
            folds = 0.32 * fold_at(v.co) * (bump(y, knee[1], 9) + 1.1 * bump(y, ankle[1] + 15, 7) + 0.7 * bump(y, hips[1] - 9, 5))
            if slim:
                return 0.45 + 0.35 * folds * (1 - gather)
            return (seat + leg) * (1 - 0.8 * gather) + folds * (1 - gather)
        piece.puff(loose)
        drape(piece, hips[1] - 10, waistline + 8, (hips[1] - 8, hips[1] + 4) if not slim else (hips[1] + 2, hips[1] + 9), 0.3 if slim else 0.8)
        bottom = ankle[1] + 5
        top_edge = hem + 2.5 if slim else waistline
        for at in (bottom, top_edge):
            piece.cut((0, at, 0), (0, 1, 0))
        piece.keep(lambda c, f: bottom < c[1] < top_edge)
        piece.rim(0.9)
        return piece.colour(lambda c, f: main)

    def top(out, sleeve, low, collar, cuts=(), folds=0.3, soften=12, fitted=False):
        piece = Piece(points, layer, weights, subdivide=1)
        piece.keep(lambda c, f: not (torso(c) and c[1] < low - 8))
        piece.smooth(soften)

        def loose(v):
            y, arm = v.co[1], piece.share(v, ARMS)
            t = along_arm(v.co)
            waist_in = (0.2 if fitted else 1.5) * bump(y, hips[1] + 16, 13) * (1 - arm)
            wrinkle = folds * (fold_at(v.co, 1.1) * bump(y, hips[1] + 12, 9) * (1 - arm) + arm * math.sin(t * 17 + v.co[2] * 0.5) * (bump(t, 1.0, 0.28) + bump(t, 1.62, 0.25)))
            return out(v.co, arm, t) + waist_in + wrinkle
        piece.puff(loose)
        drape(piece, low, neck[1] - 14, (low - 12, low - 11), 0.45 if fitted else 1.0)
        hang_from(piece, LEGS, lambda c: "pelvis")
        cut_arms(piece, sleeve)
        piece.cut((0, low, 0), (0, 1, 0), torso)
        slope = unit([0, 1, -0.32])
        piece.cut((0, collar, neck[2]), slope, torso)
        for at, normal, near in cuts:
            piece.cut(at, normal, near)
        on = lambda c: along_arm(c) < sleeve if on_arm(c) else c[1] > low
        piece.keep(lambda c, f: on(c) and np.dot(np.array(c) - [0, collar, neck[2]], slope) < 0)
        piece.rim(1.0)
        return piece

    above = lambda c, line: np.dot(np.array(c) - [0, line, neck[2]], unit([0, 1, -0.32])) > 0
    side_cuff = lambda c: "right" if c[0] > 0 else "left"
    collar = neck[1] + 11.5
    wide_neck = lambda c: 0.9 * ramp(c[1], neck[1] + 5, neck[1] + 10)

    front_of = lambda c: c[2] < neck[2] and abs(c[0]) < 20
    if man:
        # A snap fleece, thick and soft, with a dark placket, pocket and bindings
        zip_to, chest = neck[1] - 13, neck[1] - 8
        a_cuts = [((sx * 2.1, 0, 0), (1, 0, 0), front_of) for sx in (-1, 1)] + [((0, zip_to, 0), (0, 1, 0), front_of)]
        a_cuts += [((x, 0, 0), (1, 0, 0), front_of) for x in (-13.5, -5)] + [((0, y, 0), (0, 1, 0), front_of) for y in (chest, chest - 4.2, chest - 13)]
        a_cuts += [((0, hem + 2.2, 0), (0, 1, 0), torso), ((0, collar - 5.2, neck[2]), unit([0, 1, -0.32]), torso)]
        fleece = top(lambda c, arm, t: 1.9 + 0.35 * arm * (1 - ramp(t, 1.6, 1.85)) - 0.9 * arm * ramp(t, 1.72, 1.86) + wide_neck(c), 1.86, hem, collar, a_cuts, folds=0.22, soften=16)
        cut_arms(fleece, 1.76)

        def fleece_colour(c, f):
            if on_arm(c) and along_arm(c) > 1.76:
                return side_cuff(c)
            if front_of(c) and ((abs(c[0]) < 2.1 and c[1] > zip_to) or (-13.5 < c[0] < -5 and chest - 4.2 < c[1] < chest)):
                return "pine"
            if torso(c) and (c[1] < hem + 2.2 or above(c, collar - 5.2)):
                return "pine"
            return "oat"
        pieces["top"] = fleece.colour(fleece_colour)
        pieces["trousers"] = trousers("bark")
    else:
        # A light shell, short and fitted, hood down: a dark yoke with a thin bright line under it, over slim climbing tights
        yoke = neck[1] - 8
        cuts = [((0, y, 0), (0, 1, 0), lambda c: along_arm(c) < 0.5) for y in (yoke, yoke - 1.3)] + [((0, hem + 3, 0), (0, 1, 0), torso)] + [((sx * 0.7, 0, 0), (1, 0, 0), front_of) for sx in (-1, 1)]
        shell = top(lambda c, arm, t: 0.95 + 0.55 * arm * (1 - ramp(t, 1.6, 1.85)) - 0.3 * arm * ramp(t, 1.72, 1.86) + wide_neck(c), 1.86, hem, collar - 1.5, cuts, folds=0.32, soften=7, fitted=True)
        cut_arms(shell, 1.76)
        cut_arms(shell, 0.36)

        def shell_colour(c, f):
            if on_arm(c) and along_arm(c) > 1.76:
                return side_cuff(c)
            if front_of(c) and abs(c[0]) < 0.7:
                return "clay"
            if along_arm(c) < 0.36 and c[1] > yoke:
                return "fir"
            if not on_arm(c) and yoke - 1.3 < c[1] < yoke:
                return "clay"
            return "fir" if torso(c) and c[1] < hem + 3 else "lichen"
        pieces["top"] = shell.colour(shell_colour)
        pieces["trousers"] = trousers("slate", slim=True)
        ring, size = [], []
        for k in range(28):
            t = 2 * math.pi * k / 28
            rear = (1 + math.sin(t)) / 2
            ring.append((8.6 * math.cos(t), neck[1] + 6.5 - 3.2 * rear - 2.4 * (1 - rear) * (1 - abs(math.cos(t))), neck[2] + 0.5 + (7.2 + 3.4 * rear ** 2) * math.sin(t)))
            size.append((0.7 + 2.9 * rear ** 1.5, 0.8 + 4.3 * rear ** 2))
        pieces["hood"] = solid(*tube(ring, size, around=14, closed=True), lambda p: {index["trunk"]: 1}, count).colour(lambda c, f: "fir")
    return names, bones, pieces


# ---------- the file ----------

def to_blender(p):
    return Vector((p[0], -p[2], p[1])) * 0.01


def save(name, names, bones, pieces):
    for thing in list(bpy.data.objects):
        bpy.data.objects.remove(thing)
    rig = bpy.data.objects.new("rig", bpy.data.armatures.new("rig"))
    bpy.context.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    for bone, (a, b, faces_to) in bones.items():
        a, b = np.asarray(a, float), np.asarray(b, float)
        y = unit(b - a)
        z = square(faces_to, y)
        x = np.cross(y, z)
        made = rig.data.edit_bones.new(bone)
        made.head, made.tail = to_blender(a), to_blender(b)
        columns = [to_blender(v * 100) for v in (x, y, z)]
        made.matrix = Matrix.Translation(to_blender(a)) @ Matrix(columns).transposed().to_4x4()
    bpy.ops.object.mode_set(mode="OBJECT")
    for bone, (a, b, _) in bones.items():
        rig.data.bones[bone]["length"] = float(np.linalg.norm(np.asarray(b) - np.asarray(a)) * 0.01)

    for piece_name, piece in pieces.items():
        for v in piece.bm.verts:
            v.co = to_blender(v.co)
            held = v[piece.deform]
            top = sorted(held.items(), key=lambda kv: -kv[1])[:4]
            total = sum(w for _, w in top) or 1
            held.clear()
            for b, w in top:
                held[b] = w / total
        piece.bm.normal_update()
        mesh = bpy.data.meshes.new(piece_name)
        piece.bm.to_mesh(mesh)
        for colour in piece.colours:
            mesh.materials.append(material(colour))
        mesh.shade_smooth()
        thing = bpy.data.objects.new(piece_name, mesh)
        bpy.context.collection.objects.link(thing)
        for bone in names:
            thing.vertex_groups.new(name=bone)
        thing.parent = rig
        thing.modifiers.new("rig", "ARMATURE").object = rig
    path = os.path.join(OUT, f"{name}.glb")
    os.makedirs(OUT, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", export_yup=True, export_texcoords=False, export_extras=True, export_skins=True, export_animations=False, export_all_influences=False)
    print("SAVED", name, len(pieces), "pieces", sum(len(p.bm.verts) for p in pieces.values()), "points", os.path.getsize(path), "bytes")


for who in BODIES:
    save(who, *dress(who))
sys.stdout.flush()
