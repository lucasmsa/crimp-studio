import bpy, bmesh, sys, glob, math
for f in sorted(glob.glob(sys.argv[-1] + '/*.glb')):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=f)
    o = [o for o in bpy.data.objects if o.type == 'MESH'][0]
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    nm = sum(1 for e in bm.edges if not e.is_manifold)
    d = o.dimensions
    print('CHK', f.split('/')[-1], len(o.data.polygons), 'nonmanifold', nm, 'dims', [round(x,3) for x in d], 'minz', round(min(v.co.z for v in bm.verts),4))
