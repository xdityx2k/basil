# Photographs the covers of the records, sets the words on them, prints them, and lets them get a little old.
# python tools/covers.py client/public/covers [coffee snow …]. DRAFT=1 is quick and rough.
import json
import math
import os
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import gaussian_filter

sys.path.insert(0, str(Path(__file__).parent))
from studio import DRAFT, FONTS, add, ball, box, circle, lamp, lathe, linear, material, metal, paper, plastic, rounded, slab, smooth, stage, tube, walnut  # fmt: skip
from turntable import one_leaf

HERE = Path(__file__).parent
ALBUMS = {a['id']: a for a in json.loads((HERE.parent / 'client' / 'src' / 'data' / 'library.json').read_text())}
SIZE = 360 if DRAFT else 1000
SAVED, LABEL = 640, 420


# ---- the studio ----
def scene(eye, to, lens=50, sky='#ffffff', bright=0.5, exposure=0.0):
    stage('#ffffff', '#ffffff')
    s = bpy.context.scene
    for ob in [o for o in s.objects if o.type in ('MESH', 'LIGHT')]:
        bpy.data.objects.remove(ob)
    s.cycles.samples = 20 if DRAFT else 72
    s.cycles.max_bounces = 8
    s.render.film_transparent = False
    s.render.resolution_x = s.render.resolution_y = SIZE
    s.view_settings.view_transform, s.view_settings.look = 'AgX', 'AgX - Punchy'
    s.view_settings.exposure = exposure
    cam = s.camera
    cam.data.type, cam.data.lens, cam.data.sensor_width = 'PERSP', lens, 36
    cam.location = eye
    cam.rotation_euler = (Vector(to) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler()
    t = s.world.node_tree
    for link in list(t.nodes['Background'].inputs[0].links):
        t.links.remove(link)
    t.nodes['Background'].inputs[0].default_value = linear(sky)
    t.nodes['Background'].inputs[1].default_value = bright


def matt(color, rough=0.7):
    return material('matt', Base_Color=linear(color), Roughness=rough)


def light(color, strength):
    return material('light', Base_Color=(0, 0, 0, 1), Emission_Color=linear(color), Emission_Strength=strength)


def sheet(color, z=0.0, size=60):
    return box((0, 0, z - 0.05), (size, size, 0.1), matt(color), 0.001)


def wall(top, bottom, y, low=-10, high=20, wide=60):
    """A backdrop with its own light, from one colour to another."""
    m = bpy.data.materials.new('wall')
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    where, split, mix, glow, out = (
        t.nodes.new(k) for k in ('ShaderNodeNewGeometry', 'ShaderNodeSeparateXYZ', 'ShaderNodeValToRGB', 'ShaderNodeEmission', 'ShaderNodeOutputMaterial')
    )
    span = t.nodes.new('ShaderNodeMapRange')
    span.inputs[1].default_value, span.inputs[2].default_value = low, high
    mix.color_ramp.elements[0].color, mix.color_ramp.elements[1].color = linear(bottom), linear(top)
    t.links.new(where.outputs['Position'], split.inputs[0])
    t.links.new(split.outputs['Z'], span.inputs[0])
    t.links.new(span.outputs[0], mix.inputs[0])
    t.links.new(mix.outputs[0], glow.inputs[0])
    t.links.new(glow.outputs[0], out.inputs[0])
    return box((0, y, (low + high) / 2), (wide, 0.1, high - low + 40), m, 0.001)


def thin(color, shiny):
    """Glass as thin as a bubble: you look through it, and its edges shine."""
    m = bpy.data.materials.new('thin')
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    see, shine, edge, more, mix, out = (
        t.nodes.new('ShaderNode' + k) for k in ('BsdfTransparent', 'BsdfAnisotropic', 'LayerWeight', 'Math', 'MixShader', 'OutputMaterial')
    )
    see.inputs[0].default_value, shine.inputs['Roughness'].default_value = linear(color), 0.03
    edge.inputs[0].default_value = 0.22
    more.operation, more.inputs[1].default_value = 'MULTIPLY', shiny
    t.links.new(edge.outputs['Facing'], more.inputs[0])
    t.links.new(more.outputs[0], mix.inputs[0])
    t.links.new(see.outputs[0], mix.inputs[1])
    t.links.new(shine.outputs[0], mix.inputs[2])
    t.links.new(mix.outputs[0], out.inputs[0])
    return m


# ---- the pictures ----
def coffee():
    """Seen from above, with the morning coming in through a window."""
    scene((0, -0.8, 12), (0.1, 0.25, 0), 50, '#ffe8d2', 0.5, 0.35)
    sheet('#c9713f')
    cream = material('china', Base_Color=linear('#fbf3e4'), Roughness=0.14, Coat_Weight=0.8)
    x, y = 0.75, -0.75
    lathe([(0, 0.05), (1.2, 0.06), (1.5, 0.1), (2.15, 0.3), (2.2, 0.34), (2.12, 0.36), (1.5, 0.18), (0, 0.14)], cream, (x, y, 0), 160)
    lathe([(0.7, 0.15), (0.82, 0.18), (1.22, 0.7), (1.36, 1.3), (1.38, 1.36), (1.32, 1.36), (1.28, 1.2), (1.1, 0.7), (0, 0.5)], cream, (x, y, 0), 160)
    brew = material('coffee', Base_Color=linear('#1d0b04'), Roughness=0.04, Coat_Weight=1.0)
    lathe([(0, 1.12), (1.2, 1.12), (1.27, 1.14)], brew, (x, y, 0), 128)
    lathe([(1.12, 1.121), (1.2, 1.123), (1.27, 1.142)], matt('#a5602c', 0.4), (x, y, 0), 128)
    a = np.linspace(-1.2, 1.2, 24)
    tube([(x + 1.32 + 0.62 * math.cos(t), y + 0.46 * math.sin(t), 0.95 - 0.1 * t * t) for t in a], 0.13, cream)
    # A spoon on the saucer.
    steel = metal('#e9e6e0', 0.14)
    ball(0.3, steel, (x - 1.55, y + 0.95, 0.42), (0.72, 1.15, 0.22))
    tube([(x - 1.55, y + 0.65, 0.44), (x - 1.62, y - 0.4, 0.5), (x - 1.66, y - 1.3, 0.42)], 0.055, steel)
    # The frame of the window, which only throws its shadow.
    for i in range(4):
        box((-7.6 + i * 1.75, 3.6, 8), (0.16, 7, 0.16), matt('#000000'), 0.01).visible_camera = False
    for i in range(4):
        box((-5, 0.9 + i * 1.9, 8), (7, 0.16, 0.16), matt('#000000'), 0.01).visible_camera = False
    lamp('SUN', (-9, 5, 13), (0, 0, 0), 5.2, 0.012, '#ffd9a4')


def snow():
    """The only light on for miles."""
    scene((0, -13, 3.6), (0, 0, 1.95), 58, '#5a7fb5', 0.55, 0.3)
    wall('#223b66', '#a9c4e6', 18, -2, 11)
    white = material('snow', Base_Color=linear('#f3f7ff'), Roughness=0.8, Subsurface_Weight=0.3, Subsurface_Radius=(0.3, 0.4, 0.6))
    for at, r, flat in (((-1, 2, -5.0), 9, 0.62), ((6, 8, -5.6), 9, 0.8), ((-9, 9, -5.6), 10, 0.78)):
        ball(r, white, at, (1.5, 1, flat))
    log, roof = matt('#5b2f1c'), white
    box((0.3, -0.6, 1.12), (1.7, 1.4, 1.1), log, 0.04)
    slab([(-1.12, 1.55), (0, 2.55), (1.12, 1.55)], log, -0.7, 1.4, 0.02, (90, 0, 0)).location = (0.3, -0.6, 0)
    for side in (-1, 1):
        box((0.3 + side * 0.58, -0.6, 2.2), (1.62, 1.85, 0.2), roof, 0.09, (0, side * 41, 0))
    box((0.95, -0.4, 2.6), (0.28, 0.3, 0.75), matt('#7c4630'), 0.02)
    box((0.95, -0.4, 3.0), (0.36, 0.38, 0.12), roof, 0.05)
    box((0.3, -1.31, 1.16), (0.52, 0.03, 0.5), light('#ffb44a', 9), 0.005)
    for b in ((0.03, 0.05, 0.5), (0.52, 0.05, 0.03)):
        box((0.3, -1.33, 1.16), b, log, 0.004)
    lamp('POINT', (0.3, -1.9, 1.1), (0, 0, 0), 60, 0.2, '#ffa53d')
    rng = np.random.default_rng(4)
    pine = [matt(c) for c in ('#1f4a3f', '#28594a', '#183b36')]
    for x, y, tall in ((-2.5, 0.4, 3.9), (-3.7, 1.6, 3.0), (2.5, 1.0, 3.4), (3.7, 0.1, 2.5), (-1.55, 2.6, 2.7), (1.5, 3.2, 2.9), (4.6, 2.4, 3.6), (-4.7, 0.2, 2.3)):
        foot = 0.62 - (x * 0.17) ** 2 - 0.02 * y * y
        for i in range(5):
            f = i / 5
            r, z = tall * 0.27 * (1 - f * 0.82), foot + tall * (0.12 + f * 0.8)
            lathe([(r, z), (r * 0.96, z + 0.05), (r * 0.34, z + tall * 0.2), (0, z + tall * 0.27)], pine[int(rng.integers(3))], (x, y, 0), 40)
            lathe([(r * 0.86, z + 0.075), (r * 0.33, z + tall * 0.205), (0, z + tall * 0.275)], white, (x - 0.03, y - 0.02, 0.012), 40)
    for _ in range(170):
        ball(rng.uniform(0.012, 0.035), light('#ffffff', 0.9), (rng.uniform(-5, 5), rng.uniform(-5, 4), rng.uniform(0, 7)))
    lamp('SUN', (-6, -4, 9), (0, 0, 0), 1.0, 0.3, '#b8cfff')


def window():
    """A small convertible, a big sun."""
    scene((0, -12, 1.9), (0, 0, 1.75), 50, '#ff9db0', 0.6, 0.2)
    wall('#4b1d6b', '#ff8a7a', 14, -1, 9)
    ball(3.5, light('#ffd36e', 1.5), (0.2, 13, 2.7), (1, 0.02, 1))
    sheet('#d9567f')
    box((0, 0.2, 0.0), (60, 3.1, 0.02), matt('#6a2752'), 0.001)
    for i in range(-6, 7):
        box((i * 1.7, 0.2, 0.012), (0.8, 0.07, 0.01), matt('#ffd2a8'), 0.001)
    skin = material('paint', Base_Color=linear('#fff3e2'), Roughness=0.16, Coat_Weight=1.0, Coat_Roughness=0.03)
    red = material('seat', Base_Color=linear('#d5283f'), Roughness=0.4)
    chrome, tyre = metal('#f5f2ef', 0.08), matt('#17131a', 0.8)
    side = smooth([(-2.3, 0.42), (-2.42, 0.75), (-2.2, 1.04), (-1.1, 1.12), (0.75, 1.12), (1.1, 1.06), (2.2, 0.92), (2.45, 0.7), (2.36, 0.42)], 2)
    slab(side, skin, -0.78, 1.56, 0.13, (90, 0, 0)).location = (0, 0.1, 0.06)
    box((-0.42, 0.1, 1.14), (1.7, 1.1, 0.12), matt('#2a1220'), 0.04)
    for x in (-1.0, -0.05):
        box((x - 0.12, 0.1, 1.32), (0.18, 1.0, 0.46), red, 0.08, (0, -12, 0))
    tube([(0.72, -0.5, 1.12), (0.42, -0.48, 1.62), (0.42, 0.7, 1.62), (0.72, 0.72, 1.12)], 0.03, chrome)
    for x in (-1.45, 1.5):
        for y in (-0.72,):
            lathe([(0, -0.1), (0.26, -0.1), (0.4, -0.08), (0.43, 0), (0.4, 0.1), (0, 0.1)], tyre, (x, y, 0.45), 64).rotation_euler = (math.pi / 2, 0, 0)
            lathe([(0, 0.09), (0.2, 0.115), (0.27, 0.1), (0.27, 0.05)], chrome, (x, y, 0.45), 64).rotation_euler = (math.pi / 2, 0, 0)
    box((0, -0.7, 0.66), (4.3, 0.04, 0.045), chrome, 0.01)
    ball(0.13, light('#fff0c2', 5), (2.4, -0.45, 0.84), (0.5, 1, 1))
    # Palms along the road.
    trunk, frond = matt('#3a1440'), matt('#4d1a50')
    for x, y, tall in ((-3.9, 4.5, 4.3), (4.3, 5, 4.9), (3.2, 9, 3.6)):
        top = (x + 0.35, y, tall)
        tube([(x, y, 0), (x + 0.06, y, tall * 0.5), top], 0.075, trunk)
        for k in range(9):
            a = k / 9 * 2 * math.pi + 0.3
            arc = [(top[0] + math.cos(a) * 1.35 * f, y + math.sin(a) * 0.7 * f, tall + 0.5 * math.sin(f * 2.4) - 0.75 * f * f) for f in np.linspace(0, 1, 9)]
            slab([(p[0], p[2] + 0.13 * math.sin(math.pi * min(1, i / 7.2))) for i, p in enumerate(arc)] + [(p[0], p[2] - 0.12 * math.sin(math.pi * min(1, i / 7.2)) - 0.012) for i, p in reversed(list(enumerate(arc)))], frond, 0, 0.03, 0.004, (90, 0, 0)).location = (0, y, 0)
    lamp('AREA', (-5, -7, 6), (0, 0, 0.8), 420, 3, '#ffd9c0')
    lamp('AREA', (4, 6, 4), (0, 0, 1), 420, 3, '#ff9a5c')


def petal(long, wide, lift, curl, turn, at, mat):
    n, m = 14, 7
    points, faces = [], []
    c, s = math.cos(turn), math.sin(turn)
    for i in range(n):
        f = i / (n - 1)
        half = wide * math.sin(math.pi * (0.06 + 0.94 * f) ** 0.8) ** 0.85 * (1 if f < 0.97 else 0.4)
        for k in range(m):
            v = k / (m - 1) * 2 - 1
            r, q = long * f, half * v
            z = lift * math.sin(f * 2.2) - curl * f**3 + 0.10 * wide * math.cos(v * 7) + 0.35 * wide * v * v
            points.append((at[0] + (r * c - q * s), at[1] + (r * s + q * c), at[2] + z))
            if i and k:
                b = i * m + k
                faces.append((b - m - 1, b - m, b, b - 1))
    me = bpy.data.meshes.new('petal')
    me.from_pydata(points, [], faces)
    me.shade_smooth()
    ob = add(bpy.data.objects.new('petal', me), mat)
    ob.modifiers.new('round', 'SUBSURF').render_levels = 1


def sunflower():
    """One flower that fills the whole sleeve."""
    scene((0, -1.2, 11), (0.25, 0.35, 0), 52, '#cfe6ff', 0.55, 0.25)
    sheet('#17406e', -1.6)
    rng = np.random.default_rng(2)
    gold = [
        material('petal', Base_Color=linear(c), Roughness=0.5, Subsurface_Weight=0.35, Subsurface_Radius=(0.2, 0.1, 0.02))
        for c in ('#ffb300', '#ffc21f', '#f79a00', '#ffd04a')
    ]
    at = (0.7, -0.75, 0)
    for ring, (count, long, lift) in enumerate(((22, 3.1, 0.1), (21, 2.85, 0.45), (18, 2.45, 0.85))):
        for k in range(count):
            a = (k + ring * 0.5) / count * 2 * math.pi + rng.uniform(-0.05, 0.05)
            foot = (at[0] + 0.95 * math.cos(a), at[1] + 0.95 * math.sin(a), 0.1 + ring * 0.05)
            petal(long * rng.uniform(0.85, 1.05) - 0.95, 0.34, lift, 0.5 - ring * 0.2, a, foot, gold[int(rng.integers(4))])
    ball(1.32, matt('#3b1c0a'), (at[0], at[1], -0.1), (1, 1, 0.42))
    seeds = [matt(c, 0.6) for c in ('#2a1206', '#4a240c', '#7a3f10', '#b8701c')]
    for i in range(1, 620):
        r = 1.3 * math.sqrt(i / 620)
        a = i * 2.39996
        z = 0.42 * math.sqrt(max(0, 1.32**2 - r * r)) - 0.08
        kind = 0 if r < 0.42 else 1 if r < 0.75 else 2 if r < 1.08 else 3
        bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=6, radius=0.043 + 0.012 * r)
        ob = add(bpy.context.object, seeds[kind], (at[0] + r * math.cos(a), at[1] + r * math.sin(a), z))
        ob.scale = (1, 1, 1.7)
    lamp('SUN', (-7, 6, 10), (0, 0, 0), 4.4, 0.03, '#ffe8c0')


def hammock():
    """A ukulele in the shade of a palm."""
    scene((0, 0, 12), (0, 0, 0), 50, '#d8fff6', 0.55, 0.3)
    sheet('#13897f')
    wood = walnut()
    top = material('koa', Base_Color=linear('#d98a3d'), Roughness=0.24, Coat_Weight=0.9, Coat_Roughness=0.06)
    dark = matt('#2a150b', 0.4)
    group = []
    turn = math.radians(-38)

    def put(ob):
        x, y, z = ob.location
        ob.location = (x * math.cos(turn) - y * math.sin(turn) + 0.75, x * math.sin(turn) + y * math.cos(turn) - 0.95, z)
        ob.rotation_euler.rotate_axis('Z', turn)
        group.append(ob)

    half = [(0, -2.05), (0.8, -1.98), (1.32, -1.5), (1.36, -0.85), (1.0, -0.2), (0.88, 0.2), (1.02, 0.75), (0.92, 1.28), (0.5, 1.6), (0, 1.66)]
    body = smooth([*half, *((-x, y) for x, y in reversed(half[1:-1]))], 3)
    put(slab(body, wood, 0, 0.62, 0.05))
    put(slab([(x * 0.985, y * 0.985 - 0.003) for x, y in body], matt('#f6ead2', 0.3), 0.6, 0.05, 0.012))
    put(slab([(x * 0.955, y * 0.955 - 0.01) for x, y in body], top, 0.63, 0.05, 0.012))
    put(slab(circle(0.43, 0, 0.42), matt('#f6ead2', 0.3), 0.66, 0.03, 0.004))
    put(slab(circle(0.37, 0, 0.42), matt('#0b0503', 0.9), 0.672, 0.03, 0.004))
    put(slab(rounded(1.0, 0.2, 0.06, 0, -1.1), dark, 0.66, 0.12, 0.03))
    put(slab([(-0.27, 0.85), (0.27, 0.85), (0.22, 4.4), (-0.22, 4.4)], dark, 0.6, 0.2, 0.03))
    put(slab([(-0.24, 4.35), (0.24, 4.35), (0.4, 4.7), (0.36, 5.5), (0.1, 5.42), (-0.1, 5.42), (-0.36, 5.5), (-0.4, 4.7)], wood, 0.56, 0.2, 0.03))
    for i in range(12):
        y = 4.32 - i * 0.29 * 0.985**i
        put(slab(rounded(0.46 + i * 0.004, 0.025, 0.01, 0, y), metal('#f3e6c8', 0.2), 0.79, 0.03, 0.004))
    for s in range(4):
        x = (s - 1.5) * 0.115
        put(slab([(x - 0.009, -1.1), (x + 0.009, -1.1), (x * 0.86 + 0.009, 4.4), (x * 0.86 - 0.009, 4.4)], matt('#fdf8ee', 0.3), 0.835, 0.018, 0.002))
    for x, y in ((-0.46, 4.85), (0.46, 4.85), (-0.45, 5.25), (0.45, 5.25)):
        put(slab(rounded(0.22, 0.14, 0.05, x, y), matt('#fbf4e4', 0.2), 0.62, 0.12, 0.04))
    # The palm is out of sight. Its leaves are not.
    for (x, y), way in (((-7.5, 7.5), -44), ((-8.5, 1.5), -8)):
        for k in range(17):
            f = k / 16
            a = math.radians(way)
            sx, sy = x + math.cos(a) * 7.8 * f, y + math.sin(a) * 7.8 * f
            for side in (-1, 1):
                b = a + side * (1.05 - 0.45 * f)
                long = 2.5 * math.sin(math.pi * (0.15 + 0.8 * f)) + 0.2
                ex, ey = sx + math.cos(b) * long, sy + math.sin(b) * long
                nx, ny = -math.sin(b) * 0.11, math.cos(b) * 0.11
                slab([(sx - nx, sy - ny), ((sx + ex) / 2 - nx * 1.5, (sy + ey) / 2 - ny * 1.5), (ex, ey), ((sx + ex) / 2 + nx * 1.5, (sy + ey) / 2 + ny * 1.5), (sx + nx, sy + ny)], matt('#000000'), 6, 0.02, 0.002).visible_camera = False
    lamp('SUN', (-3.4, 3.2, 10), (0, 0, 0), 4.6, 0.014, '#fff0cf')


def strings():
    """A curtain, before it opens."""
    scene((0, -12, 2.6), (0, 0, 2.6), 60, '#301015', 0.25, 0.35)
    velvet = material('velvet', Base_Color=linear('#a30f22'), Roughness=0.55, Sheen_Weight=1.0, Sheen_Roughness=0.35, Sheen_Tint=linear('#ff8a7a'))
    n, m = 640, 40
    points, faces = [], []
    for j in range(m):
        z = -2.2 + j / (m - 1) * 10
        for i in range(n):
            x = -6 + i / (n - 1) * 12
            fold = 0.34 * math.sin(x * 5.4 + 0.5 * math.sin(x * 1.7)) + 0.13 * math.sin(x * 10.8 + 1.0 + z * 0.06) + 0.05 * math.sin(x * 23 + z * 0.2)
            points.append((x + 0.04 * math.sin(z * 0.8 + x), fold * (1 + 0.1 * math.sin(z * 0.5 + x * 0.7)), z))
            if i and j:
                b = j * n + i
                faces.append((b - n - 1, b - n, b, b - 1))
    me = bpy.data.meshes.new('curtain')
    me.from_pydata(points, [], faces)
    me.shade_smooth()
    add(bpy.data.objects.new('curtain', me), velvet)
    box((0, -1.4, -0.55), (30, 5, 0.3), material('stage', Base_Color=linear('#3a1a10'), Roughness=0.16, Coat_Weight=0.8), 0.01)
    spot = lamp('SPOT', (3.2, -9.5, 9), (0.3, 0, 1.7), 3400, 0.12, '#ffdca6')
    spot.data.spot_size, spot.data.spot_blend = math.radians(23), 0.18
    lamp('AREA', (-3.5, -7, 3.5), (0.3, -1.6, 1), 130, 1.2, '#ffd9b0')
    gold = metal('#e6b25a', 0.24)
    x, y = 0.35, -1.7
    box((x, y, 0.62), (0.95, 0.85, 0.14), material('seat', Base_Color=linear('#7d0a18'), Roughness=0.6, Sheen_Weight=0.8), 0.06)
    for sx in (-0.42, 0.42):
        tube([(x + sx, y - 0.36, -0.38), (x + sx, y - 0.36, 0.56)], 0.035, gold)
        tube([(x + sx, y + 0.42, -0.38), (x + sx, y + 0.38, 0.6), (x + sx * 0.92, y + 0.5, 1.9)], 0.035, gold)
    arch = [(x + 0.39 * math.cos(a), y + 0.5, 1.88 + 0.3 * math.sin(a)) for a in np.linspace(0, math.pi, 20)]
    tube(arch, 0.035, gold)
    for sx in (-0.2, 0, 0.2):
        tube([(x + sx, y + 0.4, 0.68), (x + sx, y + 0.5, 1.88 + 0.3 * math.sqrt(1 - (sx / 0.39) ** 2))], 0.018, gold)


def piano():
    """One key is not like the others."""
    scene((-2.6, -7.2, 6.6), (0.15, 0.3, 0.1), 62, '#dfe6f2', 0.42, 0.25)
    sheet('#17181c', -0.5)
    ivory = material('ivory', Base_Color=linear('#f7f4ec'), Roughness=0.12, Coat_Weight=0.8, Coat_Roughness=0.03)
    ebony = material('ebony', Base_Color=linear('#0b0b0d'), Roughness=0.16, Coat_Weight=1.0, Coat_Roughness=0.04)
    blue = material('blue', Base_Color=linear('#1f5fff'), Roughness=0.12, Coat_Weight=1.0, Coat_Roughness=0.03)
    for i in range(-11, 12):
        pressed = i == 1
        box((i * 0.72, 0, 0.02 - (0.09 if pressed else 0)), (0.69, 5.4, 0.6), blue if pressed else ivory, 0.045)
        if (i + 21) % 7 not in (2, 6):
            box((i * 0.72 + 0.36, 0.95, 0.52), (0.4, 3.5, 0.46), ebony, 0.07)
    box((0, 3.4, 0.9), (30, 1.2, 2.2), ebony, 0.05)
    lamp('AREA', (-5, 3.5, 6), (0, 0, 0), 520, 2.2, '#fff4e4')
    lamp('AREA', (6, -3, 4), (0, 0, 0), 130, 2, '#cfe0ff')


def martini():
    """The last light of the day, through a glass."""
    scene((0, -11, 2.7), (0, 0, 2.15), 62, '#ffb48a', 0.5, 0.2)
    wall('#0e4c57', '#ff9a5e', 9, -0.6, 7.6)
    ball(1.75, light('#ffe08a', 1.7), (-1.35, 8.6, 2.0), (1, 0.02, 1))
    box((0, 0, -0.1), (40, 14, 0.2), material('bar', Base_Color=linear('#0c3a40'), Roughness=0.07, Coat_Weight=1.0), 0.01)
    clear, gin = thin('#f4fbff', 0.9), thin('#ffdf9a', 0.25)
    x = 0.75
    lathe([(0, 0), (0.92, 0.0), (0.95, 0.03), (0.4, 0.09), (0.07, 0.18), (0.055, 0.9), (0.06, 1.75), (0.12, 1.86), (1.5, 3.32), (1.48, 3.34), (0.08, 1.95), (0, 1.93)], clear, (x, 0, 0), 160)
    lathe([(0, 1.96), (0.075, 1.965), (1.2, 3.03), (0, 3.03)], gin, (x, 0, 0), 128)
    olive = material('olive', Base_Color=linear('#7f9a2a'), Roughness=0.2, Coat_Weight=0.8)
    a, b = np.array([x - 0.62, -0.1, 2.52]), np.array([x + 1.2, 0.1, 3.72])
    tube([tuple(a), tuple(b)], 0.02, metal('#f3efe6', 0.1))
    for f in (0.12, 0.34):
        at = a + (b - a) * f
        ob = ball(0.2, olive, tuple(at), (1.25, 1, 1))
        ob.rotation_euler = (0, -math.radians(33), 0)
    at = a + (b - a) * 0.005
    ball(0.055, material('pimento', Base_Color=linear('#e0301e'), Roughness=0.3), tuple(at))
    lamp('AREA', (-4, -5, 6), (0, 0, 2), 260, 1.6, '#fff0de')
    lamp('AREA', (4.5, -2, 4), (0.5, 0, 2), 160, 1.2, '#ffd0a8')


def wonder():
    """A planet with nobody on it yet."""
    scene((0, -14, 0), (0, 0, 0), 60, '#1a1f52', 0.35, 0.3)
    wall('#0a0d2b', '#3a2f86', 20, -7, 9)
    m = material('planet', Roughness=0.42, Coat_Weight=0.5, Coat_Roughness=0.15)
    t = m.node_tree
    bands, mix, where = t.nodes.new('ShaderNodeTexWave'), t.nodes.new('ShaderNodeValToRGB'), t.nodes.new('ShaderNodeTexCoord')
    bands.bands_direction = 'Z'
    bands.inputs['Scale'].default_value, bands.inputs['Distortion'].default_value, bands.inputs['Detail'].default_value = 0.34, 2.6, 3
    e = mix.color_ramp.elements
    e[0].color, e[1].color = linear('#4a3bd0'), linear('#ffd2c0')
    for at, c in ((0.35, '#8a6cf0'), (0.62, '#f08ac0'), (0.8, '#ff9f8a')):
        e.new(at).color = linear(c)
    t.links.new(where.outputs['Object'], bands.inputs['Vector'])
    t.links.new(bands.outputs['Color'], mix.inputs[0])
    t.links.new(mix.outputs[0], t.nodes['Principled BSDF'].inputs['Base Color'])
    at = (0.6, 0, -0.75)
    ob = ball(2.1, m, at)
    ob.rotation_euler = (math.radians(10), math.radians(-24), 0)
    for r, w, c in ((2.75, 0.13, '#ffd9b8'), (3.02, 0.08, '#c9b2ff'), (3.24, 0.17, '#ffb7a8')):
        ring = lathe([(r - w, 0), (r + w, 0), (r + w, 0.012), (r - w, 0.012)], matt(c, 0.5), at, 200)
        ring.rotation_euler = (math.radians(16), math.radians(-24), 0)
    ball(0.3, matt('#ffe9d8'), (-2.75, -0.5, 1.75))
    rng = np.random.default_rng(12)
    for _ in range(230):
        ball(rng.uniform(0.008, 0.03), light('#ffffff', rng.uniform(0.8, 4)), (rng.uniform(-7, 7), 14, rng.uniform(-7, 7)))
    lamp('AREA', (-7, -6, 7), at, 1500, 1.6, '#fff0dc')
    lamp('AREA', (6, 3, -5), at, 420, 2, '#5a6cff')


def sun():
    """Hills cut out of paper, one behind the other."""
    scene((0, 0, 14), (0, 0, 0), 60, '#ffe9d2', 0.55, 0.3)
    sheet('#ffcf8a', 0)
    for i, (r, c) in enumerate(((2.55, '#ffb45e'), (2.05, '#ff9440'), (1.55, '#ff6f2c'), (1.0, '#fff1d6'))):
        slab(circle(r, 0.55, 0.75, 160), paper(c), 0.05 + i * 0.13, 0.05, 0.004)
    hills = (('#f2643a', -0.55, 0.5, 0.75, 0.2), ('#d9432f', -1.35, 0.55, 0.62, 1.7), ('#a62c38', -2.05, 0.42, 0.85, 3.4), ('#5e1c3c', -2.9, 0.4, 0.7, 5.0))
    for i, (c, y, tall, often, start) in enumerate(hills):
        top = [(x, y + tall * math.sin(x * often + start) + 0.16 * math.sin(x * often * 2.3 + start)) for x in np.linspace(-7, 7, 90)]
        slab([*top, (7, -8), (-7, -8)], paper(c), 0.62 + i * 0.2, 0.05, 0.004)
    lamp('SUN', (-5, 6, 9), (0, 0, 0), 3.6, 0.05, '#fff1da')


def basil():
    """What it is all named after, from very near."""
    scene((0.2, -1.6, 7.4), (0.15, 0.35, 0.3), 54, '#dcffe0', 0.32, 0.1)
    sheet('#0f4a2a', -2.4)
    greens = [
        material('leaf', Base_Color=linear(c), Roughness=0.3, Coat_Weight=0.5, Coat_Roughness=0.14, Subsurface_Weight=0.3, Subsurface_Radius=(0.05, 0.14, 0.02))
        for c in ('#1c6a2c', '#287c34', '#3c9640', '#55b04a')
    ]
    rng = np.random.default_rng(3)
    for level, (count, long, rise, z) in enumerate(((5, 3.5, 0.05, -1.2), (5, 3.0, 0.22, -0.7), (4, 2.3, 0.42, -0.2), (4, 1.55, 0.75, 0.25), (4, 0.8, 1.3, 0.55))):
        for k in range(count):
            a = k / count * 2 * math.pi + level * 0.72 + rng.uniform(-0.12, 0.12)
            foot = np.array([0.35 + 0.1 * math.cos(a), -0.2 + 0.1 * math.sin(a), z])
            one_leaf(foot, a, long * rng.uniform(0.92, 1.06), rise, greens[min(3, level + int(rng.integers(-1, 2)) if level else 0)])
    lamp('AREA', (-5, 5, 5), (0, 0, 0), 520, 1.1, '#fff4d2')
    lamp('AREA', (5, -4, 5), (0, 0, 0), 60, 2, '#d9f0ff')


def dark():
    """Somebody is still up."""
    scene((-2.6, -21, 1.6), (0.35, 0, 4.4), 50, '#4a63b8', 1.15, 0.65)
    wall('#0b1030', '#4a62bd', 14, -2, 14)
    ball(1.25, light('#fff0cf', 1.6), (4.6, 13, 12.6), (1, 0.02, 1))
    stone = [matt(c, 0.8) for c in ('#1c2550', '#232e63', '#171f45')]
    rng = np.random.default_rng(8)
    off, on = material('pane', Base_Color=linear('#0e1538'), Roughness=0.08, Coat_Weight=1.0), [light(c, s) for c, s in (('#ffbe5c', 3.2), ('#ffd68f', 2.2), ('#ff9d5a', 2.6))]
    for n, (x, y, w, tall, cols, rows) in enumerate(((0.2, 0, 3.6, 5.6, 5, 7), (-3.5, 2.2, 3.0, 4.3, 4, 5), (4.0, 2.6, 3.4, 7.2, 4, 9), (-6.5, 4, 3, 6, 4, 7))):
        box((x, y, tall / 2 - 1), (w, 2, tall + 2), stone[n % 3], 0.03)
        box((x, y, tall + 0.05), (w + 0.16, 2.16, 0.16), stone[(n + 1) % 3], 0.02)
        for i in range(cols):
            for j in range(rows):
                at = (x + (i + 0.5 - cols / 2) * w / cols, y - 1.0, tall - 0.45 - j * (tall - 0.2) / rows)
                lit = (n == 0 and (i, j) == (3, 2)) or (n > 0 and rng.random() < 0.2)
                box(at, (w / cols * 0.5, 0.04, tall / rows * 0.58), on[int(rng.integers(3))] if lit else off, 0.008)
                box((at[0], at[1] - 0.04, at[2] - tall / rows * 0.32), (w / cols * 0.6, 0.1, 0.05), stone[(n + 1) % 3], 0.008)
    lamp('POINT', (1.1, -1.5, 3.6), (0, 0, 0), 40, 0.1, '#ffb45c')
    tank = matt('#141b3e')
    lathe([(0, 5.95), (0.5, 5.95), (0.5, 6.7), (0.1, 7.05), (0, 7.06)], tank, (-0.75, 0, 0), 40)
    for a in range(4):
        tube([(-0.75 + 0.4 * math.cos(a * 1.57 + 0.78), 0.4 * math.sin(a * 1.57 + 0.78), 5.6), (-0.75 + 0.36 * math.cos(a * 1.57 + 0.78), 0.36 * math.sin(a * 1.57 + 0.78), 6.0)], 0.03, tank)
    lamp('SUN', (6, -5, 9), (0, 0, 2), 2.2, 0.1, '#9fb4ff')


# ---- print ----
def face(name, size):
    path = HERE / 'fonts' / f'{name}.ttf'
    return ImageFont.truetype(str(path if path.exists() else f'{FONTS}/{name}.otf'), round(size))


def set_words(d, xy, text, font, fill, spacing=0.0, anchor='l', leading=1.0):
    """Lines of type, letter by letter when they are spaced."""
    x0, y = xy
    for line in text.split('\n'):
        wide = sum(font.getlength(c) for c in line) + spacing * font.size * (len(line) - 1) if spacing else font.getlength(line)
        x = x0 - (wide if anchor == 'r' else wide / 2 if anchor == 'm' else 0)
        if spacing:
            for c in line:
                d.text((x, y), c, font=font, fill=fill, anchor='ls')
                x += font.getlength(c) + spacing * font.size
        else:
            d.text((x, y), line, font=font, fill=fill, anchor='ls')
        y += font.size * leading


# Where the words go: typeface, size, place, colour, and how they stand. Sizes and places are thousandths of the sleeve.
TYPE = {
    'coffee': [('Morning\nCoffee', 'Caprasimo', 158, (56, 176), '#fff1dc', 0, 'l', 0.88), ('HOLIZNACC0', 'Grotesk', 24, (60, 938), '#fff1dc', 0.16, 'l', 1)],
    'snow': [('First Snow', 'InstrumentSerif', 178, (500, 190), '#ffffff', -0.02, 'm', 1), ('HoliznaCC0', 'InstrumentSerif-Italic', 48, (500, 250), '#dbe8ff', 0, 'm', 1)],
    'window': [('WINDOWS DOWN', 'Monoton', 92, (500, 158), '#ffe7c2', 0, 'm', 1), ('HOLIZNACC0', 'Grotesk', 26, (500, 212), '#ffd2b8', 0.5, 'm', 1)],
    'sunflower': [('Champ de\nTournesol', 'InstrumentSerif', 150, (52, 156), '#fff3cf', -0.02, 'l', 0.86), ('Komiku\n& friends', 'InstrumentSerif-Italic', 46, (54, 890), '#fff3cf', 0, 'l', 1.0)],
    'hammock': [('RELAXING', 'Bowlby', 106, (50, 146), '#fff4d8', -0.01, 'l', 1), ('UKULELE', 'Bowlby', 106, (50, 246), '#ffcf5a', -0.01, 'l', 1), ('MONPLAISIR', 'Grotesk', 26, (54, 944), '#fff4d8', 0.18, 'l', 1)],
    'strings': [('A Waltz\nfor Naseem', 'Playfair-Italic', 122, (500, 164), '#ffd98f', 0, 'm', 0.98), ('STRINGS & HARP', 'Grotesk', 22, (500, 330), '#ffd98f', 0.42, 'm', 1)],
    'piano': [('nostalgic piano', 'Syne', 76, (52, 128), '#ffffff', -0.03, 'l', 1), ('Rafael Krux & friends', 'Grotesk', 30, (56, 178), '#c5d2ea', 0, 'l', 1)],
    'martini': [('Martini\nSunset', 'DMSerif', 164, (56, 186), '#fff0d6', -0.02, 'l', 0.86), ('KEVIN MACLEOD', 'Grotesk', 26, (60, 944), '#ffe3c0', 0.2, 'l', 1)],
    'wonder': [('INFINITE WONDER', 'Syne', 60, (500, 128), '#ffffff', 0.03, 'm', 1), ('Kevin MacLeod & friends', 'Grotesk', 27, (500, 938), '#d6d0ff', 0.04, 'm', 1)],
    'sun': [('Adding\nthe Sun', 'Bowlby', 124, (54, 772), '#ffe9c7', -0.02, 'l', 0.96), ('KEVIN MACLEOD & FRIENDS', 'Grotesk', 23, (58, 944), '#ffcf9a', 0.16, 'l', 1)],
    'basil': [('BASIL\nBEATS', 'Syne', 172, (46, 184), '#f1ffe6', -0.05, 'l', 0.86), ('Beats made for work', 'Grotesk', 30, (54, 944), '#f1ffe6', 0, 'l', 1)],
    'dark': [('After\nDark', 'InstrumentSerif-Italic', 214, (54, 214), '#ffe4b0', -0.03, 'l', 0.78), ('BASIL', 'Grotesk', 26, (60, 944), '#ffe4b0', 0.3, 'l', 1)],
}
INK = {'coffee': '#c4602f', 'snow': '#2f568c', 'window': '#e0476f', 'sunflower': '#f2a90f', 'hammock': '#13897f', 'strings': '#a11224', 'piano': '#1b4fe0', 'martini': '#f0803f', 'wonder': '#5a49d6', 'sun': '#ef5a2a', 'basil': '#2c8a43', 'dark': '#28357a'}  # fmt: skip


def noise(size, blur, seed):
    n = np.random.default_rng(seed).normal(0, 1, (size, size)).astype(np.float32)
    a = gaussian_filter(n, blur)
    return (a - a.mean()) / a.std()


def aged(im, seed):
    """Grain in the ink, and white where the card has rubbed: along the edges, on the corners, and in a ring where the record sat."""
    n = im.width
    a = np.asarray(im, np.float32) / 255
    a = 0.028 + a * 0.955  # Ink on card is never quite black.
    a += (noise(n, 0.7, seed) * 0.016)[..., None] + (noise(n, 26, seed + 1) * 0.008)[..., None]
    y, x = np.mgrid[0:n, 0:n] / n
    edge = np.minimum(np.minimum(x, 1 - x), np.minimum(y, 1 - y))
    corner = np.hypot(np.minimum(x, 1 - x), np.minimum(y, 1 - y))
    rough = noise(n, 2.2, seed + 2) * 0.6 + noise(n, 9, seed + 3) * 0.7
    worn = np.clip((0.0016 - edge) / 0.003 + rough * 0.32, 0, 1) * 0.5 + np.clip((0.014 - corner) / 0.014 + rough * 0.25, 0, 1) * 0.65
    ring = np.exp(-(((np.hypot(x - 0.5, y - 0.5) - 0.468) / 0.0045) ** 2)) * np.clip(rough - 0.35, 0, 1) * 0.26
    fine = np.clip(noise(n, 0.9, seed + 4) - 2.6, 0, 1) * np.clip(rough, 0, 1) * 0.35
    white = np.clip(worn + ring + fine, 0, 0.9)[..., None]
    a = a * (1 - white) + np.array([0.95, 0.93, 0.88]) * white
    # The spine: a fold on the left.
    a *= (1 - 0.16 * np.exp(-(((x - 0.012) / 0.0016) ** 2)) + 0.07 * np.exp(-(((x - 0.0165) / 0.002) ** 2)))[..., None]
    return Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))


def print_cover(name, photo):
    n = 1000
    im = photo.convert('RGB').resize((n, n), Image.LANCZOS)
    layer = Image.new('RGBA', (n, n))
    d = ImageDraw.Draw(layer)
    for text, font, size, at, colour, spacing, anchor, leading in TYPE[name]:
        set_words(d, at, text, face(font, size), colour, spacing, anchor, leading)
    number = f'BSL {list(ALBUMS).index(name) + 1:03}'
    set_words(d, (944, 944), f'STEREO   {number}', face('Grotesk', 17), TYPE[name][-1][4], 0.1, 'r')
    # The ink of the words sinks into the picture a little.
    a = layer.getchannel('A').point(lambda v: round(v * 0.96))
    im.paste(layer.convert('RGB'), (0, 0), a)
    return aged(im, list(ALBUMS).index(name) * 10)


def print_label(name):
    album, n = ALBUMS[name], LABEL * 2
    ink = INK[name]
    paper_, dark_ = '#f6efdf', '#1b1613'
    im = Image.new('RGB', (n, n), ink)
    d = ImageDraw.Draw(im)
    m = n / 2
    # Half colour, half card.
    d.pieslice((-4, -4, n + 4, n + 4), 0, 180, fill=paper_)
    d.ellipse((m - n * 0.485, m - n * 0.485, m + n * 0.485, m + n * 0.485), outline=paper_, width=3)
    big = face(TYPE[name][0][1], n * 0.115)
    title = album['name'] if name != 'window' else 'WINDOWS DOWN'
    while big.getlength(title) > n * 0.72:
        big = face(TYPE[name][0][1], big.size - 2)
    set_words(d, (m, m - n * 0.2), title, big, paper_, 0, 'm')
    set_words(d, (m, m - n * 0.125), album['by'], face('Grotesk', n * 0.036), paper_, 0, 'm')
    small = face('Grotesk', n * 0.033)
    for i, song in enumerate(album['songs']):
        set_words(d, (m, m + n * (0.17 + i * 0.047)), f'{i + 1}. {song["name"]}', small, dark_, 0, 'm')
    set_words(d, (m - n * 0.40, m + n * 0.055), 'SIDE A', face('Grotesk', n * 0.028), dark_, 0.06)
    set_words(d, (m + n * 0.40, m + n * 0.055), '33⅓', face('Grotesk', n * 0.036), dark_, 0, 'r')
    set_words(d, (m, m + n * 0.40), 'basil records', face('Grotesk', n * 0.03), ink, 0.02, 'm')
    d.ellipse((m - n * 0.02, m - n * 0.02, m + n * 0.02, m + n * 0.02), fill='#0c0b0a')
    d.ellipse((m - n * 0.115, m - n * 0.115, m + n * 0.115, m + n * 0.115), outline=tuple(int(c * 0.86) for c in Image.new('RGB', (1, 1), ink).getpixel((0, 0))), width=2)
    a = np.asarray(im, np.float32) / 255 + (noise(n, 0.8, 5) * 0.012)[..., None]
    return Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).resize((LABEL, LABEL), Image.LANCZOS)


if __name__ == '__main__':
    out, *only = sys.argv[1:]
    Path(out).mkdir(parents=True, exist_ok=True)
    for name in only or ALBUMS:
        raw = Path(f'/tmp/cover-{name}{"-draft" if DRAFT else ""}.png')
        if not os.environ.get('PRINT'):
            globals()[name]()
            s = bpy.context.scene
            s.render.image_settings.file_format, s.render.filepath = 'PNG', str(raw)
            bpy.ops.render.render(write_still=True)
        cover = print_cover(name, Image.open(raw))
        cover.resize((SAVED, SAVED), Image.LANCZOS).save(f'{out}/{name}.webp', quality=88, method=6)
        cover.resize((256, 256), Image.LANCZOS).save(f'{out}/{name}-small.webp', quality=86, method=6)
        print_label(name).save(f'{out}/{name}-label.webp', quality=88, method=6)
        print('PRINTED', name, flush=True)
