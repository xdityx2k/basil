"""Draws paper toss in Blender: the room by day and by night, the bin, the fan and the paper.

pip install bpy pillow numpy, then: python tools/toss.py client/public/toss [room bin fan paper]
Places are the ones of client/src/pages/home/room.ts: metres, with x to the right, y away from you and z up. The room is seen by the same
eye as there, so a ball on the floor of the game is on the floor of the picture.
"""
import math
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector
from PIL import Image

from studio import DRAFT, add, ball, circle, linear, material, metal, paper, plastic, rounded, slab, smooth, stage, tube
from turntable import walnut

EYE, BACK, FOCAL, HORIZON = 1.42, 2.3, 1.32, 0.3
WALL, HALF = 6.4, 9.0
# The window is off to the left, where only its light is seen.
WINDOW = -6.2
BIN_HIGH, BIN_TOP, BIN_FOOT = 0.72, 0.35, 0.26
# How far down you look at the bin: its opening is this much less high than it is wide.
OPENING = 0.3
FRAMES = 24


def set_up(wide, high, samples, clear):
    stage('#ffffff', '#ffffff')
    s = bpy.context.scene
    for ob in [o for o in s.objects if o.type == 'MESH']:
        bpy.data.objects.remove(ob)
    s.render.film_transparent = clear
    by = 0.4 if DRAFT else 1
    s.render.resolution_x, s.render.resolution_y = round(wide * by), round(high * by)
    s.cycles.samples = 16 if DRAFT else samples
    return s


def lamps_off(s):
    for ob in [o for o in s.objects if o.type == 'LIGHT']:
        bpy.data.objects.remove(ob)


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


def save(s, path, quality=88):
    s.render.filepath = '/tmp/toss.png'
    bpy.ops.render.render(write_still=True)
    im = Image.open('/tmp/toss.png')
    (im if s.render.film_transparent else im.convert('RGB')).save(path, quality=quality, method=6)


# ---- the room ----
def boards():
    """Oak planks that run away from you, each a little different."""
    m = material('boards', Roughness=0.42, Coat_Weight=0.25, Coat_Roughness=0.25)
    t = m.node_tree
    p = t.nodes['Principled BSDF']
    pos, swap, brick, stretch, grain, mix, bump = (
        t.nodes.new('ShaderNode' + k) for k in ('NewGeometry', 'Mapping', 'TexBrick', 'Mapping', 'TexNoise', 'MixRGB', 'Bump')
    )
    swap.inputs['Rotation'].default_value = (0, 0, math.pi / 2)
    brick.inputs['Scale'].default_value = 1
    brick.inputs['Brick Width'].default_value, brick.inputs['Row Height'].default_value = 2.1, 0.24
    brick.inputs['Mortar Size'].default_value = 0.0035
    brick.inputs['Color1'].default_value, brick.inputs['Color2'].default_value = linear('#dcb88c'), linear('#c69c6c')
    brick.inputs['Mortar'].default_value = linear('#7d5a38')
    stretch.inputs['Scale'].default_value = (11, 0.8, 1)
    grain.inputs['Scale'].default_value, grain.inputs['Detail'].default_value = 3, 6
    mix.blend_type, mix.inputs[0].default_value = 'MULTIPLY', 0.3
    bump.inputs['Strength'].default_value, bump.inputs['Distance'].default_value = 0.12, 0.01
    for a, b in (
        (pos.outputs['Position'], swap.inputs['Vector']),
        (swap.outputs[0], brick.inputs['Vector']),
        (pos.outputs['Position'], stretch.inputs['Vector']),
        (stretch.outputs[0], grain.inputs['Vector']),
        (brick.outputs['Color'], mix.inputs[1]),
        (grain.outputs[0], mix.inputs[2]),
        (mix.outputs[0], p.inputs['Base Color']),
        (grain.outputs[0], bump.inputs['Height']),
        (bump.outputs[0], p.inputs['Normal']),
    ):
        t.links.new(a, b)
    return m


def plant(at, high):
    """A fig in a pot: a few stems with broad leaves."""
    x, y = at
    lathe([(0, 0.02), (0.2, 0.02), (0.26, 0.4), (0.27, 0.43), (0.235, 0.43), (0.23, 0.36), (0, 0.36)], plastic('#f4f1ea', 0.6, 0.1), (x, y, 0))
    leaf = [material('leaf', Base_Color=linear(c), Roughness=0.42, Coat_Weight=0.2) for c in ('#3f8f4d', '#2f7a43', '#57a55a')]
    bark = paper('#7a5a3c')
    rng = np.random.default_rng(4)
    for stem in range(5):
        way = stem * 2.4 + 0.4
        lean = rng.uniform(0.08, 0.36)
        tall = high * rng.uniform(0.7, 1)
        path = [(x + math.cos(way) * lean * f**1.6, y + math.sin(way) * lean * f**1.6, 0.36 + tall * f) for f in np.linspace(0, 1, 9)]
        tube(path, 0.012, bark)
        for k in range(9):
            f = 0.3 + 0.7 * k / 8
            foot = Vector(path[min(8, round(f * 8))])
            angle = k * 2.4 + stem
            long, wide = rng.uniform(0.2, 0.3), rng.uniform(0.09, 0.13)
            out = Vector((math.cos(angle), math.sin(angle), rng.uniform(0.15, 0.7))).normalized()
            side = out.cross(Vector((0, 0, 1))).normalized()
            up = side.cross(out)
            n = 9
            points, faces = [], []
            for i, along in enumerate(np.linspace(0, 1, n)):
                half = wide * math.sin(math.pi * along**0.75) + 0.002
                spine = foot + out * long * along - Vector((0, 0, 0.12)) * along**2
                points += [spine - side * half + up * half * 0.25, spine, spine + side * half + up * half * 0.25]
                if i:
                    b = i * 3
                    faces += [(b - 3, b - 2, b + 1, b), (b - 2, b - 1, b + 2, b + 1)]
            me = bpy.data.meshes.new('leaf')
            me.from_pydata([tuple(p) for p in points], [], faces)
            me.shade_smooth()
            ob = add(bpy.data.objects.new('leaf', me), leaf[int(rng.integers(3))])
            ob.modifiers.new('round', 'SUBSURF').render_levels = 1


def shelf(x, night):
    """A low cupboard with books, a lamp and a clock."""
    oak, white = walnut(), plastic('#f7f5f0', 0.5, 0.15)
    y = WALL - 0.24
    box((x, y, 0.42), (2.3, 0.44, 0.6), white, 0.02)
    for i in (-1, 0, 1):
        box((x + i * 0.755, y - 0.225, 0.42), (0.735, 0.02, 0.56), white, 0.008)
        ball(0.018, metal('#d9b26a'), (x + i * 0.755 + 0.27, y - 0.25, 0.56))
    box((x, y, 0.735), (2.36, 0.48, 0.035), oak, 0.01)
    for sx in (-1, 1):
        for sy in (-1, 1):
            box((x + sx * 1.02, y + sy * 0.15, 0.06), (0.04, 0.04, 0.12), oak, 0.005)
    colours = ['#e4572e', '#2e86ab', '#f3a712', '#3b3b58', '#76b39d', '#f7f3e9', '#d7263d', '#5c6bc0']
    left = x - 1.0
    for i, colour in enumerate(colours):
        wide, high = 0.045 + (i * 37 % 5) * 0.008, 0.27 + (i * 53 % 7) * 0.014
        box((left + wide / 2, y, 0.755 + high / 2), (wide, 0.2, high), paper(colour), 0.004)
        left += wide + 0.004
    # The lamp: a round foot, a stem and a shade that glows at night.
    lathe([(0, 0.755), (0.1, 0.755), (0.1, 0.775), (0.012, 0.785), (0.012, 1.1)], metal('#d9b26a'), (x + 0.72, y, 0))
    lit = material('shade', Base_Color=linear('#fff3dc'), Roughness=0.8, Emission_Color=linear('#ffc676'), Emission_Strength=5.5 if night else 0.15)
    lathe([(0.19, 1.05), (0.12, 1.32)], lit, (x + 0.72, y, 0))
    if night:
        lamp('POINT', (x + 0.72, y - 0.1, 1.2), (x, 0, 0), 46, 0.1, '#ffb765')


def picture(x, z, wide, high, colour, shapes):
    y = WALL - 0.03
    box((x, y, z), (wide + 0.07, 0.04, high + 0.07), walnut(), 0.006)
    slab(rounded(wide, high, 0.004), paper(colour), 0, 0.01, 0.002, (90, 0, 0), (x, y - 0.02)).location.z = z
    for outline, c in shapes:
        slab(outline, paper(c), 0, 0.012, 0.002, (90, 0, 0), (x, y - 0.026)).location.z = z


def room(night):
    s = set_up(2400, 940, 40, False)
    lamps_off(s)
    cam = s.camera
    cam.data.type, cam.data.sensor_fit = 'PERSP', 'VERTICAL'
    cam.data.sensor_height, cam.data.lens = 24, 24 * FOCAL
    cam.data.shift_y = HORIZON - 0.5
    cam.location, cam.rotation_euler = (0, -BACK, EYE), (math.pi / 2, 0, 0)
    wall = material('wall', Base_Color=linear('#a8c8e4' if not night else '#7f98c4'), Roughness=0.9)
    box((0, 1, -0.05), (2 * HALF + 0.4, 12, 0.1), boards(), 0.001)
    box((0, WALL + 0.05, 2), (2 * HALF + 0.4, 0.1, 4.4), wall, 0.001)
    for side in (-1, 1):
        box((side * HALF, 1, 2), (0.1, 12, 4.4), wall, 0.001).visible_shadow = False
    white = plastic('#ffffff', 0.45, 0.2)
    box((0, WALL - 0.015, 0.09), (2 * HALF, 0.03, 0.18), white, 0.006)
    # A rug lies under the bin.
    slab(rounded(3.3, 2.7, 0.5), material('rug', Base_Color=linear('#d9cdb8'), Roughness=1.0, Sheen_Weight=0.6), 0, 0.02, 0.008, at=(0, 3.2))
    slab(rounded(3.0, 2.4, 0.4), material('rug', Base_Color=linear('#cbbda5'), Roughness=1.0, Sheen_Weight=0.6), 0.004, 0.02, 0.004, at=(0, 3.2))
    plant((-2.55, 5.55), 1.25)
    shelf(2.75, night)
    picture(-1.2, 1.75, 0.62, 0.82, '#fff8ec', [(circle(0.19, 0, 0.08), '#ef5b3f'), (rounded(0.62, 0.16, 0.002, 0, -0.33), '#2f4b8f')])
    picture(-0.42, 1.86, 0.5, 0.5, '#22315c', [(circle(0.13, 0.05, 0.03), '#ffd166')])
    shut = material('shut', Base_Color=(0, 0, 0, 1))
    bars = [((WINDOW, y, 2.3), (0.1, 0.14, 2.8)) for y in (1.6, 2.75, 3.9, 5.05)]
    bars += [((WINDOW, 3.3, z), (0.1, 3.7, 0.12)) for z in (0.9, 2.05, 3.2)]
    bars += [((WINDOW, -2, 2), (0.1, 7, 4.4)), ((WINDOW, 6.1, 2), (0.1, 2, 4.4)), ((WINDOW, 3.3, 0.4), (0.1, 3.7, 1))]
    for middle, size in bars:
        ob = box(middle, size, shut, 0.001)
        ob.visible_camera = ob.visible_glossy = ob.visible_diffuse = False
    world = s.world.node_tree.nodes['Background'].inputs
    if night:
        world[1].default_value = 0.12
        lamp('SUN', (-6, 1.4, 5), (0, 3.6, 0), 1.3, 0.02, '#9db8ff')
        lamp('AREA', (0, -1, 4.6), (0, 4, 0), 60, 6, '#7f97e8')
    else:
        world[1].default_value = 0.5
        lamp('SUN', (-6, 1.4, 5), (0, 3.6, 0), 3.6, 0.012, '#ffe9c8')
        lamp('AREA', (0, 0, 4.8), (0, 4, 0), 190, 6, '#fff6ea')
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


def grille(blue, front):
    """One side of the cage: rings with fine spokes, bulging outwards."""
    wire = metal('#eef1f5', 0.3)
    deep = 0.085 * (1 if front else -0.8)
    bulge = lambda r: deep * (1 - (r / 0.33) ** 2.6)
    for r in (0.1, 0.2, 0.28, 0.33):
        tube([(r * math.cos(t), -bulge(r), r * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 72, endpoint=False)], 0.0045 if r < 0.33 else 0.011, wire, True)
    for i in range(44):
        a = 2 * math.pi * i / 44
        tube([(r * math.cos(a), -bulge(r), r * math.sin(a)) for r in np.linspace(0.06, 0.33, 9)], 0.0022, wire)
    if front:
        ob = slab(circle(0.066), blue, 0, 0.02, 0.006, (90, 0, 0))
        ob.location = (0, -deep - 0.005, 0)


def fan(part):
    """Seen from the side it blows to. The blades are drawn from the front, because the page turns them and then makes them narrow."""
    s = set_up(700, 1160 if part != 'blades' else 700, 80, True)
    lights(s)
    white, blue = plastic('#f6f7f9', 0.3, 0.5), plastic('#3b82f6', 0.25, 0.6)
    # The head is at the origin, and the floor 0.86 m below it. The picture is 0.8 m wide.
    if part == 'blades':
        look_down(s, 0.8, 0.8, (0, 0, 0))
        s.camera.location, s.camera.rotation_euler = (0, -6, 0), (math.pi / 2, 0, 0)
        for i in range(5):
            a = i * 2 * math.pi / 5
            outline = [(0.03, -0.03), (0.12, -0.12), (0.24, -0.15), (0.3, -0.05), (0.28, 0.07), (0.17, 0.08), (0.04, 0.03)]
            ob = slab(smooth(outline, 3), blue, 0, 0.012, 0.004)
            ob.matrix_world = blade_at(a)
        ball(0.05, blue, (0, -0.01, 0), (1, 0.8, 1))
        return s
    turn = math.acos(0.62)
    look_down(s, 0.8, 0.8 * 1160 / 700, (0, 0, -0.32), turn)
    if part == 'front':
        grille(blue, True)
        return s
    lathe([(0, -0.86), (0.2, -0.86), (0.2, -0.835), (0.17, -0.815), (0.035, -0.8), (0.024, -0.78), (0.02, -0.3), (0.02, 0)], white, (0, 0.1, 0))
    ob = lathe([(0, 0), (0.07, 0.0), (0.085, 0.03), (0.08, 0.15), (0.05, 0.2), (0, 0.21)], white, (0, 0.02, 0))
    ob.rotation_euler = (-math.pi / 2, 0, 0)
    grille(blue, False)
    return s


def blade_at(a):
    return Matrix.Rotation(a, 4, 'Y') @ Matrix.Rotation(math.radians(90), 4, 'X') @ Matrix.Rotation(math.radians(18), 4, 'X')


def crumpled():
    """A sheet squeezed into a ball: flat sides that meet in sharp edges, with creases across them."""
    rng = np.random.default_rng(11)
    ways = lambda n: [Vector(v).normalized() for v in rng.normal(size=(n, 3))]
    sides = [(w, rng.uniform(0.86, 1.0)) for w in ways(46)]
    creases = [(w, rng.uniform(1.1, 2.6), rng.uniform(0, 1), rng.uniform(0.02, 0.05)) for w in ways(16)]
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=7, radius=1)
    ob = bpy.context.object
    for v in ob.data.vertices:
        p = v.co.normalized()
        far = min(d / max(0.05, w.dot(p)) for w, d in sides)
        far = min(far, 1.06)
        for w, often, start, deep in creases:
            far -= deep * abs((w.dot(p) * often + start) % 1 - 0.5) * 2
        v.co = p * (far + 0.17)
    sheet = material('sheet', Base_Color=linear('#f4f3ee'), Roughness=0.9)
    add(ob, sheet)
    return ob


def balls(path):
    side = 176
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
