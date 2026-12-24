"""Small procedural modelling kit used by build_assets.py.

Everything is authored in rest space (Blender axes: Z up, characters face -Y, their left is +X)
and exported as glTF (Y up, characters face +Z). Colour lives in one linear vertex-colour layer
with ambient occlusion multiplied in, so the game needs only a handful of shared materials.
"""

import hashlib
import json
import math
import os
import random

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

MATERIALS = ("ink", "steel", "glow", "foliage")


def srgb(value):
    """'#RRGGBB' -> linear rgb tuple."""
    value = value.lstrip("#")
    out = []
    for i in (0, 2, 4):
        c = int(value[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return tuple(out)


def mix(a, b, t):
    t = max(0.0, min(1.0, t))
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def shade(c, k):
    return tuple(x * k for x in c)


def rot(deg_x=0, deg_y=0, deg_z=0, at=(0, 0, 0)):
    m = (
        Matrix.Rotation(math.radians(deg_z), 4, "Z")
        @ Matrix.Rotation(math.radians(deg_y), 4, "Y")
        @ Matrix.Rotation(math.radians(deg_x), 4, "X")
    )
    return Matrix.Translation(Vector(at)) @ m


class Builder:
    """Accumulates primitives for one node of the exported hierarchy."""

    def __init__(self):
        self.verts, self.faces, self.cols, self.mats = [], [], [], []

    def add(self, verts, faces, cols, mat="ink", m=None):
        base = len(self.verts)
        self.verts += [tuple(m @ Vector(v)) if m else tuple(v) for v in verts]
        self.cols += cols
        for f in faces:
            self.faces.append(tuple(base + i for i in f))
            self.mats.append(MATERIALS.index(mat))
        return self

    def loft(self, rings, seg=20, col=(0.5, 0.5, 0.5), mat="ink", pleat=(0, 0.0), arc=None,
             thick=0.0, caps=(True, True), ragged=0.0, seed=0, m=None):
        """Horizontal rings (z, rx, ry[, cx, cy]); angle 0 is the front (-Y).

        arc=(a, b) in degrees builds an open shell. ragged pulls the last ring up and down.
        """
        rnd = random.Random(seed)
        closed = arc is None
        cols_n = seg if closed else seg + 1
        a0, a1 = (0, 360) if closed else arc
        rag = [rnd.uniform(-1, 1) for _ in range(cols_n)]
        verts, vcol, faces = [], [], []

        def grid(inset):
            start = len(verts)
            for ri, ring in enumerate(rings):
                z, rx, ry = ring[:3]
                cx = ring[3] if len(ring) > 3 else 0.0
                cy = ring[4] if len(ring) > 4 else 0.0
                t = ri / max(1, len(rings) - 1)
                for i in range(cols_n):
                    th = math.radians(a0 + (a1 - a0) * i / seg)
                    fold = pleat[1] * math.sin(pleat[0] * th) * t if pleat[0] else 0.0
                    dz = rag[i] * ragged * max(0.0, (t - 0.55) / 0.45)
                    x = cx + (rx - inset + fold) * math.sin(th)
                    y = cy - (ry - inset + fold) * math.cos(th)
                    verts.append((x, y, z + dz))
                    if callable(col):
                        c = col(th, t, (x, y, z))
                    elif isinstance(col, list):
                        c = col[min(ri, len(col) - 1)]
                    else:
                        c = col
                    if fold:
                        c = shade(c, 1.0 + 0.45 * math.sin(pleat[0] * th) * t)
                    vcol.append(shade(c, 0.55) if inset else c)
            for ri in range(len(rings) - 1):
                for i in range(seg):
                    j = (i + 1) % cols_n
                    a, b = start + ri * cols_n + i, start + ri * cols_n + j
                    faces.append((a, b, b + cols_n, a + cols_n))
            return start

        outer = grid(0.0)
        last = (len(rings) - 1) * cols_n
        if thick:
            inner = grid(thick)
            for i in range(seg):
                j = (i + 1) % cols_n
                faces.append((outer + i, outer + j, inner + j, inner + i))
                faces.append((outer + last + i, outer + last + j, inner + last + j, inner + last + i))
            if not closed:
                for ri in range(len(rings) - 1):
                    for i in (0, seg):
                        a, b = ri * cols_n + i, (ri + 1) * cols_n + i
                        faces.append((outer + a, outer + b, inner + b, inner + a))
        elif closed:
            if caps[0]:
                faces.append(tuple(range(outer, outer + cols_n)))
            if caps[1]:
                faces.append(tuple(range(outer + last, outer + last + cols_n)))
        return self.add(verts, faces, vcol, mat, m)

    def tube(self, path, radii, seg=8, col=(0.5, 0.5, 0.5), mat="ink", squash=1.0, m=None):
        """Tube along a path. radii: number or one per point; squash flattens one axis."""
        pts = [Vector(p) for p in path]
        n = len(pts)
        if not isinstance(radii, (list, tuple)):
            radii = [radii] * n
        verts, vcol, faces = [], [], []
        tangent = (pts[1] - pts[0]).normalized()
        ref = Vector((0, 0, 1)) if abs(tangent.z) < 0.9 else Vector((0, 1, 0))
        side = tangent.cross(ref).normalized()
        for i, p in enumerate(pts):
            nxt = (pts[min(n - 1, i + 1)] - pts[max(0, i - 1)]).normalized()
            side = (side - nxt * side.dot(nxt)).normalized()
            up = nxt.cross(side)
            t = i / (n - 1)
            for k in range(seg):
                a = 2 * math.pi * k / seg
                verts.append(tuple(p + side * math.cos(a) * radii[i] + up * math.sin(a) * radii[i] * squash))
                vcol.append(col[min(i, len(col) - 1)] if isinstance(col, list)
                            else (col(a, t, p) if callable(col) else col))
        for i in range(n - 1):
            for k in range(seg):
                a, b = i * seg + k, i * seg + (k + 1) % seg
                faces.append((a, b, b + seg, a + seg))
        faces.append(tuple(range(seg)))
        faces.append(tuple(range((n - 1) * seg, n * seg)))
        return self.add(verts, faces, vcol, mat, m)

    def plate(self, poly, z0, z1, col, mat="ink", inset=0.0, m=None, top=None):
        """Extruded polygon (XY outline) with a chamfered upper edge."""
        n = len(poly)
        cx = sum(p[0] for p in poly) / n
        cy = sum(p[1] for p in poly) / n

        def pull(p):
            dx, dy = cx - p[0], cy - p[1]
            d = math.hypot(dx, dy) or 1.0
            return (p[0] + dx / d * inset, p[1] + dy / d * inset)

        verts = [(x, y, z0) for x, y in poly] + [(x, y, z1 - inset) for x, y in poly]
        cols = [shade(col, 0.6)] * n + [col] * n
        layers = 2
        if inset:
            verts += [(*pull(p), z1) for p in poly]
            cols += [top or shade(col, 1.12)] * n
            layers = 3
        faces = [tuple(range(n))]
        for l in range(layers - 1):
            for i in range(n):
                j = (i + 1) % n
                faces.append((l * n + i, l * n + j, (l + 1) * n + j, (l + 1) * n + i))
        faces.append(tuple(range((layers - 1) * n, layers * n)))
        return self.add(verts, faces, cols, mat, m)

    def box(self, center, size, col, mat="ink", inset=0.0, r=(0, 0, 0), m=None, top=None):
        hx, hy, hz = (s / 2 for s in size)
        local = rot(*r, at=center)
        return self.plate([(-hx, -hy), (hx, -hy), (hx, hy), (-hx, hy)], -hz, hz, col, mat, inset,
                          (m @ local) if m else local, top)

    def blade(self, sections, edge_col, body_col, mat="steel", m=None):
        """Sections (length z, edge y, spine y, half thickness): a diamond cross-section."""
        verts, cols, faces = [], [], []
        for z, edge, spine, half in sections:
            mid = edge + (spine - edge) * 0.42
            verts += [(0, edge, z), (half, mid, z), (half * 0.7, spine, z), (-half * 0.7, spine, z), (-half, mid, z)]
            cols += [edge_col, body_col, shade(body_col, 0.7), shade(body_col, 0.7), body_col]
        for i in range(len(sections) - 1):
            for k in range(5):
                a, b = i * 5 + k, i * 5 + (k + 1) % 5
                faces.append((a, b, b + 5, a + 5))
        faces.append((0, 1, 2, 3, 4))
        faces.append(tuple((len(sections) - 1) * 5 + k for k in range(5)))
        return self.add(verts, faces, cols, mat, m)

    def rock(self, center, radius, col, seed, squash=0.6, detail=2, rough=0.28):
        from mathutils import noise
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=detail, radius=1.0)
        off = Vector((seed * 3.7, seed * 1.3, seed * 7.1))
        verts, cols = [], []
        for v in bm.verts:
            n = noise.noise(v.co * 1.4 + off) + 0.5 * noise.noise(v.co * 3.1 + off)
            p = v.co * (1 + rough * n)
            verts.append((center[0] + p.x * radius, center[1] + p.y * radius, center[2] + p.z * radius * squash))
            cols.append(shade(col, 0.8 + 0.5 * max(0, v.co.z) + 0.25 * n))
        faces = [tuple(v.index for v in f.verts) for f in bm.faces]
        bm.free()
        return self.add(verts, faces, cols)


class Asset:
    """A node hierarchy that becomes one .glb file."""

    def __init__(self, name):
        self.name = name
        self.nodes = {}
        self.sockets = []
        self.root = self._object(name, None, (0, 0, 0), None)

    def _object(self, name, data, joint, parent):
        obj = bpy.data.objects.new(name, data)
        bpy.context.scene.collection.objects.link(obj)
        base = Vector((0, 0, 0))
        if parent:
            obj.parent = self.nodes[parent][0]
            base = self.nodes[parent][1]
        obj.location = Vector(joint) - base
        self.nodes[name] = (obj, Vector(joint))
        return obj

    def part(self, name, joint, parent, builder):
        """Mesh authored in rest space, pivoting around `joint`."""
        j = Vector(joint)
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata([tuple(Vector(v) - j) for v in builder.verts], [], builder.faces)
        for m in MATERIALS:
            mesh.materials.append(material(m))
        mesh.polygons.foreach_set("material_index", builder.mats)
        layer = mesh.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
        for i, c in enumerate(builder.cols):
            layer.data[i].color = (*(max(0.0, x) for x in c), 1.0)
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(mesh)
        bm.free()
        mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
        mesh.set_sharp_from_angle(angle=math.radians(38))
        drop_unused_materials(mesh)
        return self._object(name, mesh, joint, parent)

    def socket(self, name, joint, parent, rotation=(0, 0, 0)):
        obj = self._object(name, None, joint, parent)
        obj.empty_display_size = 0.1
        obj.rotation_euler = tuple(math.radians(a) for a in rotation)
        self.sockets.append(name)
        return obj

    def bake_ao(self, distance, rays=28, strength=0.85, skip=()):
        """Per-vertex ambient occlusion over the whole rest pose, multiplied into the colours."""
        meshes = [(o, j) for n, (o, j) in self.nodes.items() if o.type == "MESH" and n not in skip]
        verts, polys = [], []
        for obj, joint in meshes:
            base = len(verts)
            verts += [v.co + joint for v in obj.data.vertices]
            polys += [tuple(base + i for i in p.vertices) for p in obj.data.polygons]
        tree = BVHTree.FromPolygons(verts, polys)
        rnd = random.Random(7)
        dirs = []
        while len(dirs) < rays:
            d = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1)))
            if 0.05 < d.length <= 1:
                dirs.append(d.normalized())
        for obj, joint in meshes:
            mesh = obj.data
            glow = {i for p in mesh.polygons for i in p.vertices
                    if mesh.materials[p.material_index].name == "glow"}
            data = mesh.color_attributes["Col"].data
            for v in mesh.vertices:
                if v.index in glow:
                    continue
                origin = v.co + joint + v.normal * 0.006
                hit = total = 0.0
                for d in dirs:
                    w = d.dot(v.normal)
                    ray = d
                    if w < 0:
                        ray, w = -d, -w
                    total += w
                    found = tree.ray_cast(origin, ray, distance)
                    if found[0] is not None:
                        hit += w * (1 - found[3] / distance)
                k = 1 - strength * hit / total
                c = data[v.index].color
                data[v.index].color = (c[0] * k, c[1] * k, c[2] * k, 1.0)

    def export(self, folder):
        path = os.path.join(folder, f"{self.name}.glb")
        bpy.ops.object.select_all(action="DESELECT")
        for obj, _ in self.nodes.values():
            obj.select_set(True)
        options = dict(
            filepath=path, export_format="GLB", use_selection=True, export_yup=True, export_apply=False,
            export_animations=False, export_skins=False, export_morph=False, export_texcoords=False,
            export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_cameras=False,
            export_lights=False, export_extras=False,
        )
        known = bpy.ops.export_scene.gltf.get_rna_type().properties.keys()
        bpy.ops.export_scene.gltf(**{k: v for k, v in options.items() if k in known})
        return self.describe(path)

    def describe(self, path):
        lo, hi = Vector((1e9,) * 3), Vector((-1e9,) * 3)
        tris = verts = 0
        for obj, joint in self.nodes.values():
            if obj.type != "MESH":
                continue
            obj.data.calc_loop_triangles()
            tris += len(obj.data.loop_triangles)
            verts += len(obj.data.vertices)
            for v in obj.data.vertices:
                p = v.co + joint
                lo = Vector(map(min, lo, p))
                hi = Vector(map(max, hi, p))
        with open(path, "rb") as fh:
            data = fh.read()
        return {
            "file": os.path.basename(path),
            "bytes": len(data),
            "sha256": hashlib.sha256(data).hexdigest(),
            "triangles": tris,
            "vertices": verts,
            # glTF axes: x, up, forward
            "size": [round(hi.x - lo.x, 3), round(hi.z - lo.z, 3), round(hi.y - lo.y, 3)],
            "nodes": [n for n, (o, _) in self.nodes.items() if o.type == "MESH"],
            "sockets": self.sockets,
        }


def drop_unused_materials(mesh):
    used = sorted({p.material_index for p in mesh.polygons})
    remap = {old: new for new, old in enumerate(used)}
    names = [MATERIALS[i] for i in used]
    index = [remap[p.material_index] for p in mesh.polygons]
    mesh.materials.clear()
    for n in names:
        mesh.materials.append(material(n))
    mesh.polygons.foreach_set("material_index", index)


def material(name):
    mat = bpy.data.materials.get(name)
    if mat:
        return mat
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.use_backface_culling = False
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Roughness"].default_value = 0.35 if name == "steel" else 0.9
    bsdf.inputs["Metallic"].default_value = 0.8 if name == "steel" else 0.0
    if name == "glow":
        bsdf.inputs["Emission Color"].default_value = (*srgb("#FFB45E"), 1)
        bsdf.inputs["Emission Strength"].default_value = 1.0
    return mat


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def write_manifest(folder, entries, blender):
    path = os.path.join(folder, "manifest.json")
    with open(path, "w", encoding="utf-8", newline="\n") as fh:
        json.dump({"version": 1, "generator": f"scripts/blender/build_assets.py (Blender {blender})",
                   "assets": entries}, fh, indent=2, ensure_ascii=False)
        fh.write("\n")
    return path
