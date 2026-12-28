"""Draws the record player in Blender, in layers, so the page can move what moves on a real one.

pip install -r tools/requirements.txt, then: python tools/turntable.py client/public/player [room record fader arm]
Everything is seen by one camera. Where it stands goes to client/src/pages/home/eye.json, and with that the page knows where any point
of the record player is in the pictures.
"""
import json
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector
from PIL import Image

from studio import (
    DRAFT, add, ball, box, lamp, lathe, linear, material, metal, paper, plastic, rounded, slab, smooth, stage, tube, walnut, words,
)  # fmt: skip

EYE = Path(__file__).parent.parent / 'client' / 'src' / 'pages' / 'home' / 'eye.json'
# The top of the plinth is at 0, x goes to the right and y away from you.
W, H, DEEP = 4.6, 3.6, 0.46
CENTRE, RECORD, PLATTER = (-0.5, 0.06), 1.5, 1.62
TOP = 0.285  # of the record
# How far from the middle each of the four songs begins, from the last to the first, and where the first one starts.
SONGS = (0.6, 0.82, 1.04, 1.26, 1.468)
PIVOT, REACH = (1.66, 1.0), 2.42
# Which way the arm points when it rests, and how far it can swing over the record, in steps.
REST, SWING, STEP = 254.0, 40, 2
FADER, TRAVEL = (1.98, -0.86), 0.92
SLEEVE = dict(at=(-1.15, 2.42), size=2.5, lean=14)
WIDE, HIGH = (720, 540) if DRAFT else (1600, 1200)
# How much more than the record player the picture of the whole room shows.
AROUND = 1.8
# How much there is to see where there should be nothing, of 255.
HAZE = 14


# ---- the studio ----
def studio(samples, around=1.0, size=(WIDE, HIGH)):
    stage('#ffffff', '#ffffff')
    s = bpy.context.scene
    for ob in [o for o in s.objects if o.type in ('MESH', 'LIGHT')]:
        bpy.data.objects.remove(ob)
    s.cycles.samples = 24 if DRAFT else samples
    s.cycles.max_bounces = 8
    s.render.film_transparent = True
    s.render.resolution_x, s.render.resolution_y = size
    s.view_settings.view_transform, s.view_settings.look = 'AgX', 'AgX - Medium High Contrast'
    s.view_settings.exposure = 0.35
    cam = s.camera
    cam.data.type, cam.data.sensor_fit = 'PERSP', 'HORIZONTAL'
    cam.data.lens, cam.data.sensor_width = 100, 36 * around
    away, up, far = math.radians(-20), math.radians(47), 16.6
    look = Vector((0.03, -0.02, -0.08))
    cam.location = look + far * Vector((math.sin(away) * math.cos(up), -math.cos(away) * math.cos(up), math.sin(up)))
    cam.rotation_euler = (look - cam.location).to_track_quat('-Z', 'Y').to_euler()
    # A dark room with large soft lamps: that is what makes lacquer look deep and metal look bright.
    t = s.world.node_tree
    for link in list(t.nodes['Background'].inputs[0].links):
        t.links.remove(link)
    t.nodes['Background'].inputs[0].default_value = linear('#aab0bd')
    t.nodes['Background'].inputs[1].default_value = 0.42
    lamp('AREA', (-4.2, 1.2, 7.2), (0, 0, 0), 620, 4.2, '#fff6ec')
    # A narrow one far behind it, which lies as a band of light across the lacquer.
    band = lamp('AREA', (4.9, 7.6, 7.4), (0.8, 0.4, 0), 330, 0.75, '#f2f5ff')
    band.data.shape, band.data.size_y = 'RECTANGLE', 9
    band.rotation_euler.rotate_axis('Z', math.radians(-24))
    lamp('AREA', (5.5, -3.6, 3.4), (0.5, 0, 0), 90, 2.0, '#e6eeff')
    lamp('AREA', (-5.4, -4.2, 2.6), (-0.5, 0, 0), 70, 1.6, '#ffe9d2')
    return s


def floor():
    bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, -DEEP - 0.15))
    bpy.context.object.is_shadow_catcher = True


def draw(name):
    s = bpy.context.scene
    s.render.image_settings.file_format, s.render.image_settings.color_mode = 'PNG', 'RGBA'
    s.render.filepath = f'/tmp/deck-{name}.png'
    bpy.ops.render.render(write_still=True)
    return Image.open(s.render.filepath)


def lighter(im, keep=0.5):
    """The shadow on the table, softer than the lamps make it. Only shadows are half clear and black."""
    px = np.asarray(im).astype(np.float32)
    is_shadow = np.clip(1 - px[..., :3].max(-1) / 10, 0, 1) * (px[..., 3] < 246)
    px[..., 3] *= 1 - (1 - keep) * is_shadow
    return Image.fromarray(px.round().astype(np.uint8))


# ---- materials ----
def lacquer():
    return material('lacquer', Base_Color=linear('#0c0c0e'), Roughness=0.2, Coat_Weight=1.0, Coat_Roughness=0.035, Specular_IOR_Level=0.6)


def rubber(color='#141416', rough=0.62):
    return material('rubber', Base_Color=linear(color), Roughness=rough)


def ink(color='#d9d6cc'):
    return material('ink', Base_Color=linear(color), Roughness=0.6, Emission_Color=linear(color), Emission_Strength=0.12)


def brushed(color='#d4d6da', rough=0.3):
    """Turned on a lathe, with rings so fine that the light runs around in two bright fans."""
    return metal(color, rough, spun=True)


def vinyl():
    """Black and shiny along the grooves, which is what makes the two bright wedges of a real record."""
    m = material('vinyl', Base_Color=linear('#070708'), Roughness=0.25, Anisotropic=0.93)
    t = m.node_tree
    p = t.nodes['Principled BSDF']
    p.inputs['Specular IOR Level'].default_value = 0.55
    tangent, pos, far, songs, gap, dull, noise, stretch, both = (
        t.nodes.new('ShaderNode' + k)
        for k in ('Tangent', 'NewGeometry', 'VectorMath', 'ValToRGB', 'MapRange', 'MapRange', 'TexNoise', 'Combine' + 'XYZ', 'Math')
    )
    tangent.direction_type, tangent.axis = 'RADIAL', 'Z'
    far.operation, far.inputs[1].default_value = 'DISTANCE', (*CENTRE, TOP)
    # Loud and quiet passages: every ring reflects a little differently.
    noise.noise_dimensions = '1D'
    noise.inputs['Scale'].default_value, noise.inputs['Detail'].default_value = 46, 8
    gap.inputs[3].default_value, gap.inputs[4].default_value = 0.17, 0.36
    # Smooth rings between the songs, at the edge and around the label.
    e = songs.color_ramp.elements
    e[0].position, e[0].color, e[1].position, e[1].color = 0, (1, 1, 1, 1), 1, (1, 1, 1, 1)
    songs.color_ramp.interpolation = 'CONSTANT'
    for at in (0.53, *SONGS):
        e.new((at - 0.006) / 1.6).color = (0, 0, 0, 1)
        e.new((at + (0.03 if at < 0.6 else 0.007)) / 1.6).color = (1, 1, 1, 1)
    dull.inputs[2].default_value = 1.6
    both.operation = 'MULTIPLY'
    for a, b in (
        (tangent.outputs[0], p.inputs['Tangent']),
        (pos.outputs['Position'], far.inputs[0]),
        (far.outputs['Value'], noise.inputs['W']),
        (noise.outputs[0], gap.inputs[0]),
        (far.outputs['Value'], dull.inputs[0]),
        (dull.outputs[0], songs.inputs[0]),
        (gap.outputs[0], both.inputs[0]),
        (songs.outputs[0], both.inputs[1]),
        (both.outputs[0], p.inputs['Roughness']),
    ):
        t.links.new(a, b)
    lift = t.nodes.new('ShaderNodeMath')
    lift.operation, lift.inputs[1].default_value = 'MAXIMUM', 0.09
    t.links.new(both.outputs[0], lift.inputs[0])
    t.links.new(lift.outputs[0], p.inputs['Roughness'])
    return m


def knurled(r, high, mat, at, teeth=60, deep=0.012, turn=(0, 0, 0)):
    """A grip: a wheel with fine teeth."""
    outline = []
    for i in range(teeth * 4):
        a = 2 * math.pi * i / (teeth * 4)
        out = r if i % 4 < 2 else r - deep
        outline.append((out * math.cos(a), out * math.sin(a)))
    return slab(outline, mat, 0, high, 0.004, turn, at[:2]) if turn == (0, 0, 0) and len(at) == 2 else placed(slab(outline, mat, 0, high, 0.004), at, turn)


def placed(ob, at, turn=(0, 0, 0)):
    ob.location, ob.rotation_euler = at, [math.radians(a) for a in turn]
    return ob


# ---- the record player ----
def plinth():
    box((0, 0, -DEEP / 2), (W, H, DEEP), lacquer(), 0.075)
    # A thin line of metal runs around it, halfway up.
    slab(smooth(rounded(W + 0.014, H + 0.014, 0.082), 2), metal('#cfd1d6', 0.22), -DEEP + 0.074, 0.022, 0.004)
    for x in (-1, 1):
        for y in (-1, 1):
            foot = (x * (W / 2 - 0.42), y * (H / 2 - 0.42), -DEEP - 0.15)
            lathe([(0, 0), (0.27, 0), (0.28, 0.02), (0.28, 0.06), (0.24, 0.075), (0.24, 0.16)], rubber(), foot)
            lathe([(0.285, 0.045), (0.3, 0.05), (0.3, 0.085), (0.285, 0.09)], metal('#c9ccd2', 0.2), foot)


def platter():
    x, y = CENTRE
    lathe([(0, 0.002), (PLATTER + 0.07, 0.002), (PLATTER + 0.075, 0.012), (PLATTER + 0.03, 0.016)], rubber('#050506', 0.4), (x, y, 0), 200)
    silver = metal('#d9dbdf', 0.2)
    rim = [(1.55, 0.03), (PLATTER - 0.02, 0.03), (PLATTER, 0.045), (PLATTER, 0.17), (PLATTER - 0.025, 0.2), (PLATTER - 0.07, 0.215), (1.5, 0.215), (1.5, 0.19)]
    lathe(rim, silver, (x, y, 0), 240)
    lathe([(0, 0.2), (1.52, 0.2)], silver, (x, y, 0), 200)
    # Four rows of dots, which stand still under the strobe when the speed is right.
    dot = metal('#f4f5f7', 0.14)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=1)
    seed = bpy.context.object
    bpy.ops.object.shade_smooth()
    add(seed, dot)
    points = []
    for row, (z, r, count) in enumerate(((0.068, 0.0105, 180), (0.097, 0.0125, 156), (0.128, 0.0105, 168), (0.155, 0.009, 192))):
        for i in range(count):
            a = 2 * math.pi * (i + row * 0.5) / count
            points.append((x + PLATTER * math.cos(a), y + PLATTER * math.sin(a), z, r))
    for px, py, pz, r in points:
        ob = bpy.data.objects.new('dot', seed.data)
        ob.location, ob.scale = (px, py, pz), (r, r, r)
        bpy.context.collection.objects.link(ob)
    seed.location = (0, 0, -9)
    # The mat, with rings that hold the record.
    lathe([(0, 0.205), (0.5, 0.205)] + [(0.5 + i * 0.05 + d, 0.232 if d in (0.012, 0.03) else 0.222) for i in range(20) for d in (0.0, 0.012, 0.03, 0.042)] + [(1.505, 0.222), (1.51, 0.205)], rubber('#17171a', 0.7), (x, y, 0), 200)
    lathe([(0.026, 0.2), (0.026, 0.4), (0.02, 0.43), (0.008, 0.442), (0, 0.443)], metal('#eceef2', 0.1), (x, y, 0), 48)


def base():
    plinth()
    platter()
    steel, dark, print_ = metal('#dcdee2', 0.2), rubber(), ink()
    # Start and stop.
    at = (-1.93, -1.44)
    slab(rounded(0.46, 0.46, 0.06), rubber('#050506', 0.4), 0, 0.012, 0.003, at=at)
    slab(rounded(0.41, 0.41, 0.045), brushed('#c9cbd0', 0.34), 0.0, 0.075, 0.018, at=at)
    words('START', 0.062, rubber('#26262a'), (at[0], at[1] + 0.045, 0.077), weight='Bold', spacing=1.08)
    words('STOP', 0.062, rubber('#26262a'), (at[0], at[1] - 0.045, 0.077), weight='Bold', spacing=1.08)
    for i, n in enumerate(('33', '45')):
        x = -1.47 + i * 0.27
        lathe([(0, 0.004), (0.105, 0.004), (0.11, 0.012), (0.098, 0.016)], rubber('#050506', 0.4), (x, -1.6, 0))
        lathe([(0.09, 0.0), (0.09, 0.04), (0.08, 0.052), (0, 0.054)], brushed('#c9cbd0', 0.34), (x, -1.6, 0))
        words(n, 0.075, rubber('#26262a'), (x, -1.6, 0.0545), weight='Bold')
    # The strobe, which shines on the dots.
    lathe([(0, 0), (0.125, 0), (0.13, 0.02), (0.125, 0.2), (0.1, 0.225), (0, 0.23)], steel, (-2.07, -0.86, 0))
    ball(0.036, material('red', Base_Color=(0, 0, 0, 1), Emission_Color=linear('#ff3b1f'), Emission_Strength=9), (-1.985, -0.80, 0.115))
    lamp('POINT', (-1.93, -0.76, 0.12), (0, 0, 0), 1.1, 0.03, '#ff3216')
    # The piece that fills the large hole of a small record, in its own hollow.
    lathe([(0, 0.003), (0.235, 0.003), (0.24, 0.012), (0.225, 0.015)], rubber('#050506', 0.4), (-2.0, 1.48, 0))
    lathe([(0.03, 0.0), (0.03, 0.075), (0.045, 0.09), (0.12, 0.1), (0.19, 0.06), (0.2, 0.0)], brushed('#dcdee2', 0.24), (-2.0, 1.48, 0))
    # The fader and its numbers. The page slides the knob.
    x, y = FADER
    slab(rounded(0.3, TRAVEL + 0.24, 0.05), rubber('#08080a', 0.45), 0, 0.012, 0.004, at=FADER)
    slab(rounded(0.035, TRAVEL + 0.06, 0.017), rubber('#000000', 0.9), 0.002, 0.012, 0.002, at=FADER)
    for i in range(17):
        f = i / 16 - 0.5
        long = 0.075 if i % 4 == 0 else 0.04
        slab(rounded(long, 0.008, 0.002), print_, 0, 0.002, 0.0005, at=(x - 0.19 - long / 2, y + f * TRAVEL))
        if i % 4 == 0:
            words(str(abs(8 - i)), 0.07, print_, (x - 0.32, y + f * TRAVEL, 0.001), weight='SemiBold')
    # What the arm stands on.
    x, y = PIVOT
    lathe([(0, 0.0), (0.46, 0.0), (0.465, 0.02), (0.45, 0.045), (0.0, 0.05)], brushed('#c4c7cc', 0.3), (x, y, 0), 128)
    knurled(0.385, 0.1, rubber('#121214', 0.5), (x, y, 0.1), 84, 0.014)
    lathe([(0.0, 0.151), (0.345, 0.151), (0.35, 0.158), (0.34, 0.166), (0, 0.168)], brushed('#d0d2d7', 0.26), (x, y, 0), 128)
    for i in range(24):
        a = 2 * math.pi * i / 24
        long = 0.045 if i % 4 == 0 else 0.022
        ob = slab(rounded(long, 0.006, 0.002), rubber('#26262a'), 0, 0.002, 0.0005)
        placed(ob, (x + (0.325 - long / 2) * math.cos(a), y + (0.325 - long / 2) * math.sin(a), 0.169), (0, 0, math.degrees(a)))
    # Against skating, and the lever that lifts the arm.
    lathe([(0, 0), (0.12, 0), (0.12, 0.02), (0.105, 0.025)], rubber('#050506', 0.4), (2.04, 0.36, 0))
    knurled(0.095, 0.08, brushed('#c9cbd0', 0.3), (2.04, 0.36, 0.055), 40, 0.007)
    words('0   1   2   3', 0.05, print_, (2.02, 0.2, 0.001), weight='Medium')
    tube([(1.98, 0.68, 0.05), (2.0, 0.62, 0.14), (2.05, 0.5, 0.16)], 0.016, steel)
    ball(0.034, dark, (2.055, 0.485, 0.162), (1, 1.5, 0.8))
    # Where the arm rests, with the clip that holds it.
    a = math.radians(REST)
    rx, ry = x + 1.28 * math.cos(a), y + 1.28 * math.sin(a)
    lathe([(0, 0), (0.075, 0), (0.075, 0.02), (0.035, 0.03), (0.035, 0.4)], steel, (rx, ry, 0))
    ob = slab([(-0.09, 0.0), (0.09, 0.0), (0.09, 0.09), (0.062, 0.09), (0.045, 0.045), (-0.045, 0.045), (-0.062, 0.09), (-0.09, 0.09)], dark, 0, 0.09, 0.008)
    placed(ob, (rx, ry, 0.385), (90, 0, REST - 270))
    # The name, in metal, and what it does.
    words('basil', 0.23, metal('#e6e7ea', 0.16), (0.66, -1.565, 0.002), weight='SemiBold', spacing=0.96)
    leaf()
    words('DIRECT DRIVE   33⅓ · 45', 0.058, print_, (0.62, 1.63, 0.001), weight='Medium', spacing=1.16)
    # Hinges without a lid, and the leads at the back.
    for hx in (-1.3, 1.1):
        box((hx, H / 2 + 0.03, -0.1), (0.34, 0.09, 0.16), rubber('#0c0c0e', 0.4), 0.02)
    # They run behind the sleeve, so nobody sees where they end.
    g = -DEEP - 0.125
    for i in range(2):
        path = [(1.0 + i * 0.12, H / 2, -0.32), (1.0 + i * 0.13, H / 2 + 0.22, -0.4), (0.86 + i * 0.1, H / 2 + 0.52, g), (0.42 + i * 0.05, H / 2 + 0.8 + i * 0.1, g), (-0.3, H / 2 + 1.0 + i * 0.12, g), (-1.1, H / 2 + 1.1 + i * 0.1, g)]
        tube(rope(path), 0.024, dark)


def rope(path, n=16):
    """A smooth line through a few points."""
    p = np.array([path[0], *path, path[-1]], dtype=float)
    out = []
    for a, b, c, d in zip(p, p[1:], p[2:], p[3:]):
        for t in np.linspace(0, 1, n, endpoint=False):
            out.append(tuple(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t**2 + (3 * b - a - 3 * c + d) * t**3)))
    return [*out, tuple(p[-1])]


def leaf():
    green = material('enamel', Base_Color=linear('#3d9a55'), Roughness=0.16, Coat_Weight=1.0, Coat_Roughness=0.03)
    half = [(0, -0.09), (0.045, -0.055), (0.066, 0.0), (0.055, 0.055), (0, 0.115)]
    ob = slab(smooth([*half, *[(-px, py) for px, py in half[-2:0:-1]]], 2), green, 0, 0.02, 0.006)
    placed(ob, (0.27, -1.56, 0.008), (0, 0, -24))


def record():
    x, y = CENTRE
    # It is a little thicker at its edge and around the label.
    lathe([(0.03, TOP - 0.036), (RECORD - 0.01, TOP - 0.036), (RECORD, TOP - 0.022), (RECORD - 0.006, TOP - 0.004), (RECORD - 0.03, TOP), (0.52, TOP), (0.505, TOP + 0.006), (0.03, TOP + 0.006)], vinyl(), (x, y, 0), 256)
    # The label itself is drawn by the page. This is what it is glued to.
    lathe([(0.03, TOP + 0.0065), (0.5, TOP + 0.0065)], paper('#efe6d2'), (x, y, 0), 128)
    lathe([(0.026, 0.2), (0.026, 0.4), (0.02, 0.43), (0.008, 0.442), (0, 0.443)], metal('#eceef2', 0.1), (x, y, 0), 48)


# ---- the arm ----
def arm(angle, up=0.0):
    """Everything on it is drawn along x, from the pivot at 0 to the needle at REACH, and then turned."""
    before = set(bpy.data.objects)
    chrome, dark, spun = metal('#f0f1f4', 0.09), rubber('#131315', 0.45), brushed('#d4d6da', 0.22)
    z = 0.52
    # The head stands a little across the arm, so the tube bends out and comes back into the head's nut.
    lean = 21
    head = Matrix.Translation((REACH, 0, 0)) @ Matrix.Rotation(math.radians(-lean), 4, 'Z')
    into = [tuple(head @ Vector((x, 0, z - 0.07))) for x in (-0.62, -0.46, -0.34)]
    tube(rope([(-0.3, 0, z), (0.0, 0, z), (0.7, 0, z), (1.12, 0.07, z - 0.02), (1.5, 0.205, z - 0.05), *into]), 0.037, chrome)
    # The bearing: a ring in a fork.
    lathe([(0, 0.17), (0.2, 0.17), (0.2, 0.2), (0.13, 0.22), (0.13, 0.3), (0, 0.3)], spun, (0, 0, 0), 96)
    for side in (-1, 1):
        box((0, side * 0.17, 0.42), (0.13, 0.055, 0.32), metal('#c6c9ce', 0.22), 0.02)
        placed(lathe([(0, 0), (0.05, 0), (0.05, 0.03), (0.03, 0.045), (0, 0.045)], chrome), (0, side * 0.195, z), (-90 * side, 0, 0))
    placed(lathe([(0.075, -0.09), (0.095, -0.08), (0.095, 0.08), (0.075, 0.09)], dark), (0, 0, z), (0, 90, 0))
    box((0, 0, z), (0.12, 0.3, 0.06), dark, 0.02)
    # The weight behind it, with a dial.
    placed(lathe([(0, 0), (0.028, 0), (0.028, 0.6), (0, 0.6)], chrome), (-0.2, 0, z), (0, -90, 0))
    knurled(0.165, 0.055, dark, (-0.36, 0, z), 64, 0.007, (0, 90, 0))
    for i, n in enumerate(('0', '1', '2', '3')):
        a = math.radians(60 - i * 34)
        words(n, 0.06, ink(), (-0.332, 0.0, 0), weight='Bold').matrix_world = (
            Matrix.Translation((-0.36, 0.168 * math.sin(a), z + 0.168 * math.cos(a))) @ Matrix.Rotation(-a, 4, 'X') @ Matrix.Rotation(-math.pi / 2, 4, 'Z')
        )
    placed(lathe([(0, 0), (0.15, 0), (0.17, 0.02), (0.17, 0.09), (0.162, 0.1), (0.162, 0.13), (0.17, 0.14), (0.17, 0.27), (0.15, 0.295), (0.06, 0.3), (0, 0.3)], metal('#b9bcc3', 0.16), n=128), (-0.395, 0, z), (0, -90, 0))
    # A nut, and the head with its cartridge and the needle.
    parts = [
        placed(lathe([(0.04, 0), (0.054, 0.01), (0.054, 0.1), (0.04, 0.11)], chrome), (-0.41, 0, z - 0.07), (0, 90, 0)),
        slab([(-0.31, -0.075), (-0.1, -0.115), (0.13, -0.105), (0.16, -0.07), (0.16, 0.07), (0.13, 0.105), (-0.1, 0.115), (-0.31, 0.075)], dark, z - 0.085, 0.034, 0.012),
        box((0.0, 0, z - 0.125), (0.27, 0.165, 0.08), material('case', Base_Color=linear('#2f9e58'), Roughness=0.2, Coat_Weight=1.0, Coat_Roughness=0.04), 0.014),
        box((0.04, 0, z - 0.178), (0.17, 0.12, 0.05), plastic('#f3efe4', 0.3), 0.01),
        *(lathe([(0, 0), (0.017, 0), (0.017, 0.014), (0, 0.018)], chrome, (-0.02, s * 0.06, z - 0.05), 20) for s in (-1, 1)),
        tube(rope([(0.1, -0.1, z - 0.066), (0.13, -0.2, z - 0.06), (0.15, -0.29, z - 0.01)], 8), 0.013, chrome),
        tube([(0.075, 0, z - 0.19), (0.0, 0, TOP + 0.004)], 0.006, chrome),
    ]  # fmt: skip
    for i, y in enumerate((-0.045, 0, 0.045)):
        parts.append(slab(rounded(0.13, 0.017, 0.008), rubber('#000000', 0.9), z - 0.0515, 0.004, 0.001, at=(-0.13 + i * 0.0, y)))
    bpy.context.view_layer.update()
    for ob in parts:
        ob.matrix_world = head @ ob.matrix_world
    turned = Matrix.Translation((*PIVOT, 0)) @ Matrix.Rotation(math.radians(REST - angle), 4, 'Z') @ Matrix.Rotation(math.radians(-up), 4, 'Y')
    bpy.context.view_layer.update()
    made = [o for o in bpy.data.objects if o not in before]
    for ob in made:
        ob.matrix_world = turned @ ob.matrix_world
    return made


def fader():
    x, y = FADER
    steel = metal('#d8dade', 0.2)
    ob = box((x, y, 0.075), (0.2, 0.13, 0.11), steel, 0.02)
    box((x, y, 0.131), (0.17, 0.014, 0.004), rubber('#111113'), 0.001)
    return ob


# ---- what stands around it ----
def headphones(at, turn):
    before = set(bpy.data.objects)
    soft, shell, chrome = rubber('#1b1a1c', 0.55), lacquer(), metal('#e3e5e9', 0.14)
    for side in (-1, 1):
        pieces = [
            lathe([(0, 0.02), (0.43, 0.02), (0.47, 0.06), (0.47, 0.16), (0.42, 0.2), (0, 0.2)], shell, n=96),
            lathe([(0.2, 0.16), (0.45, 0.17), (0.5, 0.24), (0.48, 0.33), (0.38, 0.37), (0.27, 0.33), (0.23, 0.24)], soft, n=96),
            lathe([(0, 0.015), (0.3, 0.015), (0.31, 0.0), (0.3, -0.012), (0, -0.014)], brushed('#d4d6da', 0.24), n=96),
        ]
        bpy.context.view_layer.update()
        for ob in pieces:
            ob.matrix_world = Matrix.Translation((side * 0.72, 0, 0.62)) @ Matrix.Rotation(math.radians(-90 * side), 4, 'Y') @ ob.matrix_world
        tube(rope([(side * 0.73, 0.0, 0.62), (side * 0.88, 0.05, 0.8), (side * 0.86, 0.14, 1.1)], 10), 0.026, chrome)
    band = [(0.86 * math.cos(a), 0.14 + 0.1 * math.sin(a), 1.08 + 0.72 * math.sin(a)) for a in np.linspace(0, math.pi, 40)]
    tube(band, 0.05, soft)
    pad = [(0.8 * math.cos(a), 0.14 + 0.1 * math.sin(a), 1.05 + 0.68 * math.sin(a)) for a in np.linspace(0.6, math.pi - 0.6, 24)]
    tube(pad, 0.085, soft)
    bpy.context.view_layer.update()
    for ob in [o for o in bpy.data.objects if o not in before]:
        # It lies on its back, with the cups up.
        ob.matrix_world = Matrix.Translation(at) @ Matrix.Rotation(math.radians(turn), 4, 'Z') @ Matrix.Rotation(math.radians(74), 4, 'X') @ Matrix.Translation((0, -0.1, -0.62)) @ ob.matrix_world


def coil(path, r=0.075, turns=46, thick=0.021):
    """A curly lead along a line."""
    line = [Vector(p) for p in rope(path, 40)]
    out = []
    for i in range(turns * 14):
        f = i / (turns * 14 - 1) * (len(line) - 1.001)
        k = int(f)
        p = line[k].lerp(line[k + 1], f - k)
        way = (line[k + 1] - line[k]).normalized()
        side = way.cross(Vector((0, 0, 1))).normalized()
        a = 2 * math.pi * i / 14
        out.append(tuple(p + side * r * math.cos(a) + side.cross(way) * r * math.sin(a)))
    tube(out, thick, rubber('#1a1a1c', 0.5))


def pot(at):
    """A basil plant, of course."""
    x, y, z = at
    clay = material('glaze', Base_Color=linear('#f1ede4'), Roughness=0.22, Coat_Weight=0.7, Coat_Roughness=0.06)
    lathe([(0, 0), (0.36, 0), (0.4, 0.03), (0.5, 0.72), (0.52, 0.78), (0.47, 0.78), (0.44, 0.68), (0, 0.66)], clay, at, 128)
    lathe([(0, 0.665), (0.445, 0.67)], material('earth', Base_Color=linear('#2b1d14'), Roughness=1.0), at)
    greens = [
        material('leaf', Base_Color=linear(c), Roughness=0.36, Coat_Weight=0.35, Coat_Roughness=0.2, Subsurface_Weight=0.25, Subsurface_Radius=(0.02, 0.05, 0.01))
        for c in ('#2f8a3c', '#3f9f47', '#54b356', '#277a35')
    ]
    stalk = material('stalk', Base_Color=linear('#6aa84f'), Roughness=0.5)
    rng = np.random.default_rng(9)
    for stem in range(15):
        way, lean = rng.uniform(0, 6.28), rng.uniform(0.05, 0.62)
        tall = rng.uniform(0.55, 1.05) * (1.12 - lean * 0.6)
        foot = np.array([x + 0.2 * math.cos(way) * lean * 1.4, y + 0.2 * math.sin(way) * lean * 1.4, z + 0.66])
        tip = foot + np.array([math.cos(way) * lean, math.sin(way) * lean, tall])
        line = [foot + (tip - foot) * f + np.array([0, 0, 0.1 * math.sin(f * 3.1)]) for f in np.linspace(0, 1, 8)]
        tube([tuple(p) for p in line], 0.014, stalk)
        for level in range(4):
            f = 0.42 + level * 0.19
            at_ = foot + (tip - foot) * f + np.array([0, 0, 0.1 * math.sin(f * 3.1)])
            for k in range(2 if level < 3 else 4):
                a = stem + level * 1.57 + k * (math.pi if level < 3 else math.pi / 2)
                long = (0.36 - level * 0.05) * rng.uniform(0.85, 1.15) if level < 3 else 0.17
                one_leaf(at_, a, long, rng.uniform(0.15, 0.6) if level < 3 else 0.9, greens[int(rng.integers(4))])


def one_leaf(foot, angle, long, rise, mat):
    """Basil's: broad, domed between the veins, and curled under at the tip."""
    out = np.array([math.cos(angle), math.sin(angle), rise])
    out /= np.linalg.norm(out)
    side = np.cross(out, [0, 0, 1])
    side /= np.linalg.norm(side)
    up = np.cross(side, out)
    n, m = 12, 9
    points, faces = [], []
    for i in range(n):
        f = i / (n - 1)
        half = long * 0.36 * math.sin(math.pi * min(1, f * 0.94 + 0.03) ** 0.72) ** 0.8
        spine = foot + out * long * f - np.array([0, 0, 1]) * long * 0.42 * f**2.4
        for k in range(m):
            s = k / (m - 1) * 2 - 1
            dome = 0.05 * long * (1 - abs(s)) * -1.6 + 0.05 * long * math.cos(s * 9) * math.cos(f * 20 + abs(s) * 4) - 0.12 * long * s * s
            points.append(tuple(spine + side * half * s + up * dome))
            if i and k:
                b = i * m + k
                faces.append((b - m - 1, b - m, b, b - 1))
    me = bpy.data.meshes.new('leaf')
    me.from_pydata(points, [], faces)
    me.shade_smooth()
    ob = add(bpy.data.objects.new('leaf', me), mat)
    ob.modifiers.new('round', 'SUBSURF').render_levels = 1


def sleeve():
    """The sleeve on its wooden stand. What is printed on it is the record you play, so the page draws that."""
    x, y = SLEEVE['at']
    size, lean = SLEEVE['size'], math.radians(SLEEVE['lean'])
    ground = -DEEP - 0.15
    ob = box((0, 0, size / 2), (size, 0.055, size), paper('#ece7dc'), 0.008)
    bpy.context.view_layer.update()
    ob.matrix_world = Matrix.Translation((x, y, ground + 0.12)) @ Matrix.Rotation(-lean, 4, 'X') @ ob.matrix_world
    box((x, y - 0.17, ground + 0.13), (1.5, 0.2, 0.26), walnut(), 0.035)
    box((x, y + 0.2, ground + 0.1), (1.5, 0.3, 0.2), walnut(), 0.035)
    box((x, y + 0.62, ground + 0.62), (0.5, 0.09, 1.3), walnut(), 0.03).rotation_euler = (-lean, 0, 0)


def props():
    sleeve()
    pot((1.55, 2.95, -DEEP - 0.15))
    headphones((3.72, -0.05, -DEEP - 0.12), -28)
    g = -DEEP - 0.07
    coil([(3.35, -0.95, g), (3.2, -1.5, g), (3.0, -2.0, g), (2.2, -2.42, g), (1.3, -2.3, g)])
    # From the curls to the headphones, and to the socket in the front.
    tube(rope([(3.35, -0.95, g), (3.3, -0.74, g), (2.98, -0.42, g), (2.66, 0.02, g), (2.66, 0.55, g), (2.98, 0.86, g), (3.26, 0.72, g + 0.06), (3.3, 0.5, g + 0.16)]), 0.024, rubber('#1a1a1c', 0.5))
    tube(rope([(1.3, -2.3, g), (1.1, -2.24, g), (0.95, -2.05, g - 0.0), (0.92, -1.9, -0.3), (0.92, -1.75, -0.28)]), 0.024, rubber('#1a1a1c', 0.5))


# ---- drawing ----
def unseen():
    """What is there already only throws shadows and is mirrored, and takes the shadows of what comes next."""
    flat = [o for o in bpy.data.objects if o.type in ('CURVE', 'FONT')]
    if flat:
        bpy.ops.object.select_all(action='DESELECT')
        for ob in flat:
            ob.select_set(True)
        bpy.context.view_layer.objects.active = flat[0]
        bpy.ops.object.convert(target='MESH')
    for ob in bpy.data.objects:
        if ob.type == 'MESH':
            ob.is_shadow_catcher = True


def look():
    """The camera as numbers: a point times these is where it is in the picture, in parts of its width and height."""
    s = bpy.context.scene
    bpy.context.view_layer.update()
    cam = s.camera
    rows = cam.matrix_world.inverted()
    f = cam.data.lens / cam.data.sensor_width
    shape = s.render.resolution_x / s.render.resolution_y
    x, y, z = rows[0], rows[1], rows[2]
    u = [f * x[i] - 0.5 * z[i] for i in range(4)]
    v = [-f * shape * y[i] - 0.5 * z[i] for i in range(4)]
    d = [-z[i] for i in range(4)]
    k = d[3]
    return [[round(c / k, 7) for c in line] for line in (u, v, d)]


def clean(im):
    """Without the faint haze that is left where nothing is."""
    im.putalpha(im.getchannel('A').point(lambda a: max(0, round((a - HAZE) * 255 / (255 - HAZE)))))
    return im


def bounds(im):
    return im.getchannel('A').point(lambda a: 255 if a > 20 else 0).getbbox()


def cut(im, box_):
    """The part of a picture that has something in it, and where that is: x, y, how wide, and its shape."""
    left, top, right, bottom = box_
    return im.crop(box_), [round(left / WIDE, 5), round(top / HIGH, 5), round((right - left) / WIDE, 5), round((right - left) / (bottom - top), 5)]


def layer(name, out, known, samples, parts, small=0.5):
    """One thing on its own, cut out, with a small version for the home screen."""
    studio(samples)
    base()
    unseen()
    parts()
    im = clean(draw(name))
    im, known[name] = cut(im, bounds(im))
    save(im, f'{out}/{name}', small)


def save(im, path, small):
    im.save(f'{path}.webp', quality=88, method=6)
    im.resize((round(im.width * small), round(im.height * small)), Image.LANCZOS).save(f'{path}-small.webp', quality=86, method=6)


def swings(out, known):
    """The arm at every angle. In between, the page turns the nearest picture a little."""
    frames = []
    for angle in range(0, SWING + 1, STEP * (5 if DRAFT else 1)):
        s = studio(40)
        base()
        record()
        unseen()
        arm(angle)
        s.render.use_border = True
        # Down to the front edge, because that far the arm is mirrored in the lacquer.
        s.render.border_min_x, s.render.border_max_x, s.render.border_min_y, s.render.border_max_y = 0.36, 0.94, 0.08, 1
        frames.append(clean(lighter(draw(f'arm{angle:02}'), 0.6)))
    strip(frames, out, known)


def strip(frames, out, known):
    boxes = np.array([bounds(f) for f in frames])
    whole = [int(v) for v in (*boxes[:, :2].min(0), *boxes[:, 2:].max(0))]
    wide, high = whole[2] - whole[0], whole[3] - whole[1]
    # In rows, because no browser likes a picture of twenty thousand pixels.
    rows = 3
    across = math.ceil(len(frames) / rows)
    sheet = Image.new('RGBA', (wide * across, high * rows))
    for i, f in enumerate(frames):
        im, known['arm'] = cut(f, whole)
        sheet.paste(im, (wide * (i % across), high * (i // across)))
    known['frames'] = dict(count=len(frames), across=across, down=rows)
    # Twenty-one arms take a lot of memory once unpacked, so they are a little smaller than the rest.
    save(sheet.resize((round(sheet.width * 0.75), round(sheet.height * 0.75)), Image.LANCZOS), f'{out}/arm', 0.6)


if __name__ == '__main__':
    out, *only = sys.argv[1:]
    only = only or ['room', 'record', 'fader', 'arm']
    known = json.loads(EYE.read_text()) if EYE.exists() else {}
    if 'room' in only:
        studio(1)
        known |= dict(eye=look(), centre=[*CENTRE, TOP], radius=RECORD, songs=SONGS[::-1], pivot=[*PIVOT, 0.45], reach=REACH, rest=REST, step=STEP, around=AROUND)
        known |= dict(fader=[*FADER, 0.08], travel=TRAVEL, sleeve=SLEEVE | dict(ground=-DEEP - 0.03))
        studio(56, AROUND, (round(WIDE * 1.5), round(HIGH * 1.5)))
        base()
        props()
        floor()
        save(lighter(draw('room')), f'{out}/room', 0.5)
    if 'record' in only:
        layer('record', out, known, 72, record)
    if 'fader' in only:
        layer('knob', out, known, 48, fader)
    if 'arm' in only:
        swings(out, known)
    EYE.write_text(json.dumps(known, indent=1) + '\n')
