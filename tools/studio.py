"""What the drawings share: materials, shapes and a lit stage."""
import math
import os

import bpy
import numpy as np
from mathutils import Euler, Vector

# DRAFT=1 draws everything small and rough, in a tenth of the time.
DRAFT = bool(os.environ.get('DRAFT'))
SIZE = 256 if DRAFT else 384
FONTS = '/usr/share/fonts/opentype/inter'


def linear(hex_, a=1.0):
    c = [int(hex_[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    return (*[x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c], a)


# ---- materials ----
def material(name, **inputs):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']
    for k, v in inputs.items():
        p.inputs[k.replace('_', ' ')].default_value = v
    return m


def glass(color, rough=0.02, density=0.5, ior=1.42, lit=0.1):
    """Coloured glass: deeper where it is thick, a little lit from inside, and its shadow is coloured too."""
    m = material('glass', Base_Color=(1, 1, 1, 1), Transmission_Weight=1.0, Roughness=rough, IOR=ior)
    t = m.node_tree
    p, out = t.nodes['Principled BSDF'], t.nodes['Material Output']
    p.inputs['Emission Color'].default_value = linear(color)
    p.inputs['Emission Strength'].default_value = lit
    v = t.nodes.new('ShaderNodeVolumeAbsorption')
    v.inputs['Color'].default_value = linear(color)
    v.inputs['Density'].default_value = density * 6
    path, clear, mix = (t.nodes.new(k) for k in ('ShaderNodeLightPath', 'ShaderNodeBsdfTransparent', 'ShaderNodeMixShader'))
    clear.inputs[0].default_value = [0.35 + 0.65 * c for c in linear(color)[:3]] + [1]
    t.links.new(path.outputs['Is Shadow Ray'], mix.inputs[0])
    t.links.new(p.outputs[0], mix.inputs[1])
    t.links.new(clear.outputs[0], mix.inputs[2])
    t.links.new(mix.outputs[0], out.inputs['Surface'])
    t.links.new(v.outputs[0], out.inputs['Volume'])
    return m


def plastic(color, rough=0.32, coat=0.35):
    return material('plastic', Base_Color=linear(color), Roughness=rough, Coat_Weight=coat, Coat_Roughness=0.12)


def paper(color):
    return material('paper', Base_Color=linear(color), Roughness=0.75)


def metal(color='#e8eaee', rough=0.24, spun=False):
    m = material('metal', Base_Color=linear(color), Metallic=1.0, Roughness=rough, Anisotropic=0.85 if spun else 0.0)
    if spun:
        t = m.node_tree
        tangent = t.nodes.new('ShaderNodeTangent')
        tangent.direction_type, tangent.axis = 'RADIAL', 'Z'
        t.links.new(tangent.outputs[0], t.nodes['Principled BSDF'].inputs['Tangent'])
    return m


def glow(color, strength=4):
    return material('glow', Base_Color=(0, 0, 0, 1), Emission_Color=linear(color), Emission_Strength=strength)


def walnut():
    m = material('walnut', Roughness=0.38, Coat_Weight=0.35, Coat_Roughness=0.2)
    t = m.node_tree
    p = t.nodes['Principled BSDF']
    pos, stretch, grain, fine, ramp, mix, bump = (
        t.nodes.new('ShaderNode' + k) for k in ('NewGeometry', 'Mapping', 'TexNoise', 'TexNoise', 'ValToRGB', 'MixRGB', 'Bump')
    )
    stretch.inputs['Scale'].default_value = (0.55, 6.5, 1)
    grain.inputs['Scale'].default_value, grain.inputs['Detail'].default_value, grain.inputs['Distortion'].default_value = 1.5, 7, 1.1
    fine.inputs['Scale'].default_value, fine.inputs['Detail'].default_value = 16, 4
    e = ramp.color_ramp.elements
    e[0].position, e[0].color = 0.3, linear('#4a2a18')
    e[1].position, e[1].color = 0.72, linear('#a4683c')
    e.new(0.5).color = linear('#7a4526')
    mix.blend_type, mix.inputs[0].default_value = 'MULTIPLY', 0.35
    for a, b in (
        (pos.outputs['Position'], stretch.inputs['Vector']),
        (stretch.outputs[0], grain.inputs['Vector']),
        (stretch.outputs[0], fine.inputs['Vector']),
        (grain.outputs[0], ramp.inputs[0]),
        (ramp.outputs[0], mix.inputs[1]),
        (fine.outputs[0], mix.inputs[2]),
        (mix.outputs[0], p.inputs['Base Color']),
        (fine.outputs[0], bump.inputs['Height']),
        (bump.outputs[0], p.inputs['Normal']),
    ):
        t.links.new(a, b)
    bump.inputs['Strength'].default_value = 0.06
    return m


# ---- shapes: outlines in the plane of the tile, made thick, with soft edges ----
def rounded(w, h, r, cx=0, cy=0, n=12):
    pts = []
    for sx, sy, a in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for i in range(n + 1):
            t = math.radians(a + 90 * i / n)
            pts.append((cx + sx * (w / 2 - r) + r * math.cos(t), cy + sy * (h / 2 - r) + r * math.sin(t)))
    return pts


def circle(r, cx=0, cy=0, n=96):
    return [(cx + r * math.cos(2 * math.pi * i / n), cy + r * math.sin(2 * math.pi * i / n)) for i in range(n)]


def smooth(pts, times=3, closed=True):
    """Turns an outline into a flowing one."""
    for _ in range(times):
        out = []
        n = len(pts)
        for i in range(n if closed else n - 1):
            (ax, ay), (bx, by) = pts[i], pts[(i + 1) % n]
            out += [(ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25), (ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75)]
        pts = out if closed else [pts[0], *out, pts[-1]]
    return pts


def soft(pts, r=0.08, n=10):
    """Keeps an outline as it is and only rounds its corners."""
    out = []
    for i, p in enumerate(pts):
        a, p, b = (np.array(q, float) for q in (pts[i - 1], p, pts[(i + 1) % len(pts)]))
        k = min(r, np.linalg.norm(a - p) / 2.05, np.linalg.norm(b - p) / 2.05)
        s, e = p + (a - p) / np.linalg.norm(a - p) * k, p + (b - p) / np.linalg.norm(b - p) * k
        out += [tuple((1 - t) ** 2 * s + 2 * t * (1 - t) * p + t * t * e) for t in np.linspace(0, 1, n)]
    return out


def add(ob, mat, at=(0, 0, 0), turn=(0, 0, 0)):
    ob.data.materials.clear()
    ob.data.materials.append(mat)
    ob.location = at
    ob.rotation_euler = Euler([math.radians(a) for a in turn])
    if ob.name not in bpy.context.collection.objects:
        bpy.context.collection.objects.link(ob)
    return ob


def slab(outlines, mat, z=0, thick=0.12, edge=0.03, turn=(0, 0, 0), at=(0, 0)):
    c = bpy.data.curves.new('slab', 'CURVE')
    c.dimensions, c.fill_mode = '2D', 'BOTH'
    c.extrude, c.bevel_depth, c.bevel_resolution = thick / 2 - edge, edge, 6
    c.offset = -edge
    for pts in outlines if isinstance(outlines[0][0], tuple) else [outlines]:
        s = c.splines.new('POLY')
        s.points.add(len(pts) - 1)
        for p, (x, y) in zip(s.points, pts):
            p.co = (x, y, 0, 1)
        s.use_cyclic_u = True
    return add(bpy.data.objects.new('slab', c), mat, (*at, z + thick / 2), turn)


def tube(pts, r, mat, closed=False):
    c = bpy.data.curves.new('tube', 'CURVE')
    c.dimensions, c.bevel_depth, c.bevel_resolution, c.use_fill_caps = '3D', r, 10, True
    s = c.splines.new('POLY')
    s.points.add(len(pts) - 1)
    for p, xyz in zip(s.points, pts):
        p.co = (*xyz, 1)
    s.use_cyclic_u = closed
    return add(bpy.data.objects.new('tube', c), mat)


def ball(r, mat, at, squash=(1, 1, 1)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=96, ring_count=48, radius=r)
    ob = bpy.context.object
    bpy.ops.object.shade_smooth()
    ob.scale = squash
    return add(ob, mat, at)


def box(middle, size, mat, soft=0.01, turn=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1)
    ob = bpy.context.object
    ob.scale = size
    bpy.ops.object.transform_apply(scale=True)
    b = ob.modifiers.new('soft', 'BEVEL')
    b.width, b.segments = soft, 3
    return add(ob, mat, middle, turn)


def lathe(profile, mat, at=(0, 0, 0), n=96):
    """A shape turned around: `profile` is radius and height, from the bottom up."""
    points = [(r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n), z) for r, z in profile for i in range(n)]
    faces = [
        (k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(len(profile) - 1) for i in range(n)
    ]
    me = bpy.data.meshes.new('lathe')
    me.from_pydata(points, [], faces)
    me.shade_smooth()
    return add(bpy.data.objects.new('lathe', me), mat, at)


def lamp(kind, at, to, power, size, colour):
    data = bpy.data.lights.new('lamp', kind)
    data.energy, data.color = power, linear(colour)[:3]
    if kind == 'SUN':
        data.angle = size
    elif kind == 'AREA':
        data.size = size
    else:
        data.shadow_soft_size = size
    ob = bpy.data.objects.new('lamp', data)
    ob.location = at
    ob.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.collection.objects.link(ob)
    return ob


def words(text, size, mat, at, turn=(0, 0, 0), weight='SemiBold', align='CENTER', spacing=1.0):
    """Print, a hair thicker than the ink of a real one."""
    c = bpy.data.curves.new('words', 'FONT')
    c.body, c.size, c.extrude = text, size, 0.0012
    c.align_x, c.align_y, c.space_character = align, 'CENTER', spacing
    c.font = bpy.data.fonts.load(f'{FONTS}/InterDisplay-{weight}.otf', check_existing=True)
    return add(bpy.data.objects.new('words', c), mat, at, turn)


# ---- the stage ----
def stage(top, bottom):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.samples, s.cycles.use_denoising = (40 if DRAFT else 160), True
    s.cycles.max_bounces, s.cycles.transmission_bounces, s.cycles.transparent_max_bounces = 14, 14, 14
    s.cycles.caustics_reflective = False
    s.cycles.blur_glossy = 0.6
    s.render.resolution_x = s.render.resolution_y = SIZE
    s.view_settings.view_transform = 'Standard'
    s.render.threads_mode, s.render.threads = 'FIXED', int(os.environ.get('THREADS', 3))
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.lens, cam.data.sensor_width = 100, 36
    cam.location = (0, 0, 2 * 100 / 36)
    s.collection.objects.link(cam)
    s.camera = cam
    # The room the glass and metal reflect: bright above, dim below.
    w = bpy.data.worlds.new('room')
    s.world = w
    w.use_nodes = True
    t = w.node_tree
    ramp, sep, coord = (t.nodes.new(k) for k in ('ShaderNodeValToRGB', 'ShaderNodeSeparateXYZ', 'ShaderNodeTexCoord'))
    ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = (0.3, 0.32, 0.38, 1), (1, 1, 1, 1)
    scale = t.nodes.new('ShaderNodeMapRange')
    scale.inputs[1].default_value, scale.inputs[2].default_value = -1, 1
    t.links.new(coord.outputs['Generated'], sep.inputs[0])
    t.links.new(sep.outputs['Y'], scale.inputs[0])
    t.links.new(scale.outputs[0], ramp.inputs[0])
    t.links.new(ramp.outputs[0], t.nodes['Background'].inputs[0])
    t.nodes['Background'].inputs[1].default_value = 0.62
    for loc, size, power in (((-0.6, 2.6, 3.2), 1.6, 75), ((2.8, 0.6, 2.4), 1.0, 22), ((-2.8, -0.4, 2.0), 0.8, 14)):
        lamp = bpy.data.lights.new('lamp', 'AREA')
        lamp.energy, lamp.size = power, size
        ob = bpy.data.objects.new('lamp', lamp)
        ob.location = loc
        ob.rotation_euler = (-ob.location).to_track_quat('-Z', 'Y').to_euler()
        s.collection.objects.link(ob)
    # The tile: a sheet with a gradient that catches the shadows.
    bpy.ops.mesh.primitive_plane_add(size=5)
    m = material('tile', Roughness=0.55)
    t = m.node_tree
    pos, sep, scale, ramp = (
        t.nodes.new(k) for k in ('ShaderNodeNewGeometry', 'ShaderNodeSeparateXYZ', 'ShaderNodeMapRange', 'ShaderNodeValToRGB')
    )
    scale.inputs[1].default_value, scale.inputs[2].default_value = -1, 1
    ramp.color_ramp.elements[0].color, ramp.color_ramp.elements[1].color = linear(bottom), linear(top)
    t.links.new(pos.outputs['Position'], sep.inputs[0])
    t.links.new(sep.outputs['Y'], scale.inputs[0])
    t.links.new(scale.outputs[0], ramp.inputs[0])
    p = t.nodes['Principled BSDF']
    t.links.new(ramp.outputs[0], p.inputs['Base Color'])
    t.links.new(ramp.outputs[0], p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value = 0.34
    add(bpy.context.object, m)
