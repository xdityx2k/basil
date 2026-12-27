"""Draws paper toss in Blender: the room by day and by night, the bin, the fan and the paper.

pip install bpy pillow numpy, then: python tools/toss.py client/public/toss [room bin fan paper]
Places are the ones of client/src/pages/home/room.ts: metres, with x to the right, y away from you and z up. The room is seen by the same
eye as there, so a ball on the floor of the game is on the floor of the picture.
"""
import math
import os
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from PIL import Image
from scipy.spatial import ConvexHull

from studio import DRAFT, add, ball, box, circle, lamp, lathe, linear, material, metal, paper, plastic, slab, smooth, stage, tube

EYE, BACK, FOCAL, HORIZON = 1.42, 2.3, 1.32, 0.3
WALL, HALF = 6.4, 9.0
# The window is off to the left, where only its light is seen.
WINDOW = -6.2
BIN_HIGH, BIN_TOP, BIN_FOOT = 0.72, 0.35, 0.26
# How far down you look at the bin: its opening is this much less high than it is wide.
OPENING = 0.3
FRAMES = 24
COVERS = Path(__file__).parent.parent / 'client/public/covers'


def set_up(wide, high, samples, clear):
    stage('#ffffff', '#ffffff')
    s = bpy.context.scene
    for ob in [o for o in s.objects if o.type == 'MESH']:
        bpy.data.objects.remove(ob)
    s.render.film_transparent = clear
    by = 0.4 if DRAFT else 1
    s.render.resolution_x, s.render.resolution_y = round(wide * by), round(high * by)
    s.cycles.samples = 16 if DRAFT else samples
    s.view_settings.view_transform, s.view_settings.look = 'AgX', 'AgX - Medium High Contrast'
    s.view_settings.exposure = 0.35
    return s


def lamps_off(s):
    for ob in [o for o in s.objects if o.type == 'LIGHT']:
        bpy.data.objects.remove(ob)


def save(s, path, quality=88):
    s.render.filepath = f'/tmp/toss-{os.getpid()}.png'
    bpy.ops.render.render(write_still=True)
    im = Image.open(s.render.filepath)
    (im if s.render.film_transparent else im.convert('RGB')).save(path, quality=quality, method=6)


# ---- the room ----
def mixed(m, kinds):
    """The nodes that a material needs, ready to be linked."""
    return [m.node_tree.nodes.new('ShaderNode' + k) for k in kinds], m.node_tree.links.new, m.node_tree.nodes['Principled BSDF']


def oak(low='#b39471', high='#dcc7a6', rough=0.36):
    """Wood with its grain along x. Every piece has its own shade and its own grain."""
    m = material('oak', Roughness=rough, Coat_Weight=0.3, Coat_Roughness=0.22)
    (info, coord, shift, stretch, grain, fine, tone, mix, dark, bump), link, p = mixed(
        m, ['ObjectInfo', 'TexCoord', 'VectorMath', 'Mapping', 'TexNoise', 'TexNoise', 'ValToRGB', 'MixRGB', 'ValToRGB', 'Bump']
    )
    shift.operation = 'ADD'
    stretch.inputs['Scale'].default_value = (1.1, 16, 16)
    grain.inputs['Scale'].default_value, grain.inputs['Detail'].default_value, grain.inputs['Distortion'].default_value = 2.2, 8, 0.7
    fine.inputs['Scale'].default_value, fine.inputs['Detail'].default_value = 14, 5
    tone.color_ramp.elements[0].color, tone.color_ramp.elements[1].color = linear(low), linear(high)
    tone.color_ramp.elements[0].position, tone.color_ramp.elements[1].position = -0.0, 1.0
    dark.color_ramp.elements[0].position, dark.color_ramp.elements[0].color = 0.32, (0.55, 0.49, 0.43, 1)
    dark.color_ramp.elements[1].position, dark.color_ramp.elements[1].color = 0.6, (1, 1, 1, 1)
    mix.blend_type, mix.inputs[0].default_value = 'MULTIPLY', 0.85
    bump.inputs['Strength'].default_value, bump.inputs['Distance'].default_value = 0.1, 0.004
    many = m.node_tree.nodes.new('ShaderNodeVectorMath')
    many.operation, many.inputs[1].default_value = 'SCALE', (0, 0, 0)
    many.inputs['Scale'].default_value = 40
    link(info.outputs['Random'], many.inputs[0])
    link(coord.outputs['Object'], shift.inputs[0])
    link(many.outputs[0], shift.inputs[1])
    link(shift.outputs[0], stretch.inputs['Vector'])
    link(stretch.outputs[0], grain.inputs['Vector'])
    link(stretch.outputs[0], fine.inputs['Vector'])
    link(info.outputs['Random'], tone.inputs[0])
    link(grain.outputs[0], dark.inputs[0])
    link(tone.outputs[0], mix.inputs[1])
    link(dark.outputs[0], mix.inputs[2])
    link(mix.outputs[0], p.inputs['Base Color'])
    link(fine.outputs[0], bump.inputs['Height'])
    link(bump.outputs[0], p.inputs['Normal'])
    return m


def parquet():
    """A herringbone floor: every block is its own piece of oak."""
    wide, n = 0.115, 6
    first = box((0, 0, -0.01), (wide * n - 0.0015, wide - 0.0015, 0.02), oak(), 0.0018)
    bpy.context.view_layer.update()
    mesh = bpy.data.meshes.new_from_object(first.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(first)
    cos = math.cos(math.pi / 4)

    def lay(x, y, along_y):
        u, v = x * wide * cos - y * wide * cos, x * wide * cos + y * wide * cos + 2.4
        if abs(u) > HALF or not -2.2 < v < WALL + 0.4:
            return
        ob = bpy.data.objects.new('block', mesh)
        ob.location = (u, v, -0.01)
        ob.rotation_euler = (0, 0, math.pi / 4 + (math.pi / 2 if along_y else 0))
        bpy.context.collection.objects.link(ob)

    reach = range(-110, 111)
    for row in reach:
        for x in reach:
            if (x - row) % (2 * n) == 0:
                lay(x + n / 2, row + 0.5, False)
            if (row - x) % (2 * n) == 2 * n - 1:
                lay(row + 0.5, x + n / 2, True)
    box((0, 2, -0.045), (2 * HALF + 0.4, 12, 0.04), paper('#3a2a1c'), 0.001)


def plaster(colour):
    m = material('plaster', Base_Color=linear(colour), Roughness=0.92)
    (pos, wide, fine, bump), link, p = mixed(m, ['NewGeometry', 'TexNoise', 'TexNoise', 'Bump'])
    wide.inputs['Scale'].default_value, wide.inputs['Detail'].default_value = 2.4, 9
    bump.inputs['Strength'].default_value, bump.inputs['Distance'].default_value = 0.16, 0.02
    link(pos.outputs['Position'], wide.inputs['Vector'])
    link(wide.outputs[0], bump.inputs['Height'])
    link(bump.outputs[0], p.inputs['Normal'])
    m.node_tree.nodes.remove(fine)
    return m


def foliage(foot, tip, wide, mat, sag=0.1):
    """One leaf: folded along its middle, wavy at its edge, and bending under its own weight."""
    foot, tip = Vector(foot), Vector(tip)
    along = tip - foot
    side = along.cross(Vector((0, 0, 1))).normalized()
    up = side.cross(along).normalized()
    n, m, points, faces = 16, 9, [], []
    for i in range(n):
        f = i / (n - 1)
        half = wide * math.sin(math.pi * (0.03 + 0.965 * f) ** 0.86) ** 0.8
        for k in range(m):
            v = k / (m - 1) * 2 - 1
            q = foot + along * f + side * half * v
            q += up * (abs(v) ** 1.4 * half * 0.42 + 0.006 * math.sin(f * 17 + v * 3) * abs(v))
            q.z -= sag * f * f
            points.append(tuple(q))
            if i and k:
                b = i * m + k
                faces.append((b - m - 1, b - m, b, b - 1))
    me = bpy.data.meshes.new('leaf')
    me.from_pydata(points, [], faces)
    me.shade_smooth()
    ob = add(bpy.data.objects.new('leaf', me), mat)
    ob.modifiers.new('round', 'SUBSURF').render_levels = 1
    return ob


def rubber_plant(at, high):
    """A rubber plant in a white pot."""
    x, y = at
    pot = material('pot', Base_Color=linear('#f3f1ec'), Roughness=0.35, Coat_Weight=0.5, Coat_Roughness=0.1)
    lathe([(0, 0.0), (0.17, 0.0), (0.2, 0.015), (0.262, 0.4), (0.27, 0.43), (0.262, 0.445), (0.245, 0.44), (0.235, 0.38), (0, 0.38)], pot, (x, y, 0))
    ball(0.236, paper('#33241a'), (x, y, 0.37), (1, 1, 0.12))
    greens = [
        material('leaf', Base_Color=linear(c), Roughness=0.24, Coat_Weight=0.8, Coat_Roughness=0.1, Subsurface_Weight=0.12, Subsurface_Radius=(0.02, 0.05, 0.01))
        for c in ('#1f4a2c', '#2b5e35', '#3c7440')
    ]
    bark = paper('#5d4a35')
    rng = np.random.default_rng(12)
    for stem, (lean, way, tall) in enumerate(((0.12, 0.4, 1.0), (0.3, 2.6, 0.82), (0.26, 4.6, 0.68))):
        path = [Vector((x + math.cos(way) * lean * f**1.5, y + math.sin(way) * lean * f**1.5, 0.38 + high * tall * f)) for f in np.linspace(0, 1, 24)]
        tube([tuple(p) for p in path], 0.013, bark)
        count = round(17 * tall)
        for k in range(count):
            f = 0.16 + 0.84 * k / (count - 1)
            foot = path[min(23, round(f * 23))]
            angle = k * 2.4 + stem * 1.3
            rise = 0.15 + 0.9 * f**2 + rng.uniform(-0.12, 0.12)
            long = rng.uniform(0.27, 0.36) * (1 - 0.35 * f**4)
            out = Vector((math.cos(angle), math.sin(angle), rise)).normalized()
            tube([tuple(foot), tuple(foot + out * 0.05)], 0.005, greens[2])
            foliage(foot + out * 0.045, foot + out * (0.045 + long), long * 0.27, greens[2] if f > 0.9 else greens[int(rng.integers(2))], 0.12 * (1 - f))


def sideboard(x, night):
    """Fluted oak on thin black legs, with a lamp, a few books and a vase."""
    y, long, high, foot = WALL - 0.27, 2.5, 0.46, 0.2
    black = material('black', Base_Color=linear('#141416'), Roughness=0.4, Metallic=0.6)
    wood = oak('#a98a66', '#b99a75', 0.42)
    box((x, y, foot + high / 2), (long, 0.46, high), wood, 0.008)
    box((x, y - 0.005, foot + high + 0.012), (long + 0.03, 0.49, 0.026), wood, 0.006)
    count = 68
    for i in range(count):
        cx = x - long / 2 + (i + 0.5) * long / count
        ob = lathe([(0, 0), (0.0172, 0), (0.0172, high - 0.03), (0, high - 0.03)], wood, (cx, y - 0.232, foot + 0.015), 20)
        ob.scale = (1, 0.8, 1)
    for sx in (-1, 1):
        for sy in (-1, 1):
            tube([(x + sx * (long / 2 - 0.2), y + sy * 0.15, foot), (x + sx * (long / 2 - 0.14), y + sy * 0.18, 0)], 0.012, black)
    top = foot + high + 0.026
    # The lamp: an opal dome on a slim foot, that glows in the evening.
    lx = x + 0.78
    lathe([(0, 0), (0.115, 0), (0.12, 0.012), (0.03, 0.03), (0.02, 0.06), (0.02, 0.3), (0, 0.3)], metal('#dcdde0', 0.12), (lx, y, top))
    opal = material('opal', Base_Color=linear('#fff8ec'), Roughness=0.25, Coat_Weight=0.6, Emission_Color=linear('#ffcf8a' if night else '#fff4e2'), Emission_Strength=5 if night else 0.35)
    dome = [(0.205 * math.cos(t), 0.27 + 0.15 * math.sin(t)) for t in np.linspace(-0.12, math.pi / 2, 24)]
    lathe([(0.02, 0.25), (0.19, 0.25), *dome], opal, (lx, y, top))
    if night:
        lamp('POINT', (lx, y - 0.32, top + 0.32), (x, 0, 0), 34, 0.14, '#ffb765')
    # Books that lie down, and some that stand.
    z = top
    for wide, deep, thick, colour, turn in ((0.36, 0.26, 0.036, '#17181b', 2), (0.33, 0.25, 0.03, '#e9e4da', -4), (0.29, 0.22, 0.042, '#c8412c', 5)):
        box((x - 0.05, y, z + thick / 2), (wide, deep, thick), paper(colour), 0.004, (0, 0, turn))
        box((x - 0.05 + 0.004, y - 0.004, z + thick / 2), (wide - 0.004, deep - 0.002, thick - 0.01), paper('#f4efe4'), 0.002, (0, 0, turn))
        z += thick
    left = x - 1.12
    for wide, tall, colour in ((0.04, 0.29, '#f1ece1'), (0.055, 0.26, '#1c2f4a'), (0.03, 0.3, '#d9a53a'), (0.05, 0.27, '#17181b'), (0.036, 0.25, '#8fa79a'), (0.06, 0.29, '#efe9dd'), (0.034, 0.27, '#b63a2b')):
        box((left + wide / 2, y, top + tall / 2), (wide, 0.2, tall), paper(colour), 0.004)
        left += wide + 0.003
    vase = material('vase', Base_Color=linear('#101113'), Roughness=0.16, Coat_Weight=1.0, Coat_Roughness=0.04)
    lathe(smooth([(0, 0), (0.05, 0), (0.105, 0.09), (0.09, 0.19), (0.026, 0.24), (0.03, 0.3), (0.024, 0.3)], 3, False), vase, (x + 0.36, y, top))
    rng = np.random.default_rng(3)
    for k in range(9):
        a, reach = rng.uniform(0, 6.3), rng.uniform(0.05, 0.2)
        tall = rng.uniform(0.35, 0.62)
        path = [(x + 0.36 + math.cos(a) * reach * f**2, y + math.sin(a) * reach * 0.5 * f**2, top + 0.24 + tall * f) for f in np.linspace(0, 1, 10)]
        tube(path, 0.0022, paper('#b79c6b'))
        for f in np.linspace(0.62, 1, 9):
            px, py, pz = path[round(f * 9)]
            ball(0.011, paper('#dcc493'), (px + rng.normal() * 0.012, py, pz + rng.normal() * 0.012), (0.8, 0.8, 1.5))


def print_(x, z, wide, high, art, side):
    """A framed print: thin black wood, a white mat and a picture of `side` metres."""
    y = WALL - 0.02
    black = material('frame', Base_Color=linear('#17171a'), Roughness=0.4)
    for sx, sz, w, h in ((0, 1, wide, 0.022), (0, -1, wide, 0.022), (1, 0, 0.022, high), (-1, 0, 0.022, high)):
        box((x + sx * (wide / 2 - 0.011), y, z + sz * (high / 2 - 0.011)), (w, 0.04, h), black, 0.003)
    box((x, y + 0.008, z), (wide - 0.03, 0.01, high - 0.03), paper('#f8f6f1'), 0.001)
    bpy.ops.mesh.primitive_plane_add(size=side)
    m = paper('#ffffff')
    (image,), link, p = mixed(m, ['TexImage'])
    image.image = bpy.data.images.load(str(COVERS / f'{art}.webp'))
    link(image.outputs[0], p.inputs['Base Color'])
    add(bpy.context.object, m, (x, y + 0.001, z + (high - side) * 0.12), (90, 0, 0))


def rug(at, r):
    """Thick wool, woven in rings."""
    m = material('wool', Base_Color=linear('#d8d2c6'), Roughness=1.0, Sheen_Weight=0.7, Sheen_Roughness=0.6)
    (pos, off, far, rings, tufts, both, bump), link, p = mixed(m, ['NewGeometry', 'VectorMath', 'VectorMath', 'Math', 'TexNoise', 'Math', 'Bump'])
    off.operation, off.inputs[1].default_value = 'SUBTRACT', (*at, 0)
    far.operation = 'LENGTH'
    rings.operation, rings.inputs[1].default_value = 'PINGPONG', 0.022
    tufts.inputs['Scale'].default_value, tufts.inputs['Detail'].default_value = 90, 3
    both.operation = 'MULTIPLY_ADD'
    both.inputs[1].default_value = 30
    bump.inputs['Strength'].default_value, bump.inputs['Distance'].default_value = 0.8, 0.012
    link(pos.outputs['Position'], off.inputs[0])
    link(off.outputs[0], far.inputs[0])
    link(far.outputs['Value'], rings.inputs[0])
    link(pos.outputs['Position'], tufts.inputs['Vector'])
    link(rings.outputs[0], both.inputs[0])
    link(tufts.outputs[0], both.inputs[2])
    link(both.outputs[0], bump.inputs['Height'])
    link(bump.outputs[0], p.inputs['Normal'])
    lathe([(0, 0.022), (r - 0.02, 0.022), (r, 0.012), (r - 0.004, 0)], m, (*at, 0), 160)


def room(night):
    s = set_up(2400, 940, 32, False)
    lamps_off(s)
    cam = s.camera
    cam.data.type, cam.data.sensor_fit = 'PERSP', 'VERTICAL'
    cam.data.sensor_height, cam.data.lens = 24, 24 * FOCAL
    cam.data.shift_y = HORIZON - 0.5
    cam.location, cam.rotation_euler = (0, -BACK, EYE), (math.pi / 2, 0, 0)
    wall = plaster('#c6c4c0' if not night else '#a9a6a6')
    parquet()
    box((0, WALL + 0.05, 2), (2 * HALF + 0.4, 0.1, 4.4), wall, 0.001)
    for side in (-1, 1):
        box((side * HALF, 1, 2), (0.1, 12, 4.4), wall, 0.001).visible_shadow = False
    skirting = plastic('#f3f1ec', 0.4, 0.3)
    box((0, WALL - 0.012, 0.075), (2 * HALF, 0.024, 0.15), skirting, 0.005)
    rug((0, 3.3), 1.5)
    rubber_plant((-2.75, 5.6), 1.35)
    sideboard(2.55, night)
    print_(-1.42, 1.78, 0.78, 0.98, 'strings', 0.6)
    print_(-0.5, 1.98, 0.5, 0.6, 'window', 0.36)
    shut = material('shut', Base_Color=(0, 0, 0, 1))
    bars = [((WINDOW, y, 2.3), (0.1, 0.14, 2.8)) for y in (1.6, 2.75, 3.9, 5.05)]
    bars += [((WINDOW, 3.3, z), (0.1, 3.7, 0.12)) for z in (0.9, 2.05, 3.2)]
    bars += [((WINDOW, -2, 2), (0.1, 7, 4.4)), ((WINDOW, 6.1, 2), (0.1, 2, 4.4)), ((WINDOW, 3.3, 0.4), (0.1, 3.7, 1))]
    for middle, size in bars:
        ob = box(middle, size, shut, 0.001)
        ob.visible_camera = ob.visible_glossy = ob.visible_diffuse = False
    # Leaves outside the window, for the light to fall through.
    rng = np.random.default_rng(5)
    for _ in range(46):
        foot = Vector((WINDOW - 0.35, rng.uniform(1.8, 5.2), rng.uniform(1.0, 3.4)))
        way = Vector((0, rng.normal(), rng.normal())).normalized()
        ob = foliage(foot, foot + way * rng.uniform(0.22, 0.4), 0.08, shut, 0)
        ob.visible_camera = ob.visible_glossy = ob.visible_diffuse = False
    world = s.world.node_tree.nodes['Background'].inputs
    if night:
        world[1].default_value = 0.12
        lamp('SUN', (-6, 1.4, 5), (0, 3.6, 0), 1.3, 0.02, '#9db8ff')
        lamp('AREA', (0, -1, 4.6), (0, 4, 0), 60, 6, '#7f97e8')
    else:
        world[1].default_value = 0.5
        lamp('SUN', (-6, 1.4, 5), (0, 3.6, 0), 4.6, 0.014, '#ffe2ba')
        lamp('AREA', (0, 0, 4.8), (0, 4, 0), 170, 6, '#fff8f0')
    return s


# ---- what moves ----
def look_down(s, wide, high, middle, turn=0.0):
    """Straight at something, from as high up as `OPENING` says."""
    cam = s.camera
    cam.data.type, cam.data.ortho_scale = 'ORTHO', max(wide, high)
    tilt = math.asin(OPENING) * (1 if turn == 0 else 0.35)
    way = Vector((math.sin(turn) * math.cos(tilt), -math.cos(turn) * math.cos(tilt), math.sin(tilt)))
    cam.location = Vector(middle) + way * 6
    cam.rotation_euler = (-way).to_track_quat('-Z', 'Y').to_euler()


def lights(s):
    lamps_off(s)
    s.world.node_tree.nodes['Background'].inputs[1].default_value = 0.55
    lamp('AREA', (-2.6, -2.4, 3.4), (0, 0, 0.3), 150, 1.4, '#fff3e0')
    lamp('AREA', (2.4, -1.8, 1.6), (0, 0, 0.3), 30, 1.2, '#dfe9ff')


def bin_():
    """Wire mesh, so you can see the paper that landed. 900 pixels are 1.2 metres, with the middle of the picture 0.36 m up."""
    s = set_up(900, 900, 96, True)
    lights(s)
    look_down(s, 1.2, 1.2, (0, 0, 0.36))
    steel = material('steel', Base_Color=linear('#2b2f3a'), Metallic=0.7, Roughness=0.36)
    # Two families of wires lean opposite ways and cross in diamonds.
    n, rows = 56, 26
    for lean in (-1, 1):
        for i in range(n):
            a = 2 * math.pi * i / n
            path = []
            for k in range(rows + 1):
                f = k / rows
                r = BIN_FOOT + (BIN_TOP - BIN_FOOT) * f
                angle = a + lean * f * 0.72
                path.append((r * math.cos(angle), r * math.sin(angle), 0.03 + (BIN_HIGH - 0.03) * f))
            tube(path, 0.0036, steel)
    rim = [(BIN_TOP * math.cos(t), BIN_TOP * math.sin(t), BIN_HIGH) for t in np.linspace(0, 2 * math.pi, 96, endpoint=False)]
    tube(rim, 0.015, steel, closed=True)
    foot = [(BIN_FOOT * math.cos(t), BIN_FOOT * math.sin(t), 0.02) for t in np.linspace(0, 2 * math.pi, 96, endpoint=False)]
    tube(foot, 0.018, steel, closed=True)
    slab(circle(BIN_FOOT), steel, 0.01, 0.01, 0.002)
    return s


def enamel():
    return material('enamel', Base_Color=linear('#121214'), Roughness=0.2, Coat_Weight=1.0, Coat_Roughness=0.05)


def grille(front):
    """One side of the cage: rings with fine spokes that sweep round, bulging outwards."""
    wire = metal('#f0f1f4', 0.12)
    deep = 0.088 * (1 if front else -0.8)
    bulge = lambda r: deep * (1 - (r / 0.335) ** 2.6)
    ring = np.linspace(0, 2 * math.pi, 96, endpoint=False)
    for r in (0.075, 0.21, 0.335):
        tube([(r * math.cos(t), -bulge(r), r * math.sin(t)) for t in ring], 0.004 if r < 0.33 else 0.0105, wire, True)
    for i in range(60):
        a = 2 * math.pi * i / 60
        sweep = lambda r: a + 0.5 * (r / 0.335) ** 1.4
        tube([(r * math.cos(sweep(r)), -bulge(r), r * math.sin(sweep(r))) for r in np.linspace(0.066, 0.335, 14)], 0.0019, wire)
    if front:
        cap = lathe([(0.076, 0), (0.076, 0.012), (0.066, 0.02), (0.05, 0.022), (0, 0.022)], enamel(), (0, -deep, 0))
        cap.rotation_euler = (math.pi / 2, 0, 0)
        badge = lathe([(0.034, 0), (0.034, 0.004), (0.03, 0.006), (0, 0.006)], metal('#f0f1f4', 0.16), (0, -deep - 0.021, 0))
        badge.rotation_euler = (math.pi / 2, 0, 0)


def blade(a):
    """A wide scoop, flat at its tip and steep at the hub."""
    n, m, points, faces = 14, 12, [], []
    for i in range(n):
        f = i / (n - 1)
        r = 0.045 + 0.255 * f
        span = (0.62 + 0.5 * math.sin(math.pi * min(1, f * 1.08) ** 0.8)) * (1 if f < 0.86 else 1 - ((f - 0.86) / 0.14) ** 2 * 0.42)
        for k in range(m):
            v = k / (m - 1) - 0.5
            t = a + v * span + 0.34 * f
            pitch = (0.62 - 0.28 * f) * v * span * r
            points.append((r * math.cos(t), pitch - 0.012 * math.cos(v * math.pi), r * math.sin(t)))
            if i and k:
                b = i * m + k
                faces.append((b - m - 1, b - m, b, b - 1))
    me = bpy.data.meshes.new('blade')
    me.from_pydata(points, [], faces)
    me.shade_smooth()
    ob = add(bpy.data.objects.new('blade', me), material('blade', Base_Color=linear('#26272b'), Roughness=0.16, Coat_Weight=1.0, Coat_Roughness=0.04))
    ob.modifiers.new('thick', 'SOLIDIFY').thickness = 0.005
    ob.modifiers.new('round', 'SUBSURF').render_levels = 2


def fan(part):
    """Seen from the side it blows to. The blades are drawn from the front, because the page turns them and then makes them narrow."""
    s = set_up(700, 1160 if part != 'blades' else 700, 96, True)
    lights(s)
    black, chrome = enamel(), metal('#f0f1f4', 0.1)
    # The head is at the origin, and the floor 0.86 m below it. The picture is 0.8 m wide.
    if part == 'blades':
        look_down(s, 0.8, 0.8, (0, 0, 0))
        s.camera.location, s.camera.rotation_euler = (0, -6, 0), (math.pi / 2, 0, 0)
        for i in range(4):
            blade(i * math.pi / 2)
        ball(0.052, chrome, (0, -0.01, 0), (1, 0.8, 1))
        return s
    turn = math.acos(0.62)
    look_down(s, 0.8, 0.8 * 1160 / 700, (0, 0, -0.32), turn)
    if part == 'front':
        grille(True)
        return s
    foot = [(0, 0), (0.205, 0), (0.212, 0.01), (0.205, 0.026), (0.12, 0.046), (0.05, 0.062), (0.034, 0.08), (0, 0.08)]
    lathe([(r, z - 0.86) for r, z in foot], black, (0, 0.1, 0))
    lathe([(0, -0.79), (0.0155, -0.79), (0.0155, -0.1), (0, -0.1)], chrome, (0, 0.1, 0))
    lathe([(0, -0.42), (0.025, -0.42), (0.029, -0.41), (0.029, -0.35), (0.025, -0.34), (0, -0.34)], black, (0, 0.1, 0))
    lathe([(0, -0.14), (0.032, -0.14), (0.036, -0.1), (0.03, -0.03), (0, -0.02)], black, (0, 0.1, 0))
    motor = lathe(smooth([(0, 0), (0.078, 0.0), (0.092, 0.04), (0.09, 0.15), (0.062, 0.21), (0, 0.225)], 2, False), black, (0, 0.02, 0))
    motor.rotation_euler = (-math.pi / 2, 0, 0)
    band = lathe([(0.0925, 0), (0.0945, 0.003), (0.0945, 0.011), (0.0925, 0.014)], chrome, (0, 0.09, 0))
    band.rotation_euler = (-math.pi / 2, 0, 0)
    grille(False)
    return s


def crumpled():
    """A sheet squeezed into a ball: flat folds that meet in sharp ridges, each broken into smaller ones."""
    rng = np.random.default_rng(21)
    points = rng.normal(size=(120, 3))
    points /= np.linalg.norm(points, axis=1, keepdims=True)
    faces = ConvexHull(points).simplices.tolist()
    points = list(points * rng.uniform(0.8, 1.1, (len(points), 1)))
    # Every fold breaks into four, and the new corners move a little less each time.
    for loose in (0.035, 0.014):
        middles, finer = {}, []

        def middle(a, b):
            edge = (min(a, b), max(a, b))
            if edge not in middles:
                middles[edge] = len(points)
                points.append((points[a] + points[b]) / 2 * (1 + rng.uniform(-loose, loose)))
            return middles[edge]

        for a, b, c in faces:
            ab, bc, ca = middle(a, b), middle(b, c), middle(c, a)
            finer += [(a, ab, ca), (ab, b, bc), (ca, bc, c), (ab, bc, ca)]
        faces = finer
    me = bpy.data.meshes.new('paper')
    me.from_pydata([tuple(p) for p in points], [], faces)
    ob = add(bpy.data.objects.new('paper', me), material('sheet', Base_Color=linear('#fdfcf8'), Roughness=0.7, Subsurface_Weight=0.2, Subsurface_Radius=(0.1, 0.09, 0.08)))
    # Faces look any way the hull found them, and light only falls on the outside.
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    return ob


def balls(path):
    side = 208
    s = set_up(side, side, 40, True)
    lights(s)
    for o in [o for o in s.objects if o.type == 'LIGHT']:
        o.location = o.location * 1.6
        o.data.energy *= 2.1
    look_down(s, 2.3, 2.3, (0, 0, 0))
    ob = crumpled()
    side = s.render.resolution_x
    strip = Image.new('RGBA', (side * FRAMES, side))
    for i in range(0, FRAMES, 6 if DRAFT else 1):
        # It tumbles away from you.
        ob.rotation_euler = (-2 * math.pi * i / FRAMES, 0, 0.3)
        s.render.filepath = '/tmp/toss-ball.png'
        bpy.ops.render.render(write_still=True)
        strip.paste(Image.open('/tmp/toss-ball.png'), (i * side, 0))
    strip.save(path, quality=84, method=6)


if __name__ == '__main__':
    out, *only = sys.argv[1:]
    only = only or ['room', 'bin', 'fan', 'paper']
    if 'paper' in only:
        balls(f'{out}/paper.webp')
    if 'bin' in only:
        save(bin_(), f'{out}/bin.webp')
    if 'fan' in only:
        for part in ('stand', 'blades', 'front'):
            save(fan(part), f'{out}/fan-{part}.webp')
    if 'room' in only:
        save(room(False), f'{out}/day.webp', 80)
        save(room(True), f'{out}/night.webp', 80)
