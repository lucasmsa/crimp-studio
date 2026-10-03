"""Volume families: the same six shapes in three looks (ADR-015).

  Blender --background --python gen.py              # all families into the app
  Blender --background --python gen.py -- A <outdir> # one family, for a look check

A is Plywood (keeps the original variant ids, so saved walls need no migration),
B is Fibreglass (vol_glass_*), C is Macro (vol_macro_*). Every shape is fitted to
the same bounding box in every family, so switching family never moves a footprint.
Writing into the app also rewrites ../volumes.json; run convert.py --codegen-only after.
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


args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
if args:
    style, out = args[0], Path(args[1])
    report = build_family(style, out, "vol_")
    (out / "report.json").write_text(json.dumps(report, indent=1))
else:
    report = [entry for style, prefix in FAMILY_PREFIX.items() for entry in build_family(style, APP_DIR, prefix)]
    VOLUMES_JSON.write_text(json.dumps(report, indent=2) + "\n")
print("REPORT", json.dumps(report))
