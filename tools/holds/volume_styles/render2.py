import bpy, glob, math, sys
from mathutils import Vector
folder, out = sys.argv[-2], sys.argv[-1]
R = '/Users/lucasmoreira/Main/personal/crimp-studio/apps/web/public/models/holds/'
ORDER = ['vol_box','vol_rail_long','vol_ramp','vol_tetra_ridge','vol_tetra_squat','vol_tetra_tall']
def setup(w, h):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'BLENDER_WORKBENCH'
    s.display.shading.light = 'STUDIO'
    s.display.shading.show_cavity = True
    s.display.shading.cavity_type = 'BOTH'
    s.display.shading.show_object_outline = True
    s.render.resolution_x, s.render.resolution_y = w, h
    world = bpy.data.worlds.new('w'); world.color = (0.92, 0.92, 0.92); s.world = world
    return s
def imp(f):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f)
    return [o for o in bpy.data.objects if o not in before and o.type == 'MESH']
def cam(s, loc, rot, ortho=None, lens=50, target=None):
    c = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    s.collection.objects.link(c)
    if ortho: c.data.type = 'ORTHO'; c.data.ortho_scale = ortho
    else: c.data.lens = lens
    c.location = loc; c.rotation_euler = rot
    if target is not None:
        c.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Z').to_euler()
    s.camera = c
# lineup
s = setup(2400, 700)
files = [f'{folder}/{n}.glb' for n in ORDER] + [R + 'jug/ch1_xs.glb', sorted(glob.glob(R + 'sloper/*.glb'))[0]]
x = 0.0
for f in files:
    for o in imp(f):
        sc = 0.8 / max(o.dimensions) if '/holds/' in f else 1.0
        o.scale = (sc,) * 3
        o.location.x = x
        o.rotation_euler = (math.radians(60), 0, math.radians(25))
    x += 1.3
cam(s, ((x - 1.3) / 2, -10, 0.4), (math.radians(90), 0, 0), ortho=x + 0.2)
s.render.filepath = out + '_lineup.png'
bpy.ops.render.render(write_still=True)
# close-ups, 3/4 view, perspective
for n in ['vol_tetra_squat', 'vol_rail_long']:
    s = setup(1200, 1000)
    for o in imp(f'{folder}/{n}.glb'):
        o.rotation_euler = (math.radians(90), 0, 0)  # wall stands up: +Z protrusion faces -Y camera
        o.location = (0, 0, 0)
    d = 1.9 if n == 'vol_rail_long' else 1.1
    h = 0.1
    cam(s, (d * 0.7, -d, d * 0.45), (0, 0, 0), lens=50, target=(0, -h, 0))
    s.render.filepath = out + f'_{n}.png'
    bpy.ops.render.render(write_still=True)
