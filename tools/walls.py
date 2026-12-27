"""Makes the wallpapers in Blender: cloth, paper, petals and stones, close up and softly lit, so that a window on top stays easy to read.

pip install -r tools/requirements.txt, then: python tools/walls.py client/public/walls [silk petal tide mist pebbles ink ember]
Every one is written twice: for the desk, and small for choosing it in Settings.
"""
import math
import sys

import bpy
import numpy as np
from PIL import Image

from studio import DRAFT, add, lamp, linear, material, stage

WIDE, HIGH = 2560, 1440
SMALL = 360


def set_up(sky=0.4, exposure=0.0, look='AgX - Medium High Contrast'):
    stage('#ffffff', '#ffffff')
    s = bpy.context.scene
    for ob in [o for o in s.objects if o.type in ('MESH', 'LIGHT')]:
        bpy.data.objects.remove(ob)
    by = 0.25 if DRAFT else 1
    s.render.film_transparent = False
    s.render.resolution_x, s.render.resolution_y = round(WIDE * by), round(HIGH * by)
    s.cycles.samples = 24 if DRAFT else 30
    s.view_settings.view_transform, s.view_settings.look, s.view_settings.exposure = 'AgX', look, exposure
    s.world.node_tree.nodes['Background'].inputs[1].default_value = sky
    # Straight from above, over a table 16 wide and 9 high.
    cam = s.camera
    cam.data.type, cam.data.sensor_fit = 'PERSP', 'HORIZONTAL'
    cam.data.sensor_width, cam.data.lens = 36, 60
    cam.location, cam.rotation_euler = (0, 0, 60 / 36 * 16), (0, 0, 0)
    return s


def noise(x, y, seed, octaves=1):
    """Slow, smooth ups and downs."""
    rng = np.random.default_rng(seed)
    out = np.zeros_like(x)
    for o in range(octaves):
        for _ in range(7):
            a, way, phase = 2 ** -o, rng.uniform(0, 2 * math.pi), rng.uniform(0, 2 * math.pi)
            k = rng.uniform(0.5, 1.2) * 2**o
            out += a * np.sin(k * (x * math.cos(way) + y * math.sin(way)) + phase)
    return out / 7


def sheet(height, mat, n=900, wide=19, high=11.5):
    """A cloth over the table. `height` is given where every point is."""
    x, y = np.meshgrid(np.linspace(-wide / 2, wide / 2, n), np.linspace(-high / 2, high / 2, round(n * high / wide)))
    z = height(x, y)
    rows, across = x.shape
    i = np.arange(rows * across).reshape(rows, across)
    faces = np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
    me = bpy.data.meshes.new('sheet')
    me.from_pydata(np.stack([x, y, z], -1).reshape(-1, 3), [], faces)
    me.shade_smooth()
    return add(bpy.data.objects.new('sheet', me), mat)


def shaded(colours, way=(1, 0.35), **inputs):
    """A material that goes from one colour to the next across the table."""
    m = material('shaded', **inputs)
    t = m.node_tree
    pos, dot, reach, ramp = (t.nodes.new('ShaderNode' + k) for k in ('NewGeometry', 'VectorMath', 'MapRange', 'ValToRGB'))
    dot.operation = 'DOT_PRODUCT'
    dot.inputs[1].default_value = (*way, 0)
    far = abs(way[0]) * 8 + abs(way[1]) * 4.5
    reach.inputs[1].default_value, reach.inputs[2].default_value = -far, far
    ramp.color_ramp.interpolation = 'EASE'
    e = ramp.color_ramp.elements
    while len(e) < len(colours):
        e.new(0.5)
    for i, c in enumerate(colours):
        e[i].position, e[i].color = i / (len(colours) - 1), linear(c)
    for a, b in (
        (pos.outputs['Position'], dot.inputs[0]),
        (dot.outputs['Value'], reach.inputs[0]),
        (reach.outputs[0], ramp.inputs[0]),
        (ramp.outputs[0], t.nodes['Principled BSDF'].inputs['Base Color']),
    ):
        t.links.new(a, b)
    return m


def folds(x, y, seed, close=1.0, deep=1.0, way=0.55):
    """Cloth that was pushed together: long folds that bend, sharper on top than below."""
    u = x * math.cos(way) + y * math.sin(way)
    v = -x * math.sin(way) + y * math.cos(way)
    bend = 1.5 * noise(u * 0.32, v * 0.32, seed) + 0.6 * noise(u * 0.7, v * 0.5, seed + 1)
    wave = np.sin(close * 1.25 * v + 2.4 * bend)
    more = np.sin(close * 2.3 * v + 3.1 * bend + 1.3) * (0.5 + 0.5 * noise(u * 0.4, v * 0.4, seed + 2))
    return deep * (0.62 * (1 - np.abs(wave) ** 1.25) + 0.24 * more + 0.35 * noise(u * 0.5, v * 0.5, seed + 3))


def silk():
    s = set_up(0.55, 0.55)
    m = shaded(['#fbe3c8', '#f7bd9c', '#ec9088', '#d78bb0'], Roughness=0.42, Sheen_Weight=0.8, Sheen_Roughness=0.4)
    sheet(lambda x, y: folds(x, y, 4, 0.8, 1.15), m)
    lamp('AREA', (-9, 6, 6), (0, 0, 0), 1500, 5, '#fff1e2')
    lamp('AREA', (9, -5, 8), (0, 0, 0), 420, 8, '#ffd9e6')
    return s


def ink():
    s = set_up(0.03, 0.2)
    m = shaded(['#0a0d1c', '#10163a', '#1a1440'], Roughness=0.3, Sheen_Weight=0.3, Coat_Weight=0.25, Coat_Roughness=0.3)
    sheet(lambda x, y: folds(x, y, 11, 0.75, 1.25, 0.9), m)
    lamp('AREA', (-10, 3, 4), (0, 0, 0), 2300, 4, '#4b6bff')
    lamp('AREA', (9, 6, 5), (1, 0, 0), 1100, 4, '#b04bff')
    lamp('AREA', (4, -9, 4), (0, 0, 0), 420, 3, '#33c6ff')
    return s


def ember():
    s = set_up(0.03, 0.2)
    m = shaded(['#120808', '#2a0d0a', '#1a0a12'], Roughness=0.32, Sheen_Weight=0.35, Coat_Weight=0.2, Coat_Roughness=0.3)
    sheet(lambda x, y: folds(x, y, 23, 0.7, 1.25, -0.5), m)
    lamp('AREA', (-10, -2, 4), (0, 0, 0), 2200, 4, '#ff5a2a')
    lamp('AREA', (8, 7, 5), (1, 0, 0), 1200, 4, '#ff9a3c')
    lamp('AREA', (9, -7, 4), (0, 0, 0), 500, 3, '#ff3d7a')
    return s


def cut(edge, z, mat, deep=0.09):
    """A sheet of card over the lower part of the table, cut along `edge`."""
    xs = np.linspace(-9.6, 9.6, 260)
    top = [(x, float(y), 0) for x, y in zip(xs, edge(xs))]
    me = bpy.data.meshes.new('card')
    n = len(top)
    points = [(x, y, z + deep) for x, y, _ in top] + [(x, -7, z + deep) for x, _, _ in top]
    points += [(x, y, z) for x, y, _ in top] + [(x, -7, z) for x, _, _ in top]
    faces = [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)] + [(2 * n + i, 2 * n + i + 1, i + 1, i) for i in range(n - 1)]
    me.from_pydata(points, [], faces)
    ob = add(bpy.data.objects.new('card', me), mat)
    b = ob.modifiers.new('soft', 'BEVEL')
    b.width, b.segments, b.limit_method, b.angle_limit = 0.035, 3, 'ANGLE', math.radians(50)
    return ob


def tide():
    s = set_up(0.6, 0.15)
    colours = ['#dff3f2', '#b9e4e6', '#86cfdc', '#55b2d2', '#3390c4', '#2470ad', '#1b5492', '#163f78']
    sheet(lambda x, y: 0 * x, material('back', Base_Color=linear('#f2faf7'), Roughness=0.9), n=20)
    for i, c in enumerate(colours):
        rng = np.random.default_rng(60 + i)
        a, b, p, q = rng.uniform(0.35, 0.8), rng.uniform(0.12, 0.3), rng.uniform(0, 6), rng.uniform(0, 6)
        edge = lambda x, i=i, a=a, b=b, p=p, q=q: 3.9 - i * 1.02 + 0.16 * x * math.cos(i) + a * np.sin(0.42 * x + p) + b * np.sin(1.05 * x + q)
        cut(edge, 0.1 + i * 0.3, shaded([c, colours[max(0, i - 1)]], (0.2, 1), Roughness=0.8))
    lamp('AREA', (-7, 9, 11), (0, 0, 0), 1700, 3, '#ffffff')
    lamp('AREA', (9, -3, 12), (0, 0, 0), 500, 8, '#dff1ff')
    return s


def petal():
    s = set_up(0.6, 0.2)
    rng = np.random.default_rng(3)
    colours = ['#fbe9f1', '#f6cfe0', '#efb3d0', '#dba2dc', '#c5a0ea', '#f9dfe0']
    for i in range(26):
        n = 90
        u, v = np.meshgrid(np.linspace(0, 1, n), np.linspace(-1, 1, n))
        long, wide = rng.uniform(5, 7.5), rng.uniform(2.6, 4.2)
        half = np.sin(np.pi * np.clip(u, 0, 1) ** 0.72) ** 0.62
        x, y = u * long, v * half * wide / 2
        z = 1.1 * np.sin(np.pi * u * 0.9) - 0.42 * (v * half) ** 2 * wide * 0.5 + 0.05 * np.sin(6 * v + 5 * u + i)
        a = rng.uniform(0, 2 * math.pi)
        ox, oy = rng.uniform(-8.5, 8.5), rng.uniform(-5, 5)
        px, py = ox + x * math.cos(a) - y * math.sin(a), oy + x * math.sin(a) + y * math.cos(a)
        me = bpy.data.meshes.new('petal')
        k = np.arange(n * n).reshape(n, n)
        me.from_pydata(
            np.stack([px, py, z + i * 0.13], -1).reshape(-1, 3), [], np.stack([k[:-1, :-1], k[:-1, 1:], k[1:, 1:], k[1:, :-1]], -1).reshape(-1, 4)
        )
        me.shade_smooth()
        m = shaded([colours[i % 6], colours[(i + 2) % 6]], (math.cos(a), math.sin(a)), Roughness=0.55, Sheen_Weight=0.6, Subsurface_Weight=0.35)
        m.node_tree.nodes['Principled BSDF'].inputs['Subsurface Radius'].default_value = (0.6, 0.25, 0.35)
        ob = add(bpy.data.objects.new('petal', me), m)
        ob.modifiers.new('thick', 'SOLIDIFY').thickness = 0.03
    sheet(lambda x, y: 0 * x - 0.6, material('back', Base_Color=linear('#f3c4d8'), Roughness=0.9), n=20)
    lamp('AREA', (-8, 7, 11), (0, 0, 0), 1700, 4, '#fff4ee')
    lamp('AREA', (9, -5, 10), (0, 0, 0), 600, 8, '#e5d8ff')
    return s


def pebbles():
    s = set_up(0.6, 0.15)
    rng = np.random.default_rng(12)
    colours = ['#f4efe6', '#e8dccb', '#d6c5b2', '#c9d2c4', '#a9b8a6', '#f1cfbb', '#8d9a92', '#fbf8f2']
    placed = []
    for r0 in (1.5, 1.15, 0.85, 0.6, 0.42, 0.3):
        for _ in range(900):
            x, y, r = rng.uniform(-9.5, 9.5), rng.uniform(-6, 6), r0 * rng.uniform(0.86, 1.12)
            if all((x - a) ** 2 + (y - b) ** 2 > (0.985 * (r + c)) ** 2 for a, b, c in placed):
                placed.append((x, y, r))
    for i, (x, y, r) in enumerate(placed):
        m = material('stone', Base_Color=linear(colours[rng.integers(len(colours))]), Roughness=0.5, Coat_Weight=0.15, Coat_Roughness=0.35)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=72, ring_count=36, radius=r)
        ob = bpy.context.object
        bpy.ops.object.shade_smooth()
        ob.scale = (1, 1, 0.62)
        add(ob, m, (x, y, r * 0.5))
    sheet(lambda x, y: 0 * x - 0.05, material('back', Base_Color=linear('#cfc4b4'), Roughness=0.9), n=20)
    lamp('AREA', (-8, 8, 9), (0, 0, 0), 1500, 4, '#fff6ea')
    lamp('AREA', (9, -4, 9), (0, 0, 0), 450, 8, '#e6eeff')
    return s


def mist():
    """Hills behind hills in the morning. Painted, because fog is all there is to it."""
    by = 0.25 if DRAFT else 1
    w, h = round(WIDE * by), round(HIGH * by)
    x, y = np.meshgrid(np.linspace(0, 16, w), np.linspace(0, 1, h))
    tone = lambda c: np.array([int(c[i : i + 2], 16) for i in (1, 3, 5)], float)
    ease = lambda t: np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1))
    im = tone('#8fb0cf') + (tone('#fbe3cf') - tone('#8fb0cf')) * ease(y / 0.62)[..., None]
    sun = np.exp(-(((x - 11.2) / 2.6) ** 2 + ((y - 0.4) / 0.2) ** 2))
    im += (tone('#fff4dc') - im) * (0.85 * sun)[..., None]
    for i in range(7):
        far = 1 - i / 6
        rough = 0.030 + 0.012 * i
        ridge = lambda octaves: 0.40 + 0.088 * i - rough * 2.1 * noise(x * (0.55 + 0.1 * i), 0 * x, 30 + i, octaves) - 0.02 * math.cos(i)
        top = ridge(4)
        near = tone('#2d4a5e') * (1 - far) + tone('#c4cfd9') * far
        # Fog lies level in the valleys, whatever the ridge above it does.
        fog = near + (tone('#f3e4d8') - near) * (0.8 * ease((y - 0.35 * ridge(1) - 0.65 * (0.42 + 0.088 * i)) / 0.3))[..., None]
        edge = np.clip((y - top) * h / (1.6 * max(by, 0.5)), 0, 1)[..., None]
        im = im * (1 - edge) + fog * edge
    grain = np.random.default_rng(1).normal(0, 1.1, (h, w, 1))
    return Image.fromarray(np.clip(im + grain, 0, 255).astype('uint8'))


WALLS = dict(silk=silk, petal=petal, tide=tide, mist=mist, pebbles=pebbles, ink=ink, ember=ember)

if __name__ == '__main__':
    out, *only = sys.argv[1:]
    for name in only or WALLS:
        made = WALLS[name]()
        if not isinstance(made, Image.Image):
            made.render.filepath = f'/tmp/wall-{name}.png'
            bpy.ops.render.render(write_still=True)
            made = Image.open(made.render.filepath).convert('RGB')
        made.save(f'{out}/{name}.webp', quality=86, method=6)
        made.resize((SMALL, round(SMALL * HIGH / WIDE)), Image.LANCZOS).save(f'{out}/{name}-small.webp', quality=84, method=6)
        print('HUNG', name, flush=True)
