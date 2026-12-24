"""Render one contact image per .glb, to check silhouettes without starting the game.

    blender --background --factory-startup --python scripts/blender/preview.py -- OUT_DIR [name,name]
"""

import math
import os
import sys

import bpy
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:]
out = os.path.abspath(args[0])
here = os.path.dirname(os.path.abspath(__file__))
assets = os.path.normpath(os.path.join(here, "..", "..", "public", "assets"))
names = args[1].split(",") if len(args) > 1 else [f[:-4] for f in sorted(os.listdir(assets)) if f.endswith(".glb")]
os.makedirs(out, exist_ok=True)

for name in names:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(assets, name + ".glb"))
    objs = [o for o in bpy.data.objects if o.type == "MESH"]
    if name == "blades":
        for i, o in enumerate(o for o in objs if o.name.startswith("blade_")):
            o.location.x += (i - 1) * 0.45
    if name == "arena_diorama":
        objs = [o for o in objs if o.name != "pond"]
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ Vector(c) for o in objs for c in o.bound_box]
    lo = Vector(min(p[i] for p in pts) for i in range(3))
    hi = Vector(max(p[i] for p in pts) for i in range(3))
    mid, size = (lo + hi) / 2, (hi - lo).length

    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    shading = scene.display.shading
    shading.light, shading.color_type = "STUDIO", "VERTEX"
    shading.show_cavity = True
    shading.show_shadows = False
    shading.background_type = "VIEWPORT"
    shading.background_color = (0.62, 0.60, 0.56)
    scene.view_settings.view_transform = "Standard"
    scene.render.resolution_x, scene.render.resolution_y = 700, 900
    if name == "arena_diorama":
        scene.render.resolution_x = 1400
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.data.lens = 60
    cam.data.clip_end = 500
    views = ((-28, 8), (150, 12)) if name != "arena_diorama" else ((0, 26), (150, 14))
    for i, (yaw, pitch) in enumerate(views):
        d = size * (1.75 if name != "arena_diorama" else 0.95)
        y, p = math.radians(yaw), math.radians(pitch)
        cam.location = mid + Vector((math.sin(y) * math.cos(p), -math.cos(y) * math.cos(p), math.sin(p))) * d
        cam.rotation_euler = (mid - cam.location).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = os.path.join(out, f"{name}_{i}.png")
        bpy.ops.render.render(write_still=True)
