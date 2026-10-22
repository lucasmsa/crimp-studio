"""Volume families: the same six shapes in three looks (ADR-015).

  Blender --background --python gen.py              # all families into the app
  Blender --background --python gen.py -- A <outdir> # one family, for a look check
  Blender --background --python gen.py -- data        # facets and hulls into volumes.json, no GLBs written

A is Plywood (keeps the original variant ids, so saved walls need no migration),
B is Fibreglass (vol_glass_*), C is Macro (vol_macro_*). Every shape is fitted to
the same bounding box in every family, so switching family never moves a footprint.
Writing into the app also rewrites ../volumes.json without the collision data, so
run `-- data` next, then convert.py --codegen-only (ADR-018).
"""
import sys, math, random, json
from pathlib import Path
import bpy, bmesh
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

HERE = Path(__file__).parent
APP_DIR = (HERE / ".." / ".." / ".." / "apps" / "web" / "public" / "models" / "holds" / "volume").resolve()
VOLUMES_JSON = HERE / ".." / "volumes.json"
FAMILY_PREFIX = {"A": "vol_", "B": "vol_glass_", "C": "vol_macro_"}

SIZES = {
    "vol_tetra_tall": (0.32, 0.84, 0.22),
    "vol_tetra_squat": (0.60, 0.56, 0.28),
    "vol_tetra_ridge": (0.84, 0.64, 0.18),
    "vol_rail_long": (0.34, 1.15, 0.17),
    "vol_ramp": (0.36, 1.00, 0.24),
    "vol_box": (0.62, 0.62, 0.20),
}

# Hull point sets in unit-ish coordinates; rescaled to SIZES afterwards.
# Extra points give 5-7 facets instead of the old 4.
POINTS = json.loads((Path(__file__).parent / "points.json").read_text()) if (Path(__file__).parent / "points.json").exists() else {}


def base_points(name):
    if name in POINTS and not globals().get("RAW_POINTS"):
        return [tuple(p) for p in POINTS[name]]
    if name == "vol_tetra_tall":
        return [(-0.5, -0.5, 0), (0.5, -0.5, 0), (0.15, 0.5, 0), (-0.25, 0.1, 0),
                (0.05, -0.12, 1.0), (0.12, 0.2, 0.55)]
    if name == "vol_tetra_squat":
        return [(-0.5, -0.46, 0), (0.5, -0.46, 0), (0.0, 0.5, 0), (-0.38, 0.12, 0), (0.42, 0.05, 0),
                (0.08, 0.0, 1.0), (-0.12, -0.2, 0.62)]
    if name == "vol_tetra_ridge":
        return [(-0.5, -0.47, 0), (0.5, -0.47, 0), (-0.06, 0.5, 0), (0.3, 0.2, 0),
                (0.12, -0.03, 1.0), (-0.22, -0.12, 0.72)]
    if name == "vol_rail_long":
        return [(-0.5, -0.5, 0), (0.5, -0.5, 0), (0.5, 0.5, 0), (-0.5, 0.5, 0),
                (-0.2, -0.41, 1.0), (0.2, -0.41, 1.0), (0.2, 0.41, 1.0), (-0.2, 0.41, 1.0),
                (-0.38, 0.0, 0.62), (0.38, 0.0, 0.62)]
    if name == "vol_ramp":
        return [(-0.5, -0.5, 0), (0.5, -0.5, 0), (0.5, 0.5, 0), (-0.5, 0.5, 0),
                (-0.44, -0.5, 1.0), (0.44, -0.5, 1.0), (-0.2, 0.2, 0.34), (0.2, 0.2, 0.34)]
    if name == "vol_box":
        return [(-0.5, -0.5, 0), (0.5, -0.5, 0), (0.5, 0.5, 0), (-0.5, 0.5, 0),
                (-0.3, -0.3, 1.0), (0.3, -0.3, 1.0), (0.3, 0.3, 1.0), (-0.3, 0.3, 1.0),
                (0.0, -0.42, 0.68), (0.42, 0.0, 0.62)]
    raise KeyError(name)


def macro_points(name, rng):
    """C: many jittered points so the hull reads as an eroded boulder form."""
    pts = base_points(name)
    out = list(pts)
    for _ in range(14):
        a, b = rng.sample(pts, 2)
        t = rng.uniform(0.3, 0.7)
        p = [a[i] * t + b[i] * (1 - t) for i in range(3)]
        p = [p[0] + rng.uniform(-0.12, 0.12), p[1] + rng.uniform(-0.12, 0.12), max(0.0, p[2] + rng.uniform(-0.05, 0.2))]
        out.append(tuple(p))
    return out


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def hull_object(name, pts, size):
    sx, sy, sz = size
    verts = [Vector((x * sx, y * sy, z * sz)) for x, y, z in pts]
    bm = bmesh.new()
    for v in verts:
        bm.verts.new(v)
    bmesh.ops.convex_hull(bm, input=bm.verts)
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(0.5), verts=bm.verts, edges=bm.edges)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def apply_all(obj):
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    for m in list(obj.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)


def face_planes(obj):
    """Non-base faces of the hull before any modifier: (center, normal, polygon verts, area)."""
    me = obj.data
    faces = []
    for p in me.polygons:
        if p.normal.z < -0.9:
            continue
        verts = [me.vertices[i].co.copy() for i in p.vertices]
        faces.append((p.center.copy(), p.normal.copy(), verts, p.area))
    return faces


def inside_inset(pt, verts, normal, inset):
    c = sum(verts, Vector()) / len(verts)
    for i in range(len(verts)):
        a, b = verts[i], verts[(i + 1) % len(verts)]
        edge = (b - a).normalized()
        inward = normal.cross(edge).normalized()
        if inward.dot(c - a) < 0:
            inward = -inward
        if inward.dot(pt - a) < inset:
            return False
    return True


def cutter_cylinder(radius, depth, verts=16):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth)
    return bpy.context.active_object


def cutter_countersink(r_top, r_shaft, sink, shaft):
    """Cone head plus shaft, top at local z=+0.01 (above the surface), pointing -Z."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=20, radius1=r_shaft, radius2=r_top, depth=sink)
    bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, -sink / 2 + 0.002))
    top = bmesh.new()
    bmesh.ops.create_cone(top, cap_ends=True, segments=20, radius1=r_top, radius2=r_top, depth=0.02)
    bmesh.ops.translate(top, verts=top.verts, vec=(0, 0, 0.012))
    shaft_bm = bmesh.new()
    bmesh.ops.create_cone(shaft_bm, cap_ends=True, segments=16, radius1=r_shaft, radius2=r_shaft, depth=shaft)
    bmesh.ops.translate(shaft_bm, verts=shaft_bm.verts, vec=(0, 0, -shaft / 2))
    me = bpy.data.meshes.new("cs")
    for part in (bm, top, shaft_bm):
        tmp = bpy.data.meshes.new("t")
        part.to_mesh(tmp)
        part.free()
        bm2 = bmesh.new()
        bm2.from_mesh(me)
        bm2.from_mesh(tmp)
        bm2.to_mesh(me)
        bm2.free()
    obj = bpy.data.objects.new("cs", me)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def orient(obj, point, normal):
    rot = Vector((0, 0, 1)).rotation_difference(normal).to_matrix().to_4x4()
    obj.matrix_world = Matrix.Translation(point) @ rot


def surface_point(bvh, point, normal):
    """Project a planar hull point onto the (possibly displaced) surface along its normal."""
    hit = bvh.ray_cast(point + normal * 0.08, -normal, 0.3)
    if hit[0] is None:
        return point, normal
    return hit[0], hit[1]


def bore(obj, holes):
    """holes: list of (point, normal, kind). One boolean with all cutters joined."""
    if not holes:
        return
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bvh = BVHTree.FromBMesh(bm)
    cutters = []
    for point, normal, kind in holes:
        p, n = surface_point(bvh, point, normal)
        n = (n * 0.6 + normal * 0.4).normalized()
        if kind == "bolt":
            c = cutter_countersink(0.02, 0.006, 0.013, 0.06)
        else:
            c = cutter_countersink(0.0115, 0.0065, 0.0035, 0.03)
        orient(c, p, n)
        cutters.append(c)
    bm.free()
    bpy.ops.object.select_all(action="DESELECT")
    for c in cutters:
        c.select_set(True)
    bpy.context.view_layer.objects.active = cutters[0]
    bpy.ops.object.join()
    cutter = bpy.context.active_object
    mod = obj.modifiers.new("bore", "BOOLEAN")
    mod.operation = "DIFFERENCE"
    mod.solver = "EXACT"
    mod.use_self = True
    mod.use_hole_tolerant = True
    mod.object = cutter
    bpy.ops.object.select_all(action="DESELECT")
    apply_all(obj)
    bpy.data.objects.remove(cutter)


def bolt_positions(faces, count):
    """Countersunk mounting bolts on the largest faces, offset toward the base from centre."""
    big = sorted(faces, key=lambda f: -f[3])[:count]
    holes = []
    for c, n, verts, _ in big:
        low = min(verts, key=lambda v: v.z)
        p = c.lerp(low, 0.18)
        if not inside_inset(p, verts, n, 0.035):
            p = c
        holes.append((p, n, "bolt"))
    return holes


def tnut_grid(faces, spacing=0.085, inset=0.04, min_area=0.02):
    holes = []
    for c, n, verts, area in faces:
        if area < min_area:
            continue
        u = (verts[1] - verts[0]).normalized()
        v = n.cross(u).normalized()
        span = max((vv - c).length for vv in verts)
        k = int(span / spacing) + 1
        for i in range(-k, k + 1):
            for j in range(-k, k + 1):
                p = c + u * (i * spacing + spacing * 0.5 * (j % 2)) + v * (j * spacing * 0.87)
                if inside_inset(p, verts, n, inset):
                    holes.append((p, n, "tnut"))
    return holes


def displace(obj, strength, scale, texture_type="CLOUDS", smooth_face_normal=None, detail=2):
    """Noise displacement faded to zero at the base so the mount stays flat.
    smooth_face_normal: vertices whose normal matches it stay undisplaced (dual-tex)."""
    me = obj.data
    vg = obj.vertex_groups.new(name="disp")
    top = max(v.co.z for v in me.vertices)
    for v in me.vertices:
        w = min(1.0, v.co.z / (0.035 + 1e-6))
        if smooth_face_normal is not None and v.normal.dot(smooth_face_normal) > 0.93:
            w = 0.0
        vg.add([v.index], max(0.0, w), "REPLACE")
    tex = bpy.data.textures.new("n", texture_type)
    if texture_type == "CLOUDS":
        tex.noise_scale = scale
        tex.noise_depth = detail
    elif texture_type == "VORONOI":
        tex.noise_scale = scale
        tex.distance_metric = "DISTANCE"
    mod = obj.modifiers.new("disp", "DISPLACE")
    mod.texture = tex
    mod.strength = strength
    mod.mid_level = 0.5
    mod.texture_coords = "GLOBAL"
    mod.vertex_group = "disp"
    apply_all(obj)
    obj.vertex_groups.clear()


def flatten_base(obj):
    for v in obj.data.vertices:
        if v.co.z < 0.004:
            v.co.z = 0.0


def fit(obj, size):
    """Rescale to the exact sizeMeters bbox, centre XY, base at z=0."""
    me = obj.data
    xs = [v.co.x for v in me.vertices]
    ys = [v.co.y for v in me.vertices]
    zs = [v.co.z for v in me.vertices]
    sx = size[0] / (max(xs) - min(xs))
    sy = size[1] / (max(ys) - min(ys))
    sz = size[2] / (max(zs) - min(zs))
    cx, cy, z0 = (max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2, min(zs)
    for v in me.vertices:
        v.co = Vector(((v.co.x - cx) * sx, (v.co.y - cy) * sy, (v.co.z - z0) * sz))


def cap_faces(obj, limit=7800):
    n = len(obj.data.polygons)
    if n > limit:
        mod = obj.modifiers.new("dec", "DECIMATE")
        mod.ratio = limit / n
        apply_all(obj)


def triangulate_and_clean(obj):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0003)
    # keep only the largest connected piece: booleans and remesh leave crumbs
    bm.faces.index_update()
    seen, parts = set(), []
    for f in bm.faces:
        if f.index in seen:
            continue
        stack, part = [f], []
        seen.add(f.index)
        while stack:
            cur = stack.pop()
            part.append(cur)
            for e in cur.edges:
                for g in e.link_faces:
                    if g.index not in seen:
                        seen.add(g.index)
                        stack.append(g)
        parts.append(part)
    bm.faces.index_update()
    parts.sort(key=len, reverse=True)
    crumbs = [f for part in parts[1:] for f in part]
    if crumbs:
        bmesh.ops.delete(bm, geom=crumbs, context="FACES")
    loose = [v for v in bm.verts if not v.link_faces]
    if loose:
        bmesh.ops.delete(bm, geom=loose, context="VERTS")
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(obj.data)
    bm.free()


def shade(obj, auto_angle):
    mesh = obj.data
    for p in mesh.polygons:
        p.use_smooth = True
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.shade_auto_smooth(angle=math.radians(auto_angle))
    apply_all(obj)
    wn = obj.modifiers.new("wn", "WEIGHTED_NORMAL")
    wn.keep_sharp = True
    wn.mode = "FACE_AREA"
    wn.weight = 100
    apply_all(obj)


def mark_upper_edges(obj, min_angle=25):
    """Bevel weight on every edge except the wall-flush base perimeter."""
    me = obj.data
    attr = me.attributes.get("bevel_weight_edge") or me.attributes.new("bevel_weight_edge", "FLOAT", "EDGE")
    bm = bmesh.new()
    bm.from_mesh(me)
    weights = []
    for e in bm.edges:
        on_base = all(v.co.z < 1e-4 for v in e.verts)
        sharp = e.calc_face_angle(0) > math.radians(min_angle)
        weights.append(0.0 if on_base or not sharp else 1.0)
    bm.free()
    for i, w in enumerate(weights):
        attr.data[i].value = w


def style_a(name, size):
    obj = hull_object(name, base_points(name), size)
    faces = face_planes(obj)
    mark_upper_edges(obj)
    mod = obj.modifiers.new("bev", "BEVEL")
    mod.width = 0.015
    mod.segments = 3
    mod.limit_method = "WEIGHT"
    mod.use_clamp_overlap = True
    apply_all(obj)
    bolts = bolt_positions(faces, 2 if max(size[:2]) > 0.7 else 1)
    tnuts = [h for h in tnut_grid(faces) if all((h[0] - b[0]).length > 0.05 for b in bolts)]
    bore(obj, bolts + tnuts)
    return obj, 30


def style_b(name, size):
    rng = random.Random(name)
    pts = [(x + rng.uniform(-0.04, 0.04), y + rng.uniform(-0.04, 0.04), z * rng.uniform(0.92, 1.0) if z else 0) for x, y, z in base_points(name)]
    obj = hull_object(name, pts, size)
    faces = face_planes(obj)
    smooth = max(faces, key=lambda f: f[3])[1]
    mod = obj.modifiers.new("bev", "BEVEL")
    mark_upper_edges(obj, 10)
    mod.width = 0.035
    mod.segments = 6
    mod.limit_method = "WEIGHT"
    mod.use_clamp_overlap = True
    mod.profile = 0.6
    apply_all(obj)
    rem = obj.modifiers.new("rem", "REMESH")
    rem.mode = "VOXEL"
    rem.voxel_size = 0.0075
    apply_all(obj)
    flatten_base(obj)
    displace(obj, 0.0022, 0.011, "CLOUDS", smooth_face_normal=smooth, detail=1)
    bore(obj, bolt_positions(faces, 2 if max(size[:2]) > 0.7 else 1))
    return obj, 35


def style_c(name, size):
    rng = random.Random("macro" + name)
    obj = hull_object(name, macro_points(name, rng), size)
    faces = face_planes(obj)
    mod = obj.modifiers.new("bev", "BEVEL")
    mod.width = 0.02
    mod.segments = 2
    mod.limit_method = "ANGLE"
    mod.angle_limit = math.radians(25)
    apply_all(obj)
    rem = obj.modifiers.new("rem", "REMESH")
    rem.mode = "VOXEL"
    rem.voxel_size = 0.01
    apply_all(obj)
    flatten_base(obj)
    displace(obj, 0.05, 0.16, "CLOUDS", detail=1)
    displace(obj, 0.014, 0.05, "CLOUDS", detail=2)
    sm = obj.modifiers.new("sm", "SMOOTH")
    sm.factor = 0.6
    sm.iterations = 6
    apply_all(obj)
    flatten_base(obj)
    cap_faces(obj, 7000)
    bore(obj, bolt_positions(faces, 3 if max(size[:2]) > 0.7 else 2))
    return obj, 40


def build_family(style, out, prefix):
    out.mkdir(parents=True, exist_ok=True)
    build = {"A": style_a, "B": style_b, "C": style_c}[style]
    report = []
    for name, size in SIZES.items():
        reset()
        obj, angle = build(name, size)
        flatten_base(obj)
        triangulate_and_clean(obj)
        cap_faces(obj, 7800)
        flatten_base(obj)
        fit(obj, size)
        shade(obj, angle)
        bpy.ops.object.select_all(action="DESELECT")
        obj.select_set(True)
        variant = prefix + name.removeprefix("vol_")
        path = out / f"{variant}.glb"
        # export_normals: without a NORMAL attribute hemisphere light renders the volume black
        bpy.ops.export_scene.gltf(filepath=str(path), export_format="GLB", export_yup=False,
                                  use_selection=True, export_normals=True)
        report.append({
            "variant": variant,
            "path": f"/models/holds/volume/{variant}.glb",
            "pack": "crimp-studio",
            "faces": len(obj.data.polygons),
            "sizeMeters": list(size),
            "fileBytes": path.stat().st_size,
        })
    return report


# ---- Mounting and collision data (ADR-018) ----
#
# Measured on the shipped GLBs rather than on a rebuild: a rebuild in another
# Blender version can differ from the file, and the bevel does not keep a shape's
# facets where its hull put them. At acute base corners it pushes the mesh out by
# up to a few centimetres, and fit() then scales the whole volume back into its
# box, so the flat parts end up a little inside the planes they were cut from.

ROUND = 5
# Per family: a triangle within the angle of a facet's direction can belong to its
# flat part, and the flat part is the band of them within the depth of the most
# common height. Plywood's flat parts are exactly flat, its 3-segment bevel turns
# at least 8 degrees per step (25 over 3), and fit() tilts a facet off the
# direction it was cut along by a few degrees. Fibre's surface noise (2.2mm
# strength over 11mm) tilts its small triangles by up to about 11 degrees and
# spreads them over about 2.2mm.
FACET_CONE_DEG = {"A": 6.0, "B": 20.0}
FACET_BAND = {"A": 0.0015, "B": 0.003}
# Smaller flat parts are a sliver the bevel left, not somewhere a hold can go
FACET_MIN_AREA = 0.002
# A hold's footprint stays this far inside the flat part's outline: the least
# that leaves the bevel's first shallow steps out, tried in turn
FACET_MARGINS = (0.005, 0.01, 0.015, 0.02, 0.03, 0.04)
# Share of a facet the model must fill at its plane: bolt and T-nut bores are holes in it.
# The app's test checks 0.8 on its own sample grid; the extra covers where the grids differ
FACET_SUPPORT = 0.85
# Height windows the flat part's plane is fitted through, widest first, before the family's depth
FACET_FIT_WINDOWS = (0.02, 0.008)
# Once fitted the plane carries no tilt, so Plywood can tell apart neighbouring facets
# less than the first cone apart; Fibre's noise still needs the wide one
FACET_FIT_CONE_DEG = {"A": 3.0, "B": 20.0}
HULL_TOLERANCE = 0.004
HULL_MAX_FACES = 64


def glb_mesh(path):
    """Positions and triangles exactly as stored in the GLB, which is what the app reads."""
    import numpy as np
    import struct
    data = Path(path).read_bytes()
    json_len = struct.unpack_from("<I", data, 12)[0]
    doc = json.loads(data[20:20 + json_len])
    bin_start = 20 + json_len + 8
    primitive = doc["meshes"][0]["primitives"][0]

    def read(accessor_index, dtype, width):
        accessor = doc["accessors"][accessor_index]
        view = doc["bufferViews"][accessor["bufferView"]]
        offset = bin_start + view.get("byteOffset", 0) + accessor.get("byteOffset", 0)
        values = np.frombuffer(data, dtype=dtype, count=accessor["count"] * width, offset=offset)
        return values.reshape(-1, width) if width > 1 else values

    positions = read(primitive["attributes"]["POSITION"], "<f4", 3).astype(float)
    index_type = {5121: "<u1", 5123: "<u2", 5125: "<u4"}[doc["accessors"][primitive["indices"]]["componentType"]]
    triangles = read(primitive["indices"], index_type, 1).astype(np.int64).reshape(-1, 3)
    return positions, triangles


def pre_bevel_directions(style, name, size):
    """The directions of the facets each volume was cut from, which say where to look for flat parts."""
    reset()
    if style == "C":
        points = macro_points(name, random.Random("macro" + name))
    elif style == "B":
        rng = random.Random(name)
        points = [(x + rng.uniform(-0.04, 0.04), y + rng.uniform(-0.04, 0.04), z * rng.uniform(0.92, 1.0) if z else 0)
                  for x, y, z in base_points(name)]
    else:
        points = base_points(name)
    obj = hull_object(name, points, size)
    return [normal.copy() for _c, normal, _v, _a in face_planes(obj)]


def convex_outline(points2):
    """Monotone chain: the convex outline of 2D points, counter-clockwise."""
    pts = sorted(set(points2))
    if len(pts) < 3:
        return pts

    def cross(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])

    lower, upper = [], []
    for p in pts:
        while len(lower) >= 2 and cross(lower[-2], lower[-1], p) <= 0:
            lower.pop()
        lower.append(p)
    for p in reversed(pts):
        while len(upper) >= 2 and cross(upper[-2], upper[-1], p) <= 0:
            upper.pop()
        upper.append(p)
    return lower[:-1] + upper[:-1]


def inset_outline(outline, margin):
    """Moves every edge of a counter-clockwise convex outline inward; None when it collapses."""
    import numpy as np
    pts = np.array(outline)
    n = len(pts)
    lines = []
    for i in range(n):
        a, b = pts[i], pts[(i + 1) % n]
        d = (b - a) / np.linalg.norm(b - a)
        inward = np.array([-d[1], d[0]])
        lines.append((a + inward * margin, d))
    out = []
    for i in range(n):
        (p0, d0), (p1, d1) = lines[i - 1], lines[i]
        denom = d0[0] * d1[1] - d0[1] * d1[0]
        if abs(denom) < 1e-12:
            out.append(p1)
            continue
        t = ((p1 - p0)[0] * d1[1] - (p1 - p0)[1] * d1[0]) / denom
        out.append(p0 + d0 * t)
    out = np.array(out)
    if outline_area(out) <= 0:
        return None
    # A margin wider than the outline turns it inside out: every inset corner must stay inside
    for i in range(n):
        a, d = lines[i]
        if ((out - a) @ np.array([-d[1], d[0]]) < -1e-9).any():
            return None
    return out


def outline_area(pts):
    """Signed area of a 2D outline, positive counter-clockwise."""
    import numpy as np
    x, y = pts[:, 0], pts[:, 1]
    return 0.5 * float((x * np.roll(y, -1) - np.roll(x, -1) * y).sum())


def facet_records(style, directions, positions, triangles):
    """Each facet's flat part, measured on the model: where a hold can sit flush.

    Triangles facing about the way a facet was cut, in the height band holding the
    most area, with all three corners within the family's depth of the plane fitted
    through them, make the flat part: that leaves out most of the bevel and any
    other face pointing the same way. Its outline is their convex outline, inset by
    the least of FACET_MARGINS at which the model fills FACET_SUPPORT of it at the
    plane. The plane sits at the band's typical height, raised to the highest point
    of the model over the outline, which is where a hold rests (on the high points
    of Fibre's noise). A facet no margin makes flush is left out: what the bevel
    left of it cannot carry a hold.
    """
    import numpy as np
    corners = positions[triangles]
    cross = np.cross(corners[:, 1] - corners[:, 0], corners[:, 2] - corners[:, 0])
    double_area = np.linalg.norm(cross, axis=1)
    usable = double_area > 1e-12
    normals = np.zeros_like(cross)
    normals[usable] = cross[usable] / double_area[usable, None]
    areas = double_area / 2
    centroids = corners.mean(axis=1)
    cone = math.cos(math.radians(FACET_CONE_DEG[style]))
    fit_cone = math.cos(math.radians(FACET_FIT_CONE_DEG[style]))
    depth = FACET_BAND[style]

    records = []
    for index, direction in enumerate(directions):
        d = np.array(tuple(direction))
        d = d / np.linalg.norm(d)
        candidates = np.flatnonzero(usable & (normals @ d > cone) & (centroids[:, 2] > 0.002))
        if len(candidates) == 0:
            continue

        # fit() tilts the flat part a few degrees off the direction it was cut along,
        # and across a 40cm facet a few degrees is centimetres of height. So the plane
        # is fitted, not read along the cut: the band with the most area in a wide
        # window first, then a plane through it, narrowed and refitted down to depth
        heights = centroids[candidates] @ d
        band = candidates[densest_window(heights, areas[candidates], FACET_FIT_WINDOWS[0])]
        normal, offset = d, 0.0
        for width in FACET_FIT_WINDOWS[1:] + (depth,):
            normal, offset = fitted_plane(style, normals[band], centroids[band], areas[band], normal)
            facing = np.flatnonzero(usable & (normals @ normal > fit_cone) & (centroids[:, 2] > 0.002))
            band = facing[np.abs(centroids[facing] @ normal - offset) <= width / 2]
            if len(band) < 3:
                break
        corner_offsets = corners[band] @ normal - offset
        band = band[(np.abs(corner_offsets) <= depth).all(axis=1)]
        if areas[band].sum() < FACET_MIN_AREA:
            continue

        u = np.cross(normal, [0.0, 0.0, 1.0] if abs(normal[2]) < 0.9 else [1.0, 0.0, 0.0])
        u /= np.linalg.norm(u)
        w = np.cross(normal, u)
        flat = lambda pts: np.stack([pts @ u, pts @ w], axis=-1)

        outline = convex_outline([tuple(p) for p in flat(positions[np.unique(triangles[band])])])
        if len(outline) < 3:
            continue

        # The height most of the band's area sits at; Plywood's flat triangles are large
        # with corners only on their edges, so a vertex inside the outline (Fibre's noise
        # peaks) can only raise it to where a hold would really rest
        band_heights = centroids[band] @ normal
        by_height = np.argsort(band_heights)
        half = np.searchsorted(np.cumsum(areas[band][by_height]), areas[band].sum() / 2)
        median_height = float(band_heights[by_height[half]])

        seat = None
        for margin in FACET_MARGINS:
            inset = inset_outline(outline, margin)
            if inset is None or outline_area(inset) < FACET_MIN_AREA:
                break
            plane = median_height
            over = inside_outline(flat(positions), inset)
            if over.any():
                plane = max(plane, float((positions[over] @ normal).max()))
            if flush_share(inset, plane, normal, flat, positions, triangles, depth) >= FACET_SUPPORT:
                seat = inset, plane
                break
        if seat is None:
            continue

        inset, plane = seat
        polygon = [normal * plane + u * x + w * y for x, y in inset]
        if any(same_face(earlier, normal, polygon) for earlier in records):
            continue
        records.append({
            "index": index,
            "normal": [round(float(x), ROUND) for x in normal],
            "polygon": [[round(float(x), ROUND) for x in p] for p in polygon],
            "areaM2": round(outline_area(inset), ROUND),
        })
    return records


# Two cut directions can settle on one flat part: Fibre's jitter moves neighbouring
# cuts within a few degrees of each other, and fit() then finds the same band for both
SAME_FACE_DEG = 5.0
SAME_FACE_GAP = 0.005


def same_face(earlier, normal, polygon):
    """Whether a facet just measured is one already listed: the same plane, and one's middle on the other.

    The first keeps its number, so a hold saved on it stays put; a hold saved on the
    second is moved onto the first when a wall loads (ADR-019).
    """
    import numpy as np
    first_normal = np.array(earlier["normal"])
    if float(first_normal @ normal) < math.cos(math.radians(SAME_FACE_DEG)):
        return False
    first = np.array(earlier["polygon"])
    second = np.array(polygon)
    if abs(float(first.mean(axis=0) @ first_normal - second.mean(axis=0) @ first_normal)) > SAME_FACE_GAP:
        return False
    return on_polygon(first, first_normal, second.mean(axis=0)) or on_polygon(second, normal, first.mean(axis=0))


def on_polygon(polygon, normal, point):
    """Whether a point near a convex polygon's plane lies within its outline."""
    import numpy as np
    signs = [np.sign(np.cross(polygon[(i + 1) % len(polygon)] - a, point - a) @ normal) for i, a in enumerate(polygon)]
    return all(sign >= 0 for sign in signs) or all(sign <= 0 for sign in signs)


def flush_share(outline, plane, normal, flat, positions, triangles, depth, spacing=0.004):
    """Share of a facet's outline where the model's top surface lies within depth of the plane.

    Sampled on a grid: at each point, the highest triangle over it is the surface a
    hold would rest on there. Bores are holes, so their points find a deeper surface.
    """
    import numpy as np
    lo, hi = outline.min(axis=0), outline.max(axis=0)
    gx, gy = np.meshgrid(np.arange(lo[0], hi[0], spacing), np.arange(lo[1], hi[1], spacing))
    samples = np.stack([gx.ravel(), gy.ravel()], axis=1)
    samples = samples[inside_outline(samples, outline)]
    if len(samples) == 0:
        return 0.0

    corners = positions[triangles]
    flat_corners = flat(corners)
    heights = corners @ normal
    reach = heights.max(axis=1)
    # Only triangles that reach the plane's neighbourhood can be the top surface there
    near = reach >= plane - 2 * depth - 0.01
    flat_corners, heights = flat_corners[near], heights[near]

    a, b, c = flat_corners[:, 0], flat_corners[:, 1], flat_corners[:, 2]
    v0, v1 = b - a, c - a
    denom = v0[:, 0] * v1[:, 1] - v1[:, 0] * v0[:, 1]
    ok = np.abs(denom) > 1e-14
    a, v0, v1, denom, heights = a[ok], v0[ok], v1[ok], denom[ok], heights[ok]

    top = np.full(len(samples), -np.inf)
    for start in range(0, len(samples), 256):
        chunk = samples[start:start + 256]
        r = chunk[:, None, :] - a[None, :, :]
        s1 = (r[..., 0] * v1[None, :, 1] - v1[None, :, 0] * r[..., 1]) / denom[None, :]
        s2 = (v0[None, :, 0] * r[..., 1] - r[..., 0] * v0[None, :, 1]) / denom[None, :]
        covered = (s1 >= -1e-9) & (s2 >= -1e-9) & (s1 + s2 <= 1 + 1e-9)
        h = heights[None, :, 0] + s1 * (heights[None, :, 1] - heights[None, :, 0]) + s2 * (heights[None, :, 2] - heights[None, :, 0])
        top[start:start + 256] = np.where(covered, h, -np.inf).max(axis=1)
    return float((plane - top <= depth).mean())


def densest_window(values, weights, width):
    """Indices of the values in the window of the given width that holds the most weight."""
    import numpy as np
    order = np.argsort(values)
    sorted_values, running = values[order], np.cumsum(weights[order])
    upper = np.searchsorted(sorted_values, sorted_values + width, side="right") - 1
    held = running[upper] - np.concatenate(([0.0], running))[:len(order)]
    start = int(held.argmax())
    return order[start:upper[start] + 1]


def fitted_plane(style, triangle_normals, centres, weights, facing):
    """The plane of a set of triangles, at their area-weighted mean height.

    Plywood: their area-weighted mean normal. Its flat parts are exact, and often
    two or three large triangles whose centres are too few to fix a plane.
    Fibre: the least-squares plane through their centres. Its noise tilts each
    small triangle, and the bevel's first steps lean the mean of their normals,
    while the remesh spreads hundreds of centres over every flat part.
    """
    import numpy as np
    centre = (centres * weights[:, None]).sum(axis=0) / weights.sum()
    if style == "A":
        normal = (triangle_normals * weights[:, None]).sum(axis=0)
        normal /= np.linalg.norm(normal)
    else:
        spread = centres - centre
        _, vectors = np.linalg.eigh((spread * weights[:, None]).T @ spread)
        normal = vectors[:, 0] if vectors[:, 0] @ facing >= 0 else -vectors[:, 0]
    return normal, float(centre @ normal)


def inside_outline(points2, outline):
    """Which 2D points lie inside a counter-clockwise convex outline."""
    import numpy as np
    inside = np.ones(len(points2), dtype=bool)
    for i in range(len(outline)):
        a, b = outline[i], outline[(i + 1) % len(outline)]
        inside &= (b[0] - a[0]) * (points2[:, 1] - a[1]) - (b[1] - a[1]) * (points2[:, 0] - a[0]) >= 0
    return inside


def exact_hull_planes(pts):
    """The convex hull of the points as (unit normals, offsets), one row per face.

    A sliver face's normal comes out a little off, and the plane through its own
    corners then cuts into the points. Each offset is the points' real reach along
    the normal instead, so every plane touches the points and none cuts them.
    """
    import numpy as np
    bm = bmesh.new()
    for p in pts:
        bm.verts.new(tuple(p))
    bmesh.ops.convex_hull(bm, input=bm.verts)
    bm.normal_update()
    normals = np.array([tuple(f.normal) for f in bm.faces if f.calc_area() > 1e-9])
    bm.free()
    return normals, (pts @ normals.T).max(axis=0)


def envelope_hull(directions, pts):
    """A small convex polyhedron that contains every point.

    The exact hull of a bevelled, remeshed volume has hundreds of faces, and the
    collision test pays for every face and edge direction. The facet directions
    the volume was cut from, plus its base, each pushed out to the farthest point
    along it, give back roughly the shape it was cut from. A sharp corner rounded
    off leaves the most air, so the corner that stands furthest out is cut by the
    exact hull's plane it crosses most, until none stands out by more than
    HULL_TOLERANCE or the hull has HULL_MAX_FACES faces. Every plane holds all the
    points, so the result stays outside the volume however many are added.
    """
    import numpy as np
    exact_n, exact_d = exact_hull_planes(pts)
    plane_n, plane_d = [], []

    def add(n):
        n = np.asarray(n, dtype=float)
        n = n / np.linalg.norm(n)
        if any(n @ m > 1 - 1e-6 for m in plane_n):
            return False
        plane_n.append(n)
        plane_d.append(float((pts @ n).max()))
        return True

    for direction in list(directions) + [(0.0, 0.0, -1.0)]:
        add(tuple(direction))

    while True:
        corners = plane_corners(np.array(plane_n), np.array(plane_d))
        stand_out = corners @ exact_n.T - exact_d
        if stand_out.max() <= HULL_TOLERANCE or len(plane_n) >= HULL_MAX_FACES:
            break
        # A plane already in the set cannot cut further; stop rather than spin
        if not add(exact_n[np.unravel_index(stand_out.argmax(), stand_out.shape)[1]]):
            break

    overshoot = float((corners @ exact_n.T - exact_d).max())
    return polyhedron_record(np.array(plane_n), np.array(plane_d), corners), overshoot


def plane_corners(normals, offsets):
    """Every corner of the polyhedron the planes bound: triples of planes that meet inside all the others."""
    import numpy as np
    from itertools import combinations
    triples = np.array(list(combinations(range(len(normals)), 3)))
    n1, n2, n3 = (normals[triples[:, i]] for i in range(3))
    d1, d2, d3 = (offsets[triples[:, i]][:, None] for i in range(3))
    # Cramer's rule by cross products: thousands of 3x3 systems without a solver call each
    c23, c31, c12 = np.cross(n2, n3), np.cross(n3, n1), np.cross(n1, n2)
    det = (n1 * c23).sum(axis=1)
    keep = np.abs(det) > 1e-9
    x = (c23 * d1 + c31 * d2 + c12 * d3)[keep] / det[keep][:, None]
    x = x[(x @ normals.T - offsets <= 1e-7).all(axis=1)]
    # Planes that nearly meet in one point give the same corner many times; a micron grid merges them
    _, first = np.unique(np.round(x / 1e-6).astype(np.int64), axis=0, return_index=True)
    return x[np.sort(first)]


def polyhedron_record(normals, offsets, corners):
    """Corners and, per plane that carries a face, its corners in order around it."""
    import numpy as np
    faces = []
    for n, d in zip(normals, offsets):
        on = [int(i) for i in np.flatnonzero(np.abs(corners @ n - d) < 1e-6)]
        if len(on) < 3:
            continue
        c = corners[on].mean(axis=0)
        u = corners[on[0]] - c
        u = u / np.linalg.norm(u)
        w = np.cross(n, u)
        on.sort(key=lambda i: math.atan2((corners[i] - c) @ w, (corners[i] - c) @ u))
        faces.append(on)
    return {
        "vertices": [[round(float(x), ROUND) for x in v] for v in corners],
        "faces": faces,
    }


def build_data(entries):
    by_variant = {entry["variant"]: entry for entry in entries}
    for style, prefix in FAMILY_PREFIX.items():
        for name, size in SIZES.items():
            variant = prefix + name.removeprefix("vol_")
            entry = by_variant[variant]
            positions, triangles = glb_mesh(APP_DIR / f"{variant}.glb")
            directions = pre_bevel_directions(style, name, size)
            entry["facets"] = facet_records(style, directions, positions, triangles) if style != "C" else []
            entry["hull"], overshoot = envelope_hull(directions, positions)
            print("DATA", variant, len(entry["facets"]), "facets",
                  round(sum(f["areaM2"] for f in entry["facets"]) * 1e4), "cm2",
                  len(entry["hull"]["faces"]), "hull faces", f"overshoot {overshoot * 1000:.1f}mm", flush=True)
    return entries


def write_volumes(report):
    """One variant per line: the hull and facet arrays would otherwise run to thousands of lines."""
    VOLUMES_JSON.write_text("[\n" + ",\n".join(json.dumps(entry) for entry in report) + "\n]\n")


args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
if args == ["data"]:
    report = build_data(json.loads(VOLUMES_JSON.read_text()))
    write_volumes(report)
elif args:
    style, out = args[0], Path(args[1])
    report = build_family(style, out, "vol_")
    (out / "report.json").write_text(json.dumps(report, indent=1))
else:
    report = [entry for style, prefix in FAMILY_PREFIX.items() for entry in build_family(style, APP_DIR, prefix)]
    write_volumes(report)
print("REPORT", json.dumps(report))
