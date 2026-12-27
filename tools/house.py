"""Draws the pet's house and its garden in Blender, by day and by night.

pip install bpy pillow numpy, then: python tools/house.py client/public/house
The sky is left out, because the page draws the weather that it really is. Places in the garden are given as parts of the picture in
client/src/pet/house/garden.ts, so keep them the same when you move something here.
"""
import math
import sys

import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector
from PIL import Image

from studio import DRAFT, glow, linear, material

WIDE, HIGH = (800, 500) if DRAFT else (2000, 1250)
SAMPLES = 24 if DRAFT else 56
HOUSE = 1.55
WALL, DEEP, EAVES, RIDGE = 1.5, 1.35, 1.72, 3.12
rng = np.random.default_rng(7)


def coloured(name, rough=0.7, **more):
    """A material that takes its colour from the mesh, so a thousand planks can each have their own."""
    m = material(name, Roughness=rough, **more)
    t = m.node_tree
    c = t.nodes.new('ShaderNodeVertexColor')
    c.layer_name = 'paint'
    t.links.new(c.outputs[0], t.nodes['Principled BSDF'].inputs['Base Color'])
    return m


def mesh(name, points, faces, colours, mat):
    """`colours` has one for each face."""
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(p) for p in points], [], [tuple(f) for f in faces])
    paint = me.color_attributes.new('paint', 'FLOAT_COLOR', 'CORNER')
    per_corner = np.repeat(np.asarray(colours, np.float32), [len(f) for f in faces], axis=0)
    paint.data.foreach_set('color', np.c_[per_corner, np.ones(len(per_corner))].astype(np.float32).ravel())
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    return ob


CUBE = np.array([(x, y, z) for x in (-0.5, 0.5) for y in (-0.5, 0.5) for z in (-0.5, 0.5)])
SIDES = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]


def boxes(name, items, mat, soft=0.012):
    """Many boxes as one thing: each is a middle, a size, a turn in degrees and a colour."""
    points, faces, colours = [], [], []
    for middle, size, turn, colour in items:
        m = Matrix.Translation(middle) @ Euler([math.radians(a) for a in turn]).to_matrix().to_4x4() @ Matrix.Diagonal((*size, 1))
        n = len(points)
        points += [m @ Vector(p) for p in CUBE]
        faces += [[n + i for i in f] for f in SIDES]
        colours += [colour] * 6
    ob = mesh(name, points, faces, colours, mat)
    b = ob.modifiers.new('soft', 'BEVEL')
    b.width, b.segments, b.limit_method = soft, 2, 'ANGLE'
    return ob


def shade(hex_colour, by=0.12):
    return tuple(np.clip(np.array(linear(hex_colour)[:3]) * (1 + rng.uniform(-by, by)), 0, 1))


def ground(x, y):
    """The lawn is a low hill, a little uneven."""
    return -0.018 * np.maximum(0, np.abs(x) - 4) ** 2 - 0.02 * np.maximum(0, y - 2) ** 2 + 0.03 * np.sin(x * 1.7) * np.cos(y * 1.3)


def lawn():
    xs, ys = np.meshgrid(np.linspace(-9, 9, 90), np.linspace(-8, 6.5, 70))
    points = np.c_[xs.ravel(), ys.ravel(), ground(xs, ys).ravel()]
    faces = [(r * 90 + c, r * 90 + c + 1, r * 90 + c + 91, r * 90 + c + 90) for r in range(69) for c in range(89)]
    mesh('soil', points, faces, [linear('#4f7d2c')[:3]] * len(faces), coloured('soil', 0.95))
    n = 26_000 if DRAFT else 150_000
    x, y = rng.uniform(-8.5, 8.5, n), -7.4 + 13.6 * rng.random(n) ** 1.25
    # No grass under the house, and little on the path.
    path = np.abs(x - (HOUSE - 0.1 - 0.12 * np.sin(y * 1.4))) < 0.42
    keep = ~((np.abs(x - HOUSE) < WALL) & (y > -0.05) & (y < 2 * DEEP)) & ~(path & (y < 0) & (y > -4.4) & (rng.random(n) < 0.86))
    x, y = x[keep], y[keep]
    n = len(x)
    high = rng.uniform(0.07, 0.17, n) * (1 + 0.35 * np.sin(x * 2.3 + 1) * np.sin(y * 1.9))
    way, lean, wide = rng.uniform(0, 2 * np.pi, n), rng.uniform(0.02, 0.09, n), rng.uniform(0.008, 0.014, n)
    z = ground(x, y)
    side = np.c_[np.cos(way), np.sin(way), np.zeros(n)] * wide[:, None]
    root = np.c_[x, y, z - 0.01]
    mid = root + np.c_[np.sin(way) * lean * 0.3, np.cos(way) * lean * 0.3, high * 0.6]
    tip = root + np.c_[np.sin(way) * lean, np.cos(way) * lean, high]
    points = np.stack([root - side, root + side, mid + side * 0.7, mid - side * 0.7, tip], 1).reshape(-1, 3)
    at = np.arange(n) * 5
    low = np.stack([at, at + 1, at + 2, at + 3], 1).tolist()
    up = np.stack([at + 3, at + 2, at + 4], 1).tolist()
    a, b = np.array(linear('#5f9a34')[:3]), np.array(linear('#a5cf55')[:3])
    k = np.clip(rng.normal(0.42, 0.24, n) + 0.18 * np.sin(x * 0.9 + y), 0, 1)[:, None]
    c = a * (1 - k) + b * k
    mesh('grass', points, low + up, np.r_[c * 0.8, c * 1.1], coloured('grass', 0.6, Subsurface_Weight=0.0))


def house():
    wood, roof, white = coloured('wood', 0.62), coloured('roof', 0.7), coloured('white', 0.5)
    x0, front = HOUSE, 0.0
    door_w, door_h = 0.62, 1.12
    planks = []
    step = 0.172
    for i in range(20):
        z = 0.12 + i * step
        if z > RIDGE - 0.1:
            break
        half = WALL if z < EAVES else WALL * (RIDGE - z) / (RIDGE - EAVES)
        arch = 0 if z > door_h + door_w else door_w if z < door_h else math.sqrt(max(0, door_w**2 - (z - door_h) ** 2))
        for a, b in ((-half, -arch), (arch, half)) if arch else ((-half, half),):
            planks.append(((x0 + (a + b) / 2, front, z), (b - a, 0.07, step - 0.006), (4, 0, 0), shade('#e9b26e', 0.09)))
        if z < EAVES + 0.1:
            for s in (-1, 1):
                planks.append(((x0 + s * WALL, front + DEEP, z), (0.07, 2 * DEEP, step - 0.006), (0, s * -4, 0), shade('#dca45f', 0.09)))
    boxes('planks', planks, wood)
    # Boards that meet are a hair apart, because two faces in the same place would be drawn black.
    trim = [
        ((x0 + s * (WALL + 0.01), front - 0.03, EAVES / 2), (0.13, 0.13, EAVES), (0, 0, 0), shade('#fff6e6', 0.01)) for s in (-1, 1)
    ]
    # The frame around the door follows its arch.
    for i in range(13):
        a = math.pi * i / 12
        r = door_w + 0.05
        trim.append(((x0 + r * math.cos(a), front - 0.054 - 0.003 * (i % 2), door_h + r * math.sin(a)), (0.13, 0.13, 0.2), (0, -math.degrees(a), 0), shade('#fff6e6', 0.01)))
    for s in (-1, 1):
        trim.append(((x0 + s * (door_w + 0.05), front - 0.05, door_h / 2 + 0.03), (0.13, 0.13, door_h + 0.06), (0, 0, 0), shade('#fff6e6', 0.01)))
    # The boards along the edge of the roof.
    slope = math.degrees(math.atan2(RIDGE - EAVES, WALL))
    long = math.hypot(RIDGE - EAVES, WALL) + 0.34
    for s in (-1, 1):
        mx, mz = x0 + s * (WALL + 0.28) / 2, (RIDGE + EAVES) / 2 - 0.09
        trim.append(((mx, front - 0.53 - 0.004 * s, mz + 0.05), (long, 0.07, 0.21), (0, s * slope, 0), shade('#fff6e6', 0.01)))
    trim.append(((x0, front - 0.1, 0.05), (2 * WALL + 0.3, 0.34, 0.1), (0, 0, 0), shade('#d9c8ae', 0.02)))
    boxes('trim', trim, white, 0.018)
    # Shingles, row over row.
    tiles = []
    rows = 9
    for s in (-1, 1):
        out = Vector((s * math.sin(math.radians(slope)), 0, math.cos(math.radians(slope))))
        down = Vector((s * math.cos(math.radians(slope)), 0, -math.sin(math.radians(slope))))
        for r in range(rows):
            for k in range(13):
                y = front - 0.36 + (k + (0.5 if r % 2 else 0)) * 0.27
                p = Vector((x0, y, RIDGE + 0.05)) + down * ((r + 0.5) * long / rows) + out * (0.03 + 0.012)
                tiles.append((p, (long / rows + 0.09, 0.255, 0.035), (0, s * (slope - 5), rng.uniform(-1.5, 1.5)), shade('#b8432f', 0.16)))
        tiles.append((Vector((x0, front + DEEP - 0.1, RIDGE)) + down * long / 2, (long, 2 * DEEP + 0.5, 0.05), (0, s * slope, 0), shade('#8f3f31', 0)))
    for k in range(12):
        tiles.append(((x0, front - 0.3 + k * 0.28, RIDGE + 0.1), (0.24, 0.27, 0.07), (0, 0, 0), shade('#b04c39', 0.1)))
    boxes('tiles', tiles, roof)
    # Inside: a floor, a back wall and a cushion.
    dark = coloured('inside', 0.9)
    boxes(
        'room',
        [
            ((x0, front + 1.5, 1), (2.6, 0.05, 2.4), (0, 0, 0), shade('#8a5a34', 0)),
            ((x0, front + 0.8, 0.09), (2.7, 1.5, 0.05), (0, 0, 0), shade('#a87446', 0)),
        ],
        dark,
    )
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, location=(x0, front + 0.55, 0.2), scale=(0.62, 0.42, 0.15))
    bpy.context.object.data.materials.append(material('cushion', Base_Color=linear('#e8637a'), Roughness=0.95, Sheen_Weight=0.6))
    bpy.ops.object.shade_smooth()
    # The plate that the name goes on.
    boxes('plate', [((x0, front - 0.09, 2.28), (1.18, 0.07, 0.34), (0, 0, 0), shade('#fff6e6', 0))], white, 0.05)
    # A lantern next to the door.
    boxes(
        'arm',
        [((x0 - 1.08, front - 0.16, 1.52), (0.03, 0.26, 0.03), (0, 0, 0), shade('#2b2b30', 0)), ((x0 - 1.08, front - 0.27, 1.43), (0.17, 0.17, 0.03), (0, 0, 0), shade('#2b2b30', 0)), ((x0 - 1.08, front - 0.27, 1.13), (0.17, 0.17, 0.03), (0, 0, 0), shade('#2b2b30', 0))],
        coloured('iron', 0.4),
        0.006,
    )


def lamps(night):
    bulb = glow('#ffc96b', 14 if night else 0.9)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.06, depth=0.25, location=(HOUSE - 1.08, -0.27, 1.28))
    bpy.context.object.data.materials.append(bulb)
    # A string of small lights between the house and the tree.
    points = [(-3.0 + 3.05 * k / 11, -0.2 - 0.25 * math.sin(k), 2.42 - 0.75 * math.sin(math.pi * k / 11) - 0.35 * k / 11) for k in range(12)]
    curve = bpy.data.curves.new('wire', 'CURVE')
    curve.dimensions, curve.bevel_depth = '3D', 0.006
    s = curve.splines.new('POLY')
    s.points.add(len(points) - 1)
    for p, at in zip(s.points, points):
        p.co = (*at, 1)
    ob = bpy.data.objects.new('wire', curve)
    ob.data.materials.append(material('wire', Base_Color=linear('#2a2a2e'), Roughness=0.6))
    bpy.context.collection.objects.link(ob)
    for x, y, z in points:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=0.045, location=(x, y, z - 0.06))
        bpy.context.object.data.materials.append(bulb)
    if night:
        for at, power, size in (((HOUSE, 0.5, 1.5), 55, 0.3), ((HOUSE - 1.08, -0.55, 1.28), 26, 0.1), ((-1.4, -0.4, 1.7), 34, 1.2)):
            bpy.ops.object.light_add(type='POINT', location=at)
            light = bpy.context.object.data
            light.energy, light.color, light.shadow_soft_size = power, (1, 0.68, 0.34), size


def leaves(middle, size, n, tones, mat):
    """A round cloud of leaves."""
    way = rng.normal(size=(n, 3))
    way /= np.linalg.norm(way, axis=1)[:, None]
    lumps = 1 + 0.16 * np.sin(way[:, 0] * 5 + middle[0]) * np.cos(way[:, 2] * 6) + 0.1 * np.sin(way[:, 1] * 9)
    at = np.array(middle) + way * np.array(size) * (lumps * rng.uniform(0.8, 1.02, n))[:, None]
    turn = way + rng.normal(scale=0.55, size=(n, 3))
    turn /= np.linalg.norm(turn, axis=1)[:, None]
    a = np.cross(turn, rng.normal(size=(n, 3)))
    a /= np.linalg.norm(a, axis=1)[:, None]
    b = np.cross(turn, a)
    long = rng.uniform(0.055, 0.1, n)[:, None]
    points = np.stack([at - a * long, at + b * long * 0.45, at + a * long, at - b * long * 0.45], 1).reshape(-1, 3)
    k = np.arange(n) * 4
    lo, hi = np.array(linear(tones[0])[:3]), np.array(linear(tones[1])[:3])
    mix = np.clip(rng.normal(0.4, 0.2, n) + way[:, 2] * 0.25, 0, 1)[:, None]
    mesh('leaves', points, np.stack([k, k + 1, k + 2, k + 3], 1).tolist(), lo * (1 - mix) + hi * mix, mat)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, location=middle, scale=[s * 0.7 for s in size])
    bpy.context.object.data.materials.append(material('shade', Base_Color=linear('#41702a'), Roughness=1))


def garden():
    leaf = coloured('leaf', 0.55)
    n = 1500 if DRAFT else 7000
    bark = coloured('bark', 0.9)
    bpy.ops.mesh.primitive_cone_add(radius1=0.2, radius2=0.12, depth=2.6, location=(-3.75, 0.9, 1.2), vertices=24)
    bpy.context.object.data.materials.append(material('trunk', Base_Color=linear('#7a5638'), Roughness=0.9))
    for at, size in (((-3.8, 0.9, 3.0), (1.25, 1.1, 1.0)), ((-4.5, 0.8, 2.5), (0.8, 0.8, 0.65)), ((-3.05, 0.7, 2.55), (0.72, 0.7, 0.58))):
        leaves(at, size, n * 2, ('#4f8a2f', '#a9d35c'), leaf)
    for at, size in (((3.55, 0.2, 0.36), (0.62, 0.5, 0.48)), ((4.25, 0.5, 0.3), (0.55, 0.5, 0.42)), ((-0.42, 0.45, 0.26), (0.42, 0.36, 0.36))):
        leaves(at, size, n, ('#3f7a35', '#86bd57'), leaf)
    pickets = []
    for i in range(46):
        x = -7.6 + i * 0.335
        z = float(ground(x, 2.6))
        pickets.append(((x, 2.6, z + 0.42), (0.17, 0.04, 0.95 + 0.03 * rng.normal()), (0, rng.normal() * 0.8, 0), shade('#fdf5e8', 0.03)))
        pickets.append(((x, 2.596, z + 0.92), (0.12, 0.04, 0.12), (0, 45, 0), shade('#fdf5e8', 0.03)))
    for z in (0.28, 0.66):
        pickets += [((-7.6 + i, 2.65, float(ground(-7.6 + i, 2.6)) + z), (1.05, 0.04, 0.08), (0, 0, 0), shade('#f3e8d6', 0.03)) for i in range(16)]
    boxes('fence', pickets, coloured('fence', 0.55), 0.012)
    # The path.
    for i, y in enumerate((-0.42, -0.95, -1.5, -2.08, -2.7, -3.36, -4.05)):
        x = HOUSE - 0.1 - 0.12 * math.sin(y * 1.4) + (0.05 if i % 2 else -0.05)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=14, location=(x, y, float(ground(x, y)) + 0.012), scale=(0.4 + 0.02 * i, 0.24, 0.05))
        bpy.ops.object.shade_smooth()
        bpy.context.object.data.materials.append(material(f'stone{i}', Base_Color=linear(('#cfc8bd', '#c2bbb0', '#d8d1c6')[i % 3]), Roughness=0.85))
    # Flowers.
    petals = coloured('petal', 0.6)
    items = []
    for _ in range(90):
        x, y = rng.uniform(-6.5, 6.5), rng.uniform(-4.6, 1.8)
        if abs(x - HOUSE) < WALL + 0.25 and y > -4.4 and (y > -0.2 or abs(x - HOUSE) < 0.6):
            continue
        z = float(ground(x, y)) + rng.uniform(0.14, 0.2)
        tone = ('#ffffff', '#ffd84d', '#ff9ec2', '#b9a2ff')[rng.integers(4)]
        for k in range(5):
            a = 2 * math.pi * k / 5
            items.append(((x + 0.03 * math.cos(a), y - 0.01, z + 0.03 * math.sin(a)), (0.036, 0.012, 0.03), (0, -math.degrees(a), 0), linear(tone)[:3]))
        items.append(((x, y - 0.02, z), (0.024, 0.02, 0.024), (0, 0, 0), linear('#ffb21e')[:3]))
    boxes('flowers', items, petals, 0.006)
    # The bowl.
    bpy.ops.mesh.primitive_torus_add(major_radius=0.27, minor_radius=0.07, major_segments=64, location=(-0.62, -1.5, 0.12))
    enamel = material('enamel', Base_Color=linear('#3d8bff'), Roughness=0.18, Coat_Weight=0.6)
    bpy.context.object.data.materials.append(enamel)
    bpy.ops.object.shade_smooth()
    bpy.ops.mesh.primitive_cone_add(radius1=0.36, radius2=0.29, depth=0.17, location=(-0.62, -1.5, 0.06), vertices=64)
    bpy.context.object.data.materials.append(enamel)
    bpy.ops.object.shade_smooth()


def light(night):
    s = bpy.context.scene
    world = bpy.data.worlds.new('sky')
    s.world = world
    world.use_nodes = True
    back = world.node_tree.nodes['Background']
    back.inputs[0].default_value = (0.05, 0.085, 0.22, 1) if night else (0.62, 0.78, 1, 1)
    back.inputs[1].default_value = 0.8 if night else 0.95
    bpy.ops.object.light_add(type='SUN', rotation=[math.radians(a) for a in ((48, 0, 34) if night else (44, 0, -38))])
    sun = bpy.context.object.data
    sun.energy, sun.angle = (0.55, 0.05) if night else (3.7, 0.06)
    sun.color = (0.62, 0.74, 1) if night else (1, 0.93, 0.8)


def draw(out, name, night):
    global rng
    rng = np.random.default_rng(7)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.samples, s.cycles.use_denoising, s.cycles.max_bounces = SAMPLES, True, 5
    s.render.film_transparent = True
    s.render.resolution_x, s.render.resolution_y = WIDE, HIGH
    s.view_settings.view_transform = 'AgX'
    s.view_settings.look = 'AgX - Medium High Contrast'
    s.view_settings.exposure = 0.5 if night else 0.35
    lawn()
    house()
    garden()
    lamps(night)
    light(night)
    bpy.ops.object.camera_add(location=(0, -16, 3.0))
    camera = bpy.context.object
    s.camera = camera
    # Ten metres wide where the house stands. It looks straight ahead, so upright things stay upright, and sees more below.
    camera.data.sensor_width, camera.data.lens = 36, 36 * 16 / 10
    camera.rotation_euler = (math.radians(90), 0, 0)
    camera.data.shift_y = -(3.0 - (6.25 / 2 - 1.7)) / 10
    s.render.image_settings.file_format = 'PNG'
    s.render.filepath = f'/tmp/house-{name}.png'
    bpy.ops.render.render(write_still=True)
    im = Image.open(s.render.filepath).convert('RGBA')
    im.save(f'{out}/{name}.webp', quality=80, method=6)
    im.resize((WIDE // 2, HIGH // 2), Image.LANCZOS).save(f'{out}/{name}-small.webp', quality=80, method=6)


if __name__ == '__main__':
    draw(sys.argv[1], 'day', False)
    draw(sys.argv[1], 'night', True)
