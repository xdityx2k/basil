# The faces people can be: everything that grows in a kitchen garden, each with a mood of its own.
# python tools/faces.py client/public/faces [chilli garlic …]. DRAFT=1 is quick and rough.
import math
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from PIL import Image

sys.path.insert(0, str(Path(__file__).parent))
from studio import DRAFT, add, ball, lamp, lathe, linear, material, slab, smooth, stage, tube  # fmt: skip

SIZE, SAVED = 200 if DRAFT else 384, 192


def studio():
    stage('#ffffff', '#ffffff')
    s = bpy.context.scene
    for ob in [o for o in s.objects if o.type in ('MESH', 'LIGHT')]:
        bpy.data.objects.remove(ob)
    s.cycles.samples = 20 if DRAFT else 56
    s.render.film_transparent = True
    s.render.resolution_x = s.render.resolution_y = SIZE
    s.view_settings.view_transform, s.view_settings.look = 'Standard', 'None'
    s.view_settings.exposure = -0.12
    cam = s.camera
    cam.data.type, cam.data.lens, cam.data.sensor_width = 'PERSP', 108, 36
    cam.location = (0, -7.4, 0.35)
    cam.rotation_euler = (Vector((0, 0, 0)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    t = s.world.node_tree
    for link in list(t.nodes['Background'].inputs[0].links):
        t.links.remove(link)
    t.nodes['Background'].inputs[0].default_value = linear('#eef3ff')
    t.nodes['Background'].inputs[1].default_value = 0.6
    lamp('AREA', (-3.2, -4.2, 4.6), (0, 0, 0), 360, 2.4, '#fff3e2')
    lamp('AREA', (4, -2.5, 1.0), (0, 0, 0), 70, 2.4, '#dfeaff')
    lamp('AREA', (1.5, 4.5, 3.5), (0, 0, 0.2), 260, 1.6, '#ffffff')


def skin(color, rough=0.32, soft=0.18):
    return material('skin', Base_Color=linear(color), Roughness=rough, Coat_Weight=0.45, Coat_Roughness=0.12, Subsurface_Weight=soft, Subsurface_Radius=(0.3, 0.18, 0.1))


def matt(color, rough=0.6):
    return material('matt', Base_Color=linear(color), Roughness=rough)


def egg(points, mat, n=96, at=(0, 0, 0), times=3):
    """A round body from a few radii and heights."""
    low, high = points[0], points[-1]
    line = smooth(points, times, closed=False)
    return lathe([low, *line, high], mat, at, n)


def sprig(points, r, mat):
    p = np.array(points, float)
    line = [p[0]]
    for a, b, c, d in zip([p[0], *p], p, p[1:], [*p[2:], p[-1]]):
        for t in np.linspace(0, 1, 8)[1:]:
            line.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t**2 + (3 * b - a - 3 * c + d) * t**3))
    return tube([tuple(q) for q in line], r, mat)


def leaf(foot, tip, wide, mat, bend=0.2, front=0.0):
    """A leaf from foot to tip, hollow like a spoon and turned to you."""
    foot, tip = np.array(foot, float), np.array(tip, float)
    along = tip - foot
    side = np.cross(along, [0, -1, front])
    side /= np.linalg.norm(side)
    points, faces, n, m = [], [], 14, 7
    for i in range(n):
        f = i / (n - 1)
        half = wide * math.sin(math.pi * min(1, 0.04 + 0.95 * f) ** 0.8)
        for k in range(m):
            v = k / (m - 1) * 2 - 1
            q = foot + along * f + side * half * v
            q[1] -= bend * math.sin(f * math.pi) - 0.35 * half * v * v
            points.append(tuple(q))
            if i and k:
                b = i * m + k
                faces.append((b - m - 1, b - m, b, b - 1))
    me = bpy.data.meshes.new('leaf')
    me.from_pydata(points, [], faces)
    me.shade_smooth()
    ob = add(bpy.data.objects.new('leaf', me), mat)
    thick = ob.modifiers.new('thick', 'SOLIDIFY')
    thick.thickness = 0.03
    ob.modifiers.new('round', 'SUBSURF').render_levels = 2


def on(x, z):
    """Where the front of the body is, and which way it looks there."""
    bpy.context.view_layer.update()
    hit, place, normal, *_ = bpy.context.scene.ray_cast(bpy.context.evaluated_depsgraph_get(), Vector((x, -6, z)), Vector((0, 1, 0)))
    return (place, normal) if hit else (Vector((x, 0, z)), Vector((0, 0, 0)))


def face(z=0.0, apart=0.3, eye=0.105, mouth='smile', low=0.24, look=0.0, x=0.0, cheeks='#ff7f7f', lids=None, brows=None):
    """Two eyes, a mouth and a mood, laid on whatever the body is."""
    black = material('eye', Base_Color=linear('#17120f'), Roughness=0.06, Coat_Weight=1.0)
    white = material('glint', Base_Color=(0, 0, 0, 1), Emission_Color=(1, 1, 1, 1), Emission_Strength=1.6)
    dots = []
    for s in (-1, 1):
        dots.append((s, on(x + s * apart, z)))
    lips = []
    wide, deep = {'smile': (0.17, 0.085), 'grin': (0.23, 0.13), 'smirk': (0.15, 0.05), 'flat': (0.1, 0.0), 'sad': (0.12, -0.06)}.get(mouth, (0, 0))
    if wide:
        for t in np.linspace(-1, 1, 15):
            tilt = 0.045 * t if mouth == 'smirk' else 0
            lips.append(on(x + look + wide * t, z - low + deep * (t * t - 0.5) + tilt))
    round_ = on(x + look, z - low) if mouth in ('oh', 'laugh') else None
    blush = [on(x + s * (apart + 0.17), z - low * 0.72) for s in (-1, 1)] if cheeks else []

    def put(ob, normal, squash):
        ob.scale = squash
        ob.rotation_euler = (-normal).to_track_quat('Y', 'Z').to_euler()

    for s, (place, normal) in dots:
        if mouth == 'smirk' and s > 0:
            # It winks.
            wink = [on(x + s * apart + eye * 1.05 * t, z + 0.05 - 0.06 * (t * t)) for t in np.linspace(-1, 1, 9)]
            tube([tuple(p + n * 0.012) for p, n in wink], 0.026, black)
            continue
        put(ball(eye, black, tuple(place)), normal, (0.86, 0.42, 1.06))
        put(ball(eye * 0.27, white, tuple(place + normal * eye * 0.42 + Vector((-eye * 0.26, 0, eye * 0.36)))), normal, (1, 0.4, 1))
        if lids:
            put(ball(eye * 1.13, matt(lids, 0.4), tuple(place + Vector((0, 0.012, eye * 0.7)))), normal, (1.0, 0.48, 0.62))
        if brows:
            line = [on(x + s * (apart + eye * 1.1 * t), z + eye * 1.75 + 0.05 * t * brows) for t in np.linspace(-1, 1, 7)]
            tube([tuple(p + n * 0.01) for p, n in line], 0.022, black)
    if lips:
        tube([tuple(p + n * 0.006) for p, n in lips], 0.021, black)
    if round_:
        place, normal = round_
        put(ball(0.075 if mouth == 'oh' else 0.13, matt('#5a1414', 0.5), tuple(place)), normal, (1, 0.22, 1.1 if mouth == 'oh' else 0.8))
        if mouth == 'laugh':
            put(ball(0.075, matt('#ff7d86', 0.4), tuple(place + normal * 0.012 + Vector((0, 0, -0.045)))), normal, (1, 0.28, 0.55))
    for place, normal in blush:
        put(ball(0.085, material('blush', Base_Color=linear(cheeks), Roughness=0.8, Alpha=0.5), tuple(place - normal * 0.008)), normal, (1.15, 0.16, 0.72))


GREEN, DEEP = '#4faa3e', '#2f7d33'


def tomato():
    egg([(0, -0.78), (0.45, -0.82), (0.98, -0.4), (1.02, 0.15), (0.72, 0.62), (0.25, 0.62), (0, 0.5)], skin('#ee3a2c'))
    for a in np.linspace(0, 2 * math.pi, 6)[:-1]:
        leaf((0, 0, 0.58), (0.62 * math.cos(a + 0.3), 0.55 * math.sin(a + 0.3) - 0.1, 0.62 + 0.05 * math.sin(a)), 0.12, matt(GREEN), 0.02, 3)
    sprig([(0, 0, 0.52), (0.03, 0, 0.8), (0.14, 0, 0.95)], 0.055, matt(DEEP))
    face(-0.08, 0.32, 0.11, 'grin')


def chilli():
    red = skin('#e3261b', 0.2)
    spine = [(-0.62, 0, -0.95), (-0.3, 0, -0.78), (0.06, 0, -0.35), (0.2, 0, 0.1), (0.16, 0, 0.5), (0.05, 0, 0.72)]
    p = np.array(spine)
    line = [p[0]]
    for a, b, c, d in zip([p[0], *p], p, p[1:], [*p[2:], p[-1]]):
        for t in np.linspace(0, 1, 22)[1:]:
            line.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t**2 + (3 * b - a - 3 * c + d) * t**3))
    line = np.array(line)
    n = len(line)
    points, faces, m = [], [], 48
    for i, q in enumerate(line):
        f = i / (n - 1)
        r = 0.56 * math.sin(math.pi / 2 * min(1, f * 1.35 + 0.02)) ** 0.9 * (1 - 0.42 * max(0, (f - 0.82) / 0.18) ** 2.2)
        along = line[min(n - 1, i + 1)] - line[max(0, i - 1)]
        along /= np.linalg.norm(along)
        side = np.cross(along, [0, 1, 0])
        for k in range(m):
            a = 2 * math.pi * k / m
            points.append(tuple(q + side * r * math.cos(a) + np.array([0, 1, 0]) * r * math.sin(a)))
            if i:
                faces.append(((i - 1) * m + k, (i - 1) * m + (k + 1) % m, i * m + (k + 1) % m, i * m + k))
    faces.append(tuple(range((n - 1) * m, n * m)))
    me = bpy.data.meshes.new('chilli')
    me.from_pydata(points, [], faces)
    me.shade_smooth()
    add(bpy.data.objects.new('chilli', me), red)
    egg([(0.38, 0.62), (0.4, 0.74), (0.2, 0.86), (0, 0.88)], matt(GREEN, 0.4), at=(0.1, 0, -0.04))
    sprig([(0.1, 0, 0.78), (0.1, 0, 1.0), (0.3, 0, 1.12)], 0.06, matt(DEEP))
    face(0.16, 0.2, 0.1, 'smirk', 0.25, x=0.16, cheeks='#ff8a6a')


def garlic():
    white = skin('#fff6ea', 0.42, 0.4)
    egg([(0, -0.8), (0.4, -0.84), (0.98, -0.45), (0.92, 0.1), (0.4, 0.45), (0.16, 0.8), (0.12, 1.05), (0, 1.07)], white)
    for a in np.linspace(0, 2 * math.pi, 9)[:-1]:
        sprig([(0.4 * math.cos(a), 0.4 * math.sin(a), -0.8), (0.95 * math.cos(a), 0.95 * math.sin(a), -0.32), (0.72 * math.cos(a), 0.72 * math.sin(a), 0.22), (0.2 * math.cos(a), 0.2 * math.sin(a), 0.66), (0.12 * math.cos(a), 0.12 * math.sin(a), 0.95)], 0.016, matt('#d9b9c9'))
    face(-0.2, 0.3, 0.1, 'oh', 0.26, cheeks='#ff9fb0')


def aubergine():
    egg([(0, -0.98), (0.5, -1.0), (0.86, -0.6), (0.74, -0.05), (0.52, 0.42), (0.36, 0.66), (0, 0.72)], skin('#4b1f6b', 0.12, 0.05))
    for a in np.linspace(0, 2 * math.pi, 7)[:-1]:
        leaf((0, 0, 0.74), (0.62 * math.cos(a + 0.5), 0.55 * math.sin(a + 0.5) - 0.08, 0.36), 0.17, matt(GREEN), 0.0, 2)
    sprig([(0, 0, 0.7), (0.02, 0, 0.92), (0.2, 0, 1.08)], 0.075, matt(DEEP))
    face(-0.32, 0.29, 0.115, 'flat', 0.24, lids='#4b1f6b', cheeks='#c86ad0')


def mushroom():
    cream = skin('#f5e6d0', 0.5, 0.3)
    egg([(0, -0.98), (0.42, -0.98), (0.52, -0.75), (0.42, -0.2), (0.4, 0.2), (0, 0.25)], cream)
    egg([(0.3, 0.0), (0.85, -0.08), (1.06, 0.06), (0.96, 0.56), (0.5, 0.92), (0, 0.96)], skin('#d93a2b', 0.22))
    rng = np.random.default_rng(4)
    for a, up, r in ((-1.9, 0.42, 0.17), (-1.1, 0.62, 0.13), (-1.45, 0.24, 0.11), (-0.55, 0.36, 0.17), (-2.6, 0.56, 0.13), (-1.55, 0.8, 0.12), (0.1, 0.5, 0.15), (-2.95, 0.25, 0.14)):
        x = 0.92 * math.cos(a) * (1 - (up / 1.15) ** 2) ** 0.5
        place, normal = on(x, up)
        dot = ball(r, matt('#fff5e6', 0.5), tuple(place))
        dot.scale = (1, 0.24, 1)
        dot.rotation_euler = (-normal).to_track_quat('Y', 'Z').to_euler()
    face(-0.38, 0.19, 0.085, 'smile', 0.19, cheeks='#ff9d86')


def onion():
    egg([(0, -0.84), (0.42, -0.88), (0.98, -0.4), (0.94, 0.16), (0.42, 0.56), (0.12, 0.8), (0.1, 1.04), (0, 1.05)], skin('#a3276b', 0.16, 0.1))
    for a in np.linspace(0, 2 * math.pi, 15)[:-1]:
        sprig([(0.4 * math.cos(a), 0.4 * math.sin(a), -0.85), (0.955 * math.cos(a), 0.955 * math.sin(a), -0.24), (0.7 * math.cos(a), 0.7 * math.sin(a), 0.34), (0.14 * math.cos(a), 0.14 * math.sin(a), 0.84)], 0.009, matt('#7d1650', 0.3))
    for x in (-0.13, 0, 0.13):
        sprig([(x * 0.4, 0, 0.98), (x, 0, 1.12), (x * 1.9, 0, 1.2)], 0.018, matt('#d9a86b'))
    face(-0.18, 0.31, 0.11, 'sad', 0.24, cheeks='#ff7fb8', brows=-1.0)
    drop = material('tear', Base_Color=linear('#bfe6ff'), Roughness=0.03, Transmission_Weight=0.6, Coat_Weight=1.0)
    place, normal = on(-0.36, -0.37)
    ball(0.06, drop, tuple(place), (0.85, 0.6, 1.25))


def lemon():
    ob = egg([(0, -1.0), (0.13, -0.98), (0.2, -0.86), (0.7, -0.52), (0.84, 0), (0.7, 0.52), (0.22, 0.84), (0.16, 0.98), (0, 1.0)], skin('#ffd21f', 0.36, 0.25))
    ob.rotation_euler = (0, math.radians(62), 0)
    leaf((0.62, -0.05, 0.62), (0.1, -0.12, 1.02), 0.17, matt(GREEN), 0.05)
    face(0.0, 0.3, 0.105, 'laugh', 0.27, cheeks='#ff9d3d')


def carrot():
    egg([(0, -1.08), (0.1, -1.04), (0.3, -0.6), (0.52, 0.0), (0.62, 0.36), (0.42, 0.56), (0, 0.56)], skin('#ff7a1a', 0.36))
    for z, w, x in ((-0.62, 0.12, 0.12), (-0.45, 0.13, -0.18), (0.34, 0.12, -0.38), (0.42, 0.1, 0.36)):
        line = [on(x + w * t, z) for t in np.linspace(-1, 1, 7)]
        tube([tuple(p) for p, _ in line], 0.013, matt('#cc5205'))
    for x, z, w in ((-0.52, 0.96, 0.13), (0.5, 1.0, 0.13), (-0.2, 1.16, 0.14), (0.2, 1.14, 0.14), (0, 1.02, 0.13)):
        leaf((x * 0.15, 0, 0.5), (x, -0.05, z), w, matt(GREEN if x else '#6cc04e'), 0.05)
    face(0.08, 0.24, 0.1, 'smile', 0.23, cheeks='#ff4f3a')


def avocado():
    rind = skin('#2f5a24', 0.5, 0.05)
    pear = [(0, -0.98), (0.55, -0.96), (0.84, -0.5), (0.74, 0.0), (0.46, 0.45), (0.34, 0.8), (0, 0.96)]
    line = smooth(pear, 3, closed=False)
    outline = [*line, *((-x, y) for x, y in reversed(line[1:-1]))]
    for scale, mat, y, thick, edge in ((1.0, rind, 0.0, 0.62, 0.22), (0.93, matt('#9cc653', 0.4), -0.14, 0.4, 0.05), (0.84, matt('#eef0a6', 0.4), -0.17, 0.4, 0.05)):
        ob = slab([(x * scale, z * scale - 0.02) for x, z in outline], mat, 0, thick, edge, (90, 0, 0))
        ob.location = (0, y, 0)
    ball(0.33, skin('#8a4a20', 0.2, 0.05), (0, -0.3, -0.52), (1, 0.8, 1))
    face(0.2, 0.2, 0.09, 'smile', 0.2, cheeks='#ffa07a')


def radish():
    egg([(0, -1.08), (0.03, -1.0), (0.1, -0.78), (0.62, -0.55), (0.86, -0.08), (0.62, 0.38), (0.24, 0.5), (0, 0.5)], skin('#ea2a63', 0.18))
    for x, z, w in ((-0.55, 0.95, 0.19), (0.55, 0.98, 0.19), (0, 1.16, 0.22)):
        leaf((x * 0.12, 0, 0.45), (x, -0.06, z), w, matt(GREEN if x else '#6cc04e'), 0.08)
    face(-0.08, 0.28, 0.105, 'grin', 0.23, cheeks='#ffb0c4')


def pumpkin():
    orange = skin('#f58a1f', 0.34)
    for k in range(11):
        a = k / 11 * 2 * math.pi - math.pi / 2
        ob = ball(0.5, orange, (0.5 * math.cos(a), 0.5 * math.sin(a), -0.12), (1.06, 0.86, 1.5))
        ob.rotation_euler = (0, 0, a)
    sprig([(0, 0, 0.5), (0.02, 0, 0.78), (0.2, 0, 0.98)], 0.11, matt('#5b7a2c'))
    leaf((0.05, -0.1, 0.62), (-0.55, -0.3, 0.86), 0.17, matt(GREEN), 0.1)
    face(-0.02, 0.33, 0.115, 'laugh', 0.3, cheeks='#ff5a36')


def corn():
    gold = skin('#ffcb2e', 0.25)
    egg([(0, -0.95), (0.42, -0.9), (0.52, -0.3), (0.46, 0.4), (0.25, 0.86), (0, 0.95)], matt('#eaa400'))
    for j in range(17):
        z = -0.72 + j * 0.099
        r = 0.5 if z < 0 else 0.5 - 0.36 * (z / 0.95) ** 2.2
        n = 18
        for i in range(n):
            a = 2 * math.pi * i / n
            if math.sin(a) > 0.35:
                continue
            bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=9, radius=0.092)
            bpy.ops.object.shade_smooth()
            ob = add(bpy.context.object, gold, (r * math.cos(a), r * math.sin(a), z))
            ob.scale = (0.98 * (r / 0.5) ** 0.7, 0.8, 0.62)
    for x, z, w, c in ((-0.95, 0.35, 0.27, GREEN), (0.95, 0.35, 0.27, GREEN), (-0.55, -0.12, 0.24, '#7cc956'), (0.55, -0.12, 0.24, '#7cc956')):
        leaf((x * 0.1, -0.35, -1.02), (x, -0.42, z), w, matt(c), 0.25)
    face(0.2, 0.2, 0.1, 'smile', 0.23, cheeks='#ff8a3d')


def peas():
    pod, pea = skin('#57b23c', 0.3), skin('#9be05a', 0.2)
    ob = egg([(0, -1.12), (0.1, -1.02), (0.4, -0.6), (0.46, 0), (0.4, 0.6), (0.1, 1.02), (0, 1.12)], pod)
    ob.rotation_euler = (0, math.radians(58), 0)
    for i, r in ((-1, 0.33), (0, 0.42), (1, 0.33)):
        d = i * 0.62
        ball(r, pea, (d * math.sin(math.radians(58)), -0.34, d * math.cos(math.radians(58))))
    sprig([(0.9, 0, 0.58), (1.02, 0, 0.7), (1.0, 0, 0.88)], 0.045, matt(DEEP))
    face(0.06, 0.15, 0.08, 'smile', 0.16, cheeks='#ffb14f')
    for s in (-1, 1):
        face(s * 0.62 * math.cos(math.radians(58)) + 0.03, 0.1, 0.052, 'oh' if s < 0 else 'flat', 0.13, x=s * 0.62 * math.sin(math.radians(58)), cheeks=None)


def broccoli():
    stalk, head = skin('#a9d46a', 0.4), matt('#3f8f3a', 0.7)
    egg([(0, -1.0), (0.4, -1.0), (0.46, -0.7), (0.42, -0.1), (0.6, 0.25), (0, 0.3)], stalk)
    rng = np.random.default_rng(6)
    for at, r in (((-0.55, 0, 0.32), 0.42), ((0.55, 0, 0.32), 0.42), ((0, 0.1, 0.58), 0.52), ((-0.28, -0.24, 0.42), 0.36), ((0.3, -0.24, 0.42), 0.36)):
        ball(r, head, at)
        for _ in range(130):
            v = rng.normal(size=3)
            v /= np.linalg.norm(v)
            if v[1] > 0.3 or v[2] < -0.45:
                continue
            bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=6, radius=r * rng.uniform(0.13, 0.2))
            bpy.ops.object.shade_smooth()
            add(bpy.context.object, head, tuple(np.array(at) + v * r * 0.97))
    face(-0.4, 0.2, 0.09, 'grin', 0.21, cheeks='#ffa05e')


def strawberry():
    egg([(0, -0.98), (0.2, -0.95), (0.62, -0.42), (0.84, 0.12), (0.7, 0.52), (0.3, 0.62), (0, 0.6)], skin('#f0283c', 0.2))
    seeds = matt('#ffd873', 0.4)
    for j, z in enumerate(np.linspace(-0.76, 0.42, 7)):
        for x in np.arange(-0.8, 0.81, 0.27) + (0.135 if j % 2 else 0):
            if abs(z + 0.1) < 0.3 and abs(x) < 0.56:
                continue
            place, normal = on(float(x), float(z))
            if place.y > -0.12 or normal.y > -0.2:
                continue
            ob = ball(0.034, seeds, tuple(place))
            ob.scale = (0.7, 0.5, 1.15)
    for a in np.linspace(0, 2 * math.pi, 8)[:-1]:
        leaf((0, 0, 0.6), (0.66 * math.cos(a), 0.6 * math.sin(a) - 0.05, 0.62 + 0.12 * abs(math.cos(a))), 0.14, matt(GREEN), 0.0, 3)
    sprig([(0, 0, 0.58), (0.0, 0, 0.8), (-0.12, 0, 0.98)], 0.045, matt(DEEP))
    face(-0.06, 0.29, 0.11, 'laugh', 0.26, cheeks='#ff9aa2')


def blueberry():
    egg([(0, -0.86), (0.5, -0.86), (0.96, -0.35), (0.96, 0.2), (0.6, 0.68), (0.34, 0.74), (0.3, 0.62), (0, 0.56)], skin('#3f55b8', 0.55, 0.05))
    crown = matt('#26357f', 0.6)
    for a in np.linspace(0, 2 * math.pi, 6)[:-1]:
        leaf((0.24 * math.cos(a), 0.24 * math.sin(a), 0.62), (0.5 * math.cos(a), 0.45 * math.sin(a), 0.92), 0.13, crown, 0.0, 1)
    face(-0.1, 0.31, 0.125, 'oh', 0.28, cheeks='#ff8fc0')


FACES = {
    'tomato': '#ffd9c7', 'chilli': '#d8f0c8', 'garlic': '#d9c9f2', 'aubergine': '#f6e3a4', 'mushroom': '#c4e3f3', 'onion': '#d4ecd0',
    'lemon': '#bfe0ff', 'carrot': '#cdeee4', 'avocado': '#ffd6de', 'radish': '#d5f0d9', 'pumpkin': '#cfd8fb', 'corn': '#c9e8f5',
    'peas': '#ffe3b8', 'broccoli': '#ffdcc9', 'strawberry': '#dff0c6', 'blueberry': '#ffe6a8',
}  # fmt: skip

if __name__ == '__main__':
    out, *only = sys.argv[1:]
    Path(out).mkdir(parents=True, exist_ok=True)
    for name in only or FACES:
        studio()
        globals()[name]()
        s = bpy.context.scene
        s.render.image_settings.file_format, s.render.image_settings.color_mode, s.render.filepath = 'PNG', 'RGBA', f'/tmp/face-{name}.png'
        bpy.ops.render.render(write_still=True)
        im = Image.open(s.render.filepath)
        # Paper of one colour behind it, lighter where the light comes from.
        y, x = np.mgrid[0:SIZE, 0:SIZE] / SIZE
        tint = np.array([int(FACES[name][i : i + 2], 16) for i in (1, 3, 5)], float)
        light = np.clip(1 - np.hypot(x - 0.3, y - 0.2) / 0.9, 0, 1)[..., None] * 0.35
        paper = Image.fromarray((tint + (255 - tint) * light).astype(np.uint8)).convert('RGBA')
        paper.alpha_composite(im)
        paper.convert('RGB').resize((SAVED, SAVED), Image.LANCZOS).save(f'{out}/{name}.webp', quality=90, method=6)
        print('DRAWN', name, flush=True)
