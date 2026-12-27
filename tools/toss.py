"""Draws what is in paper toss, in Blender: the bin, the fan and the paper. The room is empty, and is drawn by the page.

pip install -r tools/requirements.txt, then: python tools/toss.py client/public/toss [bin fan paper]
Sizes are the ones of client/src/pages/home/room.ts, in metres, with x to the right, y away from you and z up.
"""
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector
from PIL import Image
from scipy.spatial import ConvexHull

from studio import DRAFT, add, ball, circle, lamp, lathe, linear, material, metal, slab, smooth, stage, tube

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
    only = only or ['bin', 'fan', 'paper']
    if 'paper' in only:
        balls(f'{out}/paper.webp')
    if 'bin' in only:
        save(bin_(), f'{out}/bin.webp')
    if 'fan' in only:
        for part in ('stand', 'blades', 'front'):
            save(fan(part), f'{out}/fan-{part}.webp')
