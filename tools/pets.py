# Models the four pets, gives them bones and fur, and saves every movement as a strip of frames. Run it with: npm run draw:pets
#
# A body is a set of soft shapes melted into one skin. Its bones are plain segments between joints, so a pose is only a list of where
# the joints are, seen from the side. Everything else (walking, eating, sleeping) is arithmetic on those joints.
import os
import sys
from math import atan2, cos, pi, sin, sqrt
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector
from PIL import Image
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes

OUT = Path(__file__).parent.parent / 'client' / 'public' / 'pets'
# One frame, in the animal's own units and in pixels.
WIDE, HIGH = 3.5, 2.3
PIXELS = 350
# How many hairs a coat has, and how many points each hair bends at.
STRANDS, STEPS = 120_000, 5
TURN = 0.5  # How far the camera walks round to the front, so both eyes show.

# --- shapes ---------------------------------------------------------------------------------------------------------------------


def melt(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


def limb(p, a, b, ra, rb, flat=(1, 1, 1)):
    """A rounded cone from a to b. `flat` presses it thin along an axis, for ears."""
    a, b, flat = (np.array(v, dtype=np.float32) for v in (a, b, flat))
    p, a, b = p * flat, a * flat, b * flat
    along = b - a
    t = np.clip(((p - a) @ along) / (along @ along), 0, 1)
    return (np.linalg.norm(p - a - t[..., None] * along, axis=-1) - (ra + (rb - ra) * t)) / flat.max()


def around(at, size, shapes):
    """The same shapes, larger or smaller around one point."""
    at = np.array(at, dtype=np.float32)
    return lambda p, *rest: [d * size for d in shapes(at + (p - at) / size, *rest)]


def grown(at, size, p):
    return tuple(a + (b - a) * size for a, b in zip(at, p))


def ball(p, at, r):
    r = np.array(r, dtype=np.float32)
    return (np.linalg.norm((p - np.array(at, dtype=np.float32)) / r, axis=-1) - 1) * r.min()


# --- the animals ----------------------------------------------------------------------------------------------------------------
# Joints are (x, z), with x towards the nose. Legs also have a distance from the middle.

BASE = dict(
    hip=(-0.70, 0.86), chest=(0.32, 0.88), neck=(0.62, 1.02), head=(0.92, 1.22), snout=(1.24, 1.12),
    tail=[(-0.92, 0.92), (-1.18, 1.0), (-1.38, 1.18), (-1.46, 1.42)],
    fore=[(0.36, 0.74), (0.24, 0.46), (0.33, 0.15), (0.43, 0.05)],
    hind=[(-0.66, 0.74), (-0.46, 0.46), (-0.80, 0.25), (-0.66, 0.05)],
    apart=0.15,
)  # fmt: skip


def cat():
    j = dict(BASE, tail=[(-0.92, 0.94), (-1.22, 0.98), (-1.46, 1.16), (-1.52, 1.46)])
    return dict(
        joints=j,
        body=[(0.27, 0.25), (0.26, 0.2)], legs=dict(fore=[0.13, 0.085, 0.065, 0.075], hind=[0.19, 0.115, 0.06, 0.075]),
        tail=[0.085, 0.075, 0.07, 0.06],
        head=lambda p, s: [
            ball(p, (0.93, 0, 1.24), (0.27, 0.265, 0.24)),
            ball(p, (1.13, 0, 1.13), (0.13, 0.13, 0.09)),
            limb(p, (0.92, 0.08, 1.14), (1.08, 0.13, 1.13), 0.14, 0.09),
            limb(p, (0.92, -0.08, 1.14), (1.08, -0.13, 1.13), 0.14, 0.09),
        ],
        ears=lambda p: [limb(p, (0.89, y, 1.37), (0.86, y * 1.5, 1.60), 0.14, 0.02, (1.9, 1, 1)) for y in (0.15, -0.15)],
        eye=((1.135, 0.118, 1.265), 0.062, (0.42, 0.55, 0.16)), nose=((1.253, 0, 1.165), (0.028, 0.034, 0.022), (0.62, 0.27, 0.27)),
        fur=0.085, coat=cat_coat, big=(1.22, 1.16), pupil=0.7, whiskers=True,
    )  # fmt: skip


def dog():
    j = dict(BASE, neck=(0.62, 1.08), head=(0.90, 1.32), snout=(1.34, 1.18),
             tail=[(-0.94, 0.98), (-1.16, 1.12), (-1.30, 1.32), (-1.30, 1.56)])  # fmt: skip
    return dict(
        joints=j,
        body=[(0.32, 0.27), (0.27, 0.22)], legs=dict(fore=[0.15, 0.10, 0.08, 0.095], hind=[0.2, 0.125, 0.075, 0.095]),
        tail=[0.09, 0.085, 0.08, 0.05],
        head=lambda p, s: [
            ball(p, (0.90, 0, 1.34), (0.27, 0.25, 0.24)),
            limb(p, (1.02, 0, 1.25), (1.27, 0, 1.19), 0.15, 0.115),
            limb(p, (1.0, 0, 1.14), (1.22, 0, 1.12), 0.1, 0.075),
        ],
        ears=lambda p: [limb(p, (0.84, y, 1.46), (0.90, y * 1.36, 1.10), 0.10, 0.115, (1, 2.4, 1)) for y in (0.225, -0.225)],
        eye=((1.125, 0.112, 1.375), 0.052, (0.16, 0.07, 0.03)), nose=((1.39, 0, 1.235), (0.045, 0.058, 0.042), (0.02, 0.018, 0.018)),
        fur=0.10, coat=dog_coat, big=(1.12, 1.1), pupil=0.8, whiskers=False,
    )  # fmt: skip


def fox():
    j = dict(BASE, hip=(-0.66, 0.88), chest=(0.30, 0.88), head=(0.88, 1.22), snout=(1.36, 1.08),
             tail=[(-0.88, 0.90), (-1.16, 0.80), (-1.42, 0.66), (-1.66, 0.62)])  # fmt: skip
    return dict(
        joints=j,
        body=[(0.26, 0.24), (0.24, 0.19)], legs=dict(fore=[0.12, 0.078, 0.058, 0.068], hind=[0.17, 0.105, 0.055, 0.068]),
        tail=[0.10, 0.17, 0.19, 0.07],
        head=lambda p, s: [
            ball(p, (0.87, 0, 1.24), (0.25, 0.25, 0.22)),
            limb(p, (0.98, 0, 1.16), (1.31, 0, 1.08), 0.135, 0.05),
            limb(p, (0.86, 0.12, 1.14), (0.98, 0.15, 1.10), 0.11, 0.07),
            limb(p, (0.86, -0.12, 1.14), (0.98, -0.15, 1.10), 0.11, 0.07),
        ],
        ears=lambda p: [limb(p, (0.84, y, 1.36), (0.80, y * 1.45, 1.68), 0.145, 0.02, (1.8, 1, 1)) for y in (0.145, -0.145)],
        eye=((1.08, 0.112, 1.255), 0.047, (0.55, 0.27, 0.04)), nose=((1.365, 0, 1.10), (0.035, 0.04, 0.032), (0.02, 0.018, 0.018)),
        fur=0.105, coat=fox_coat, big=(1.16, 1.14), pupil=0.74, whiskers=False,
    )  # fmt: skip


def rabbit():
    j = dict(
        hip=(-0.48, 0.55), chest=(0.16, 0.50), neck=(0.40, 0.64), head=(0.62, 0.86), snout=(0.90, 0.78),
        tail=[(-0.74, 0.50), (-0.79, 0.54), (-0.82, 0.58), (-0.84, 0.62)],
        fore=[(0.24, 0.42), (0.16, 0.26), (0.25, 0.09), (0.35, 0.04)],
        hind=[(-0.42, 0.46), (-0.16, 0.30), (-0.54, 0.09), (-0.22, 0.05)],
        apart=0.15,
    )  # fmt: skip
    return dict(
        joints=j,
        body=[(0.31, 0.29), (0.26, 0.27)], legs=dict(fore=[0.11, 0.075, 0.06, 0.065], hind=[0.24, 0.16, 0.075, 0.075]),
        tail=[0.08, 0.09, 0.09, 0.075],
        head=lambda p, s: [
            ball(p, (0.62, 0, 0.88), (0.25, 0.20, 0.205)),
            limb(p, (0.70, 0, 0.82), (0.84, 0, 0.78), 0.145, 0.10),
        ],
        ears=lambda p: [limb(p, (0.52, y, 1.02), (0.34, y * 1.5, 1.52), 0.075, 0.065, (1, 1.9, 1)) for y in (0.085, -0.085)],
        eye=((0.735, 0.148, 0.925), 0.052, (0.06, 0.03, 0.02)), nose=((0.945, 0, 0.815), (0.022, 0.03, 0.02), (0.65, 0.33, 0.33)),
        fur=0.095, coat=rabbit_coat, big=(1.1, 1.15), pupil=0.84, whiskers=True,
    )  # fmt: skip


# --- coats: a colour for every point of the skin --------------------------------------------------------------------------------


def blend(a, b, t):
    t = np.clip(t, 0, 1)[:, None]
    return a * (1 - t) + b * t


def rgb(*c):
    return np.array(c, dtype=np.float32)


def noise(p, scale):
    x, y, z = (p * scale).T
    return np.sin(x + 1.7 * np.sin(z * 0.8 + y)) * np.sin(z * 1.3 + 1.1 * np.sin(x * 0.7)) * 0.5 + 0.5


def cat_coat(p, near):
    ginger, dark, cream = rgb(0.62, 0.26, 0.07), rgb(0.33, 0.105, 0.025), rgb(0.86, 0.72, 0.56)
    x, y, z = p.T
    stripes = np.sin(x * 17 + 2.2 * np.sin(z * 5) + noise(p, 6) * 2) * 0.5 + 0.5
    c = blend(np.tile(ginger, (len(p), 1)), dark, (stripes - 0.52) * 3.4 * np.clip((z - 0.45) * 3, 0, 1) * (near['head'] < 0.5) * 0.9)
    rings = np.sin(near['tail_at'] * 26) * 0.5 + 0.5
    c = np.where(near['tail'][:, None] > 0.5, blend(np.tile(ginger, (len(p), 1)), dark, (rings - 0.5) * 3), c)
    brow = (near['head'] > 0.5) * (z > 1.32) * (np.sin(np.abs(y) * 52) * 0.5 + 0.5 > 0.55) * (x < 1.12)
    c = blend(c, dark, brow * 0.75)
    pale = np.maximum.reduce([
        np.clip((1.12 - z) * 9, 0, 1) * np.clip((x - 0.98) * 9, 0, 1) * (near['head'] > 0.5),
        np.clip((0.76 - z) * 6, 0, 1) * (np.abs(y) < 0.14) * (near['leg'] < 0.5),
        np.clip((0.13 - z) * 14, 0, 1),
        np.clip((x - 0.52) * 7, 0, 1) * np.clip((1.02 - z) * 6, 0, 1),
    ])  # fmt: skip
    return blend(c, cream, pale)


def dog_coat(p, near):
    gold, cream, warm = rgb(0.68, 0.40, 0.17), rgb(0.88, 0.72, 0.50), rgb(0.50, 0.25, 0.085)
    x, y, z = p.T
    c = blend(np.tile(gold, (len(p), 1)), cream, (0.86 - z) * 3.4 * (near['leg'] < 0.5) + (0.28 - z) * 3)
    c = blend(c, cream, np.clip((x - 1.06) * 5, 0, 0.8) * (near['head'] > 0.5) * (z < 1.3))
    c = blend(c, cream, np.clip((x - 0.5) * 5, 0, 0.8) * np.clip((1.08 - z) * 5, 0, 1))
    return blend(c, warm, near['ear'] * 0.8 + (noise(p, 5) - 0.6) * 0.5)


def fox_coat(p, near):
    red, white, black = rgb(0.66, 0.205, 0.035), rgb(0.90, 0.86, 0.80), rgb(0.022, 0.017, 0.016)
    x, y, z = p.T
    c = blend(np.tile(red, (len(p), 1)), red * 0.66, np.clip((z - 1.02) * 5, 0, 1) * (near['head'] < 0.5) * 0.6)
    c = blend(c, white, np.clip((0.74 - z) * 7, 0, 1) * (np.abs(y) < 0.15) * (near['leg'] < 0.5) * (near['tail'] < 0.5))
    c = blend(c, white, np.clip((x - 0.46) * 7, 0, 1) * np.clip((1.06 - z) * 9, 0, 1))
    face = 1.165 - (x - 0.95) * 0.12 - np.abs(y) * 0.12
    c = blend(c, white, np.clip((face - z) * 22, 0, 1) * np.clip((x - 0.78) * 8, 0, 1) * (near['head'] > 0.5))
    c = blend(c, black, np.clip((0.46 - z) * 5, 0, 1) * (near['leg'] > 0.5))
    c = blend(c, white, np.clip((near['tail_at'] - 0.80) * 14, 0, 1) * (near['tail'] > 0.5))
    return blend(c, black, near['ear'] * np.clip((z - 1.6) * 9, 0, 1))


def rabbit_coat(p, near):
    grey, white, brown = rgb(0.36, 0.27, 0.20), rgb(0.90, 0.86, 0.82), rgb(0.21, 0.145, 0.10)
    x, y, z = p.T
    c = blend(np.tile(grey, (len(p), 1)), brown, noise(p, 9) * 0.55)
    c = blend(c, white, np.clip((0.42 - z) * 5, 0, 1) * (np.abs(y) < 0.24))
    c = blend(c, white, np.clip((0.12 - z) * 14, 0, 0.8))
    c = blend(c, white, near['tail'] * np.clip((0.58 - z) * 10 + 0.3, 0, 1))
    c = blend(c, white, np.clip((0.76 - z) * 12, 0, 1) * (near['head'] > 0.5) * 0.9)
    ring = np.linalg.norm(np.stack([x - 0.735, np.abs(y) - 0.148, z - 0.925], 1), axis=1)
    return blend(c, white, np.clip((0.095 - ring) * 24, 0, 0.75))


KINDS = dict(cat=cat, dog=dog, rabbit=rabbit, fox=fox)

# --- from shapes to a skin with bones --------------------------------------------------------------------------------------------


def bones_of(j):
    """Every bone as its two ends in 3D, by name."""
    at = lambda xz, y=0.0: (xz[0], y, xz[1])
    out = {'body': (at(j['hip']), at(j['chest'])), 'neck': (at(j['chest']), at(j['neck'])), 'nape': (at(j['neck']), at(j['head']))}
    out['head'] = (at(j['head']), at(j['snout']))
    tail = [j['hip'], *j['tail']]
    for i in range(len(tail) - 1):
        out[f'tail{i}'] = (at(tail[i]), at(tail[i + 1]))
    for name in ('fore', 'hind'):
        for side, y in (('L', j['apart']), ('R', -j['apart'])):
            joints = j.get(f'{name}{side}', j[name])
            for i in range(3):
                out[f'{name}{side}{i}'] = (at(joints[i], y), at(joints[i + 1], y))
    return out


def distance_to(p, a, b):
    a, b = np.array(a, dtype=np.float32), np.array(b, dtype=np.float32)
    t = np.clip(((p - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1)
    return np.linalg.norm(p - a - t[:, None] * (b - a), axis=1), t


def with_big_head(kind):
    """Young animals have large heads and larger eyes, and those are the ones people melt for."""
    size, eyes = kind['big']
    x, z = kind['joints']['head']
    at = (x, 0, z)
    (eye, r, iris), (nose, wide, pink) = kind['eye'], kind['nose']
    snout = grown(at, size, (kind['joints']['snout'][0], 0, kind['joints']['snout'][1]))
    kind['joints'] = dict(kind['joints'], snout=(snout[0], snout[2]))
    kind['head'], kind['ears'] = around(at, size, kind['head']), around(at, size, kind['ears'])
    kind['eye'] = (grown(at, size, eye), r * size * eyes, iris)
    kind['nose'] = (grown(at, size, nose), tuple(v * size for v in wide), pink)
    return kind


def skin_of(kind):
    j = kind['joints']
    step = 0.024
    axes = [np.arange(-2.0, 1.6, step), np.arange(-0.52, 0.53, step), np.arange(-0.08, 1.95, step)]
    p = np.stack(np.meshgrid(*axes, indexing='ij'), -1).astype(np.float32)
    flat = p.reshape(-1, 3)
    (chest_r, waist_r), (hip_r, _) = kind['body']
    at = lambda xz, y=0.0: (xz[0], y, xz[1])
    middle = tuple((a + b) / 2 for a, b in zip(j['hip'], j['chest']))
    d = limb(flat, at(j['chest']), at(middle), chest_r, waist_r, (1, 1.12, 1))
    d = melt(d, limb(flat, at(middle), at(j['hip']), waist_r, hip_r, (1, 1.1, 1)), 0.1)
    d = melt(d, limb(flat, at(j['chest']), at(j['neck']), chest_r * 0.86, 0.19, (1, 1.05, 1)), 0.12)
    d = melt(d, limb(flat, at(j['neck']), at(j['head']), 0.185, 0.16), 0.1)
    for name, r in kind['legs'].items():
        for y in (j['apart'], -j['apart']):
            joints = j[name]
            for i in range(3):
                d = melt(d, limb(flat, at(joints[i], y), at(joints[i + 1], y), r[i], r[i + 1]), 0.05 if i else 0.09)
    tail = [j['hip'], *j['tail']]
    radii = [kind['tail'][0], *kind['tail']]
    for i in range(len(tail) - 1):
        d = melt(d, limb(flat, at(tail[i]), at(tail[i + 1]), radii[i], radii[i + 1]), 0.05)
    for part in kind['head'](flat, None):
        d = melt(d, part, 0.07)
    ears = np.minimum(*kind['ears'](flat))
    d = melt(d, ears, 0.035)
    points, faces, _, _ = marching_cubes(d.reshape(p.shape[:3]), 0, spacing=(step,) * 3)
    points += [a[0] for a in axes]
    return points.astype(np.float32), faces


def weights_of(points, bones, kind):
    names = list(bones)
    pull = []
    for n in names:
        d, _ = distance_to(points, *bones[n])
        if n[:4] in ('fore', 'hind'):
            side = 1 if n[4] == 'L' else -1
            d = d + np.clip(-points[:, 1] * side, 0, 1) * 3
            d = d * (1.35 if n[5] == '0' else 0.75)
        elif n == 'body':
            d = d * 0.62
        elif n == 'head':
            d = d * 0.7
        pull.append(1 / np.maximum(d, 0.012) ** 5)
    w = np.stack(pull, 1)
    # Ears and everything else above the neck belongs to the head alone.
    hx, hz = kind['joints']['head']
    nx, nz = kind['joints']['neck']
    up = ((points[:, 0] - nx) * (hx - nx) + (points[:, 2] - nz) * (hz - nz)) / ((hx - nx) ** 2 + (hz - nz) ** 2)
    is_head = np.clip((up - 0.45) * 3, 0, 1) * (points[:, 0] > nx - 0.22)
    only = np.zeros_like(w)
    only[:, names.index('head')] = 1
    w /= w.sum(1, keepdims=True)
    w = w * (1 - is_head[:, None]) + only * is_head[:, None]
    return names, w, is_head


def mesh_of(name, points, faces):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points.tolist(), [], faces.tolist())
    mesh.shade_smooth()
    thing = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(thing)
    return thing


def points_of(thing):
    p = np.empty(len(thing.data.vertices) * 3, dtype=np.float32)
    thing.data.vertices.foreach_get('co', p)
    return p.reshape(-1, 3)


def material(name, colour=None, rough=0.5, coat=0.0, attribute=None, sheen=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    b = nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = rough
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Coat Roughness'].default_value = 0.03
    b.inputs['Sheen Weight'].default_value = sheen
    if colour is not None:
        b.inputs['Base Color'].default_value = (*colour, 1)
    if attribute:
        a = nodes.new('ShaderNodeAttribute')
        a.attribute_name = attribute
        links.new(a.outputs['Color'], b.inputs['Base Color'])
    return m


class Animal:
    def __init__(self, name):
        self.name = name
        self.kind = kind = with_big_head(KINDS[name]())
        self.rest = bones_of(kind['joints'])
        points, faces = skin_of(kind)
        body = self.body = mesh_of(name, points, faces)
        thin = body.modifiers.new('thin', 'DECIMATE')
        thin.ratio = 0.3
        soft = body.modifiers.new('soft', 'SMOOTH')
        soft.factor, soft.iterations = 0.5, 3
        bpy.context.view_layer.objects.active = body
        for m in ('thin', 'soft'):
            bpy.ops.object.modifier_apply(modifier=m)
        points = points_of(body)
        self.add_bones(points)
        self.add_coat(points)
        self.add_face()

    def add_bones(self, points):
        rig = self.rig = bpy.data.objects.new('rig', bpy.data.armatures.new('rig'))
        bpy.context.collection.objects.link(rig)
        bpy.context.view_layer.objects.active = rig
        bpy.ops.object.mode_set(mode='EDIT')
        for name, (a, b) in self.rest.items():
            bone = rig.data.edit_bones.new(name)
            bone.head, bone.tail, bone.roll = a, b, 0
        bpy.ops.object.mode_set(mode='OBJECT')
        names, w, self.is_head = weights_of(points, self.rest, self.kind)
        for i, name in enumerate(names):
            group = self.body.vertex_groups.new(name=name)
            for v in np.nonzero(w[:, i] > 0.01)[0]:
                group.add([int(v)], float(w[v, i]), 'REPLACE')
        skin = self.body.modifiers.new('rig', 'ARMATURE')
        skin.object = rig

    def add_coat(self, points):
        j, kind = self.kind['joints'], self.kind
        tail = [j['hip'], *j['tail']]
        d = [distance_to(points, (a[0], 0, a[1]), (b[0], 0, b[1])) for a, b in zip(tail[1:], tail[2:])]
        nearest = np.argmin([x[0] for x in d], 0)
        along = (nearest + np.array([x[1] for x in d])[nearest, np.arange(len(points))]) / len(d)
        on_tail = (np.min([x[0] for x in d], 0) < 0.24) * (points[:, 0] < tail[1][0] + 0.02)
        on_leg = np.min([distance_to(points, *b)[0] for n, b in self.rest.items() if n[:4] in ('fore', 'hind') and n[5] != '0'], 0) < 0.12
        ears = np.minimum(*kind['ears'](points)) < 0.015
        near = dict(tail=on_tail * 1.0, tail_at=along, leg=on_leg * 1.0, ear=ears * 1.0, head=self.is_head)
        colour = np.clip(kind['coat'](points, near), 0, 1)
        colours = self.body.data.color_attributes.new('coat', 'FLOAT_COLOR', 'POINT')
        colours.data.foreach_set('color', np.concatenate([colour, np.ones((len(points), 1))], 1).astype(np.float32).ravel())
        # How long the fur is: short on the face, the legs and the ears, longest on the chest and the tail.
        length = np.full(len(points), 0.75)
        length = np.where(near['leg'] > 0.5, 0.42, length)
        length = np.where(self.is_head > 0.6, 0.36, length)
        length = np.where(near['ear'] > 0.5, 0.2, length)
        chest = np.clip((points[:, 0] - j['chest'][0]) * 5, 0, 1) * (self.is_head < 0.5) * (near['leg'] < 0.5)
        length = np.maximum(length, chest * 1.0)
        length = np.where(near['tail'] > 0.5, 1.0 if self.name in ('fox', 'dog', 'rabbit') else 0.62, length)
        nose = np.linalg.norm(points - np.array(kind['nose'][0]), axis=1)
        eyes = np.min([np.linalg.norm(points - np.array(kind['eye'][0]) * (1, s, 1), axis=1) for s in (1, -1)], 0)
        length = np.where((nose < 0.07) | (eyes < kind['eye'][1] * 1.25), 0.06, length)
        self.body.data.materials.append(material('skin', rough=0.8, attribute='coat'))
        self.add_fur(points, colour, length)

    def add_fur(self, points, colour, length):
        """Strands that keep their place on the skin, so the coat never flickers when the animal moves."""
        body, rng = self.body.data, np.random.default_rng(7)
        body.calc_loop_triangles()
        tris = np.empty(len(body.loop_triangles) * 3, dtype=np.int64)
        body.loop_triangles.foreach_get('vertices', tris)
        self.tris = tris = tris.reshape(-1, 3)
        a, b, c = (points[tris[:, i]] for i in range(3))
        area = np.linalg.norm(np.cross(b - a, c - a), axis=1)
        n = STRANDS
        self.on = on = rng.choice(len(tris), n, p=area / area.sum())
        u, v = rng.random(n), rng.random(n)
        u, v = np.where(u + v > 1, 1 - u, u), np.where(u + v > 1, 1 - v, v)
        self.spot = np.stack([1 - u - v, u, v], 1).astype(np.float32)
        mix = lambda values: (values[tris[on]] * self.spot.reshape(n, 3, *[1] * (values.ndim - 1))).sum(1)
        root = mix(points)
        self.long = (mix(length) * self.kind['fur'] * (0.7 + 0.6 * rng.random(n))).astype(np.float32)
        self.messy = rng.normal(0, 1, (n, 3)).astype(np.float32)
        # Which way the fur lies: from the nose back over the body, and down the legs.
        flow = self.flow_at(root)
        frame = self.frames(points)
        self.lies = np.einsum('nij,ni->nj', frame, flow)
        self.lies[:, 2] = 0
        self.lies /= np.maximum(np.linalg.norm(self.lies, axis=1, keepdims=True), 1e-6)
        # Strands lean towards a neighbour, which makes the tufts.
        lead = rng.choice(n, n // 14, replace=False)
        self.lead = lead[cKDTree(root[lead]).query(root)[1]]
        fur = self.fur = bpy.data.hair_curves.new('fur')
        fur.add_curves([STEPS] * n)
        shade = np.clip(mix(colour) * (0.86 + 0.28 * rng.random((n, 1))), 0, 1)
        tint = fur.attributes.new('coat', 'FLOAT_COLOR', 'CURVE')
        tint.data.foreach_set('color', np.concatenate([shade, np.ones((n, 1))], 1).astype(np.float32).ravel())
        thick = fur.attributes.get('radius') or fur.attributes.new('radius', 'FLOAT', 'POINT')
        taper = np.linspace(1, 0.12, STEPS) * 0.0042
        thick.data.foreach_set('value', np.tile(taper, n).astype(np.float32))
        fur.materials.append(material('fur', rough=0.5, attribute='coat', sheen=0.15))
        bpy.context.collection.objects.link(bpy.data.objects.new('fur', fur))

    def flow_at(self, root):
        near = np.stack([distance_to(root, *b)[0] for b in self.rest.values()], 1)
        ways = []
        for name, (a, b) in self.rest.items():
            way = Vector(b) - Vector(a)
            ways.append((way if name[:4] in ('fore', 'hind', 'tail') else -way).normalized())
        w = 1 / near**4
        flow = (w / w.sum(1, keepdims=True)) @ np.array(ways, dtype=np.float32)
        from_nose = root - np.array(self.kind['nose'][0], dtype=np.float32)
        from_nose /= np.linalg.norm(from_nose, axis=1, keepdims=True)
        t = np.clip(w[:, list(self.rest).index('head')] / w.sum(1), 0, 1)[:, None]
        return flow * (1 - t) + from_nose * t

    def frames(self, points):
        """For every strand, two directions along the skin and one straight out of it."""
        a, b, c = (points[self.tris[self.on, i]] for i in range(3))
        x = b - a
        out = np.cross(x, c - a)
        x /= np.linalg.norm(x, axis=1, keepdims=True)
        out /= np.linalg.norm(out, axis=1, keepdims=True)
        return np.stack([x, np.cross(out, x), out], 2)

    def comb(self):
        """Puts every strand where its piece of skin is now."""
        seen = self.body.evaluated_get(bpy.context.evaluated_depsgraph_get())
        points = points_of(seen)
        root = (points[self.tris[self.on]] * self.spot[:, :, None]).sum(1)
        frame = self.frames(points)
        lies = np.einsum('nij,nj->ni', frame, self.lies)
        out = frame[:, :, 2]
        long = self.long[:, None]
        t = np.linspace(0, 1, STEPS)[:, None, None]
        strand = root + long * (out * (0.62 * t - 0.34 * t * t) + lies * (0.35 * t + 0.6 * t * t) + self.messy * 0.09 * t * t)
        strand[..., 2] -= long[:, 0] * 0.10 * t[..., 0] ** 2
        drawn = np.linalg.norm(root[self.lead] - root, axis=1)[:, None] < 0.09
        strand += (strand[:, self.lead] - strand) * 0.42 * t * t * drawn
        self.fur.position_data.foreach_set('vector', strand.transpose(1, 0, 2).astype(np.float32).ravel())
        self.fur.update_tag()

    def add_face(self):
        """Eyes, a nose and whiskers ride on the head's bone."""
        kind = self.kind
        (ex, ey, ez), r, iris = kind['eye']
        white = material('eye', iris, rough=0.25, coat=1)
        black = material('pupil', (0.004, 0.004, 0.005), rough=0.12, coat=1)
        rim = material('rim', (0.03, 0.018, 0.012), rough=0.4)
        glint = material('glint', (1, 1, 1))
        glint.node_tree.nodes['Principled BSDF'].inputs['Emission Color'].default_value = (1, 1, 1, 1)
        glint.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 2.2
        self.eyes, self.lids = [], []
        for side in (1, -1):
            out = Vector((0.86, 0.5 * side, 0.1)).normalized()
            at = Vector((ex, ey * side, ez))
            at = at - out * r * 0.42
            # The lids: a dark rim that a closed eye leaves behind.
            self.lids.append(self.dot(at - out * r * 0.24, (r * 1.1,) * 3, rim))
            self.eyes.append(self.dot(at, (r, r, r), white))
            self.eyes.append(self.dot(at + out * r * (1.06 - kind['pupil']), (r * kind['pupil'],) * 3, black))
            self.eyes.append(self.dot(at + (out * 0.98 + Vector((0, -0.32, 0.42))) * r, (r * 0.17,) * 3, glint))
        at, size, colour = kind['nose']
        self.dot(Vector(at), size, material('nose', colour, rough=0.35, coat=0.6))
        if not kind['whiskers']:
            return
        hair = material('whisker', (0.9, 0.9, 0.9), rough=0.4)
        x, _, z = at
        for side in (1, -1):
            for k, lift in enumerate((-0.10, 0.0, 0.09)):
                line = bpy.data.curves.new('whisker', 'CURVE')
                line.dimensions, line.bevel_depth = '3D', 0.0022
                s = line.splines.new('BEZIER')
                s.bezier_points.add(1)
                a, b = Vector((x - 0.06, 0.055 * side, z - 0.05)), Vector((x - 0.10 - 0.03 * k, 0.34 * side, z - 0.05 + lift))
                for point, co in zip(s.bezier_points, (a, b)):
                    point.co = co
                    point.handle_left_type = point.handle_right_type = 'AUTO'
                s.bezier_points[1].radius = 0.2
                thing = bpy.data.objects.new('whisker', line)
                line.materials.append(hair)
                bpy.context.collection.objects.link(thing)
                self.ride(thing, Matrix.Identity(4))

    def dot(self, at, size, mat):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16)
        thing = bpy.context.object
        bpy.ops.object.shade_smooth()
        thing.data.materials.append(mat)
        self.ride(thing, Matrix.Translation(at) @ Matrix.Diagonal((*size, 1)))
        return thing

    def ride(self, thing, where):
        thing['where'] = [list(row) for row in where]
        self.riders = [*getattr(self, 'riders', []), thing]

    def pose(self, joints, asleep=False):
        """Moves every bone to where its two joints are now."""
        moves = {}
        for name, (a, b) in bones_of(joints).items():
            a0, b0 = (Vector(v) for v in self.rest[name])
            a1, b1 = Vector(a), Vector(b)
            turn = atan2(b0.z - a0.z, b0.x - a0.x) - atan2(b1.z - a1.z, b1.x - a1.x)
            moves[name] = Matrix.Translation(a1) @ Matrix.Rotation(turn, 4, 'Y') @ Matrix.Translation(-a0)
            self.rig.pose.bones[name].matrix = moves[name] @ self.rig.data.bones[name].matrix_local
        for thing in self.riders:
            where = Matrix([list(row) for row in thing['where']])
            # A closed eye is a dark line where the lids meet.
            if asleep and thing in self.eyes:
                where = where @ Matrix.Diagonal((0.01, 0.01, 0.01, 1))
            if asleep and thing in self.lids:
                where = where @ Matrix.Diagonal((1, 1, 0.16, 1))
            thing.matrix_world = moves['head'] @ where
        self.comb()


# --- moving ---------------------------------------------------------------------------------------------------------------------


def bend(a, c, la, lb, way):
    """Where the joint between two bones of a leg goes, when its ends are at a and c."""
    dx, dz = c[0] - a[0], c[1] - a[1]
    d = min(sqrt(dx * dx + dz * dz), (la + lb) * 0.999)
    along = (la * la - lb * lb + d * d) / (2 * d)
    off = sqrt(max(la * la - along * along, 0)) * way
    ux, uz = dx / d, dz / d
    return (a[0] + ux * along - uz * off, a[1] + uz * along + ux * off)


def length(a, b):
    return sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2)


def leg_to(rest, top, foot, toe):
    """A leg from `top` down to a paw at `foot`. `toe` tips the paw up."""
    ankle0 = (rest[2][0] - rest[3][0], rest[2][1] - rest[3][1])
    c, s = cos(toe), sin(toe)
    ankle = (foot[0] + ankle0[0] * c - ankle0[1] * s, foot[1] + ankle0[0] * s + ankle0[1] * c)
    way = 1 if (rest[1][0] - rest[0][0]) * (rest[2][1] - rest[0][1]) - (rest[1][1] - rest[0][1]) * (rest[2][0] - rest[0][0]) < 0 else -1
    return [top, bend(top, ankle, length(rest[0], rest[1]), length(rest[1], rest[2]), way), ankle, foot]


def moved(p, dx=0.0, dz=0.0):
    return (p[0] + dx, p[1] + dz)


def turned(p, about, a):
    x, z = p[0] - about[0], p[1] - about[1]
    return (about[0] + x * cos(a) - z * sin(a), about[1] + x * sin(a) + z * cos(a))


def tail_of(j, hip, lift, sway):
    """The tail as a chain from the hip. `lift` turns all of it, `sway` bends it more towards the tip."""
    out, joints = [], [j['hip'], *j['tail']]
    at, turn = hip, lift
    for i in range(len(joints) - 1):
        turn += sway * (0.5 + 0.4 * i)
        step = (joints[i + 1][0] - joints[i][0], joints[i + 1][1] - joints[i][1])
        x, z = turned(step, (0, 0), turn)
        at = (at[0] + x, at[1] + z)
        out.append(at)
    return out


def head_at(j, chest, nod=0.0, lean=0.0):
    """Neck and head, turned around the chest and then around the neck."""
    d = (chest[0] - j['chest'][0], chest[1] - j['chest'][1])
    neck, head, snout = (turned(moved(j[k], *d), chest, lean) for k in ('neck', 'head', 'snout'))
    return dict(neck=neck, head=turned(head, neck, nod), snout=turned(snout, neck, nod))


def lowered(height, to):
    """How far something has to turn down before it is at a height."""
    turn = 0.3
    while height(turn) > to and turn > -1.4:
        turn -= 0.02
    return turn


def stride(phase, reach, lift, stance=0.62):
    """Where a paw is in its step: pushing back along the ground, then swinging forward through the air."""
    phase %= 1
    if phase < stance:
        return reach * (0.5 - phase / stance), 0.0, 0.0
    t = (phase - stance) / (1 - stance)
    ease = t * t * (3 - 2 * t)
    return reach * (ease - 0.5), lift * sin(pi * t), -0.7 * sin(pi * t)


def walk(a, t):
    j = a.kind['joints']
    bob = 0.012 * sin(4 * pi * t)
    hip, chest = moved(j['hip'], 0, bob), moved(j['chest'], 0, -bob)
    out = dict(j, hip=hip, chest=chest, tail=tail_of(j, hip, 0.05, 0.05 * sin(2 * pi * t)))
    out.update(head_at(j, chest, nod=0.035 * sin(4 * pi * t + 0.8)))
    for name, phases in (('hind', (0, 0.5)), ('fore', (0.25, 0.75))):
        top = moved(j[name][0], 0, bob if name == 'hind' else -bob)
        for side, phase in zip('LR', phases):
            dx, dz, toe = stride(t + phase, 0.44, 0.13)
            out[name + side] = leg_to(j[name], top, moved(j[name][3], dx, dz), toe)
    return out


def hop(a, t):
    """How a rabbit gets about: the hind legs push, the body flies, the front paws land first."""
    j = a.kind['joints']
    air = max(0.0, sin(2 * pi * (t - 0.18)))
    pitch = 0.20 * cos(2 * pi * (t - 0.18)) * (1 if 0.1 < t < 0.75 else 0.35)
    middle = ((j['hip'][0] + j['chest'][0]) / 2, (j['hip'][1] + j['chest'][1]) / 2)
    place = lambda p: moved(turned(p, middle, pitch), 0, 0.17 * air)
    hip, chest = place(j['hip']), place(j['chest'])
    out = dict(j, hip=hip, chest=chest, tail=tail_of(j, hip, 0, 0))
    out.update(head_at(j, chest, nod=-pitch * 0.5))
    reach = -cos(2 * pi * (t - 0.18))
    for name, dx in (('hind', 0.22 * reach + 0.05), ('fore', 0.20 * reach)):
        foot = moved(j[name][3], dx, 0.19 * air)
        for side in 'LR':
            out[name + side] = leg_to(j[name], place(j[name][0]), foot, (-0.9 if name == 'hind' else 0.4) * air)
    return out


def stand(a, t):
    j = a.kind['joints']
    breath = 0.008 * sin(2 * pi * t)
    chest = moved(j['chest'], 0, breath)
    wag = 0.16 if a.name == 'dog' else 0.05
    return dict(j, chest=chest, tail=tail_of(j, j['hip'], 0.04, wag * sin(2 * pi * t)), **head_at(j, chest, nod=0.03 * sin(2 * pi * t + 1)))


def sit(a, t):
    j = a.kind['joints']
    if a.name == 'rabbit':
        return stand(a, t)
    breath = 0.008 * sin(2 * pi * t)
    low = 0.40
    hip = (j['hip'][0] + 0.18, low)
    span = length(j['hip'], j['chest'])
    chest = moved(turned((hip[0] + span, hip[1]), hip, 0.52), 0, breath)
    out = dict(j, hip=hip, chest=chest)
    out.update(head_at(j, chest, nod=0.03 * sin(2 * pi * t + 1), lean=0.10))
    out['tail'] = tail_of(j, hip, 0.75 if a.name != 'fox' else -0.25, 0.05 * sin(2 * pi * t))
    top = moved(chest, 0.02, -0.12)
    out['fore'] = leg_to(j['fore'], top, (chest[0] + 0.14, 0.05), 0)
    out['hind'] = [moved(hip, 0.06, -0.02), (hip[0] + 0.36, 0.42), (hip[0] + 0.06, 0.10), (hip[0] + 0.30, 0.05)]
    return out


def eat(a, t):
    """Down to the bowl, chewing."""
    j = a.kind['joints']
    chew = 0.05 * sin(4 * pi * t)
    small = a.name == 'rabbit'
    chest = moved(j['chest'], 0.02, -0.05 if small else -0.17)
    hip = moved(j['hip'], 0, 0 if small else -0.02)
    out = dict(j, hip=hip, chest=chest, tail=tail_of(j, hip, 0.1, 0.06 * sin(2 * pi * t)))
    # The neck bends until the nose is in the bowl.
    lean = lowered(lambda v: head_at(j, chest, nod=-0.38, lean=v)['snout'][1], 0.2)
    out.update(head_at(j, chest, nod=-0.38 + chew, lean=lean))
    out['fore'] = leg_to(j['fore'], moved(j['fore'][0], 0.02, -0.05 if small else -0.17), moved(j['fore'][3], 0.03, 0), 0)
    out['hind'] = leg_to(j['hind'], moved(j['hind'][0], 0, 0 if small else -0.02), j['hind'][3], 0)
    return out


def sleep(a, t):
    j = a.kind['joints']
    breath = 0.014 * sin(2 * pi * t)
    small = a.name == 'rabbit'
    hip = moved(j['hip'], 0, 0.33 - j['hip'][1])
    chest = moved(j['chest'], 0, 0.31 - j['chest'][1] + breath)
    out = dict(j, hip=hip, chest=chest)
    # The head comes to rest on the paws, and then the nose does.
    lean = lowered(lambda v: head_at(j, chest, lean=v)['head'][1], 0.42 if small else 0.36)
    nod = lowered(lambda v: head_at(j, chest, nod=v, lean=lean)['snout'][1], 0.3 if small else 0.2)
    out.update(head_at(j, chest, nod=nod, lean=lean))
    out['tail'] = tail_of(j, hip, 0.55 if a.name != 'fox' else -0.3, 0.02 * sin(2 * pi * t))
    x, _ = chest
    out['fore'] = [(x, 0.26), (x - 0.12, 0.10), (x + 0.16, 0.07), (x + 0.34, 0.06)]
    x, _ = hip
    out['hind'] = [(x + 0.04, 0.28), (x + 0.32, 0.30), (x + 0.02, 0.08), (x + 0.26, 0.06)]
    return out


def moves_for(name):
    go = hop if name == 'rabbit' else walk
    return dict(walk=(go, 16), sit=(sit, 8), stand=(stand, 8), eat=(eat, 8), sleep=(sleep, 8))


# --- pictures -------------------------------------------------------------------------------------------------------------------


def light(kind, at, size, power, colour=(1, 1, 1)):
    lamp = bpy.data.objects.new(kind, bpy.data.lights.new(kind, 'AREA'))
    lamp.data.energy, lamp.data.size, lamp.data.color = power, size, colour
    lamp.location = at
    lamp.rotation_euler = (Vector((0, 0, 0.7)) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.collection.objects.link(lamp)


def set_up(samples):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    if threads := int(os.environ.get('THREADS', 0)):
        scene.render.threads_mode, scene.render.threads = 'FIXED', threads
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces, scene.cycles.diffuse_bounces, scene.cycles.glossy_bounces = 4, 2, 2
    scene.cycles_curves.shape = 'RIBBONS'
    scene.render.film_transparent = True
    scene.render.use_persistent_data = False
    scene.render.resolution_x, scene.render.resolution_y = PIXELS, round(PIXELS * HIGH / WIDE)
    scene.view_settings.view_transform = 'Standard'
    world = scene.world = bpy.data.worlds.new('world')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs[0].default_value = (0.93, 0.95, 1, 1)
    world.node_tree.nodes['Background'].inputs[1].default_value = 0.55
    camera = scene.camera = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
    camera.data.type, camera.data.ortho_scale = 'ORTHO', WIDE
    aim = Vector((-0.12, 0, HIGH / 2 - 0.13))
    camera.location = aim + Vector((sin(TURN) * 10, -cos(TURN) * 10, 1.0))
    camera.rotation_euler = (aim - camera.location).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.collection.objects.link(camera)
    light('key', (2.6, -4.2, 4.4), 2.4, 420, (1, 0.96, 0.9))
    light('rim', (-3.6, 2.6, 3.6), 1.6, 380, (0.9, 0.95, 1))
    light('fill', (-2.5, -5, 1.2), 4, 110)


def strip(animal, move, frames, samples):
    """One movement as a row of frames."""
    pose, count = frames
    scene = bpy.context.scene
    pictures = []
    for i in range(count):
        animal.pose(pose(animal, i / count), asleep=move == 'sleep')
        scene.render.filepath = f'/tmp/pets/{animal.name}-{move}-{i}.png'
        bpy.ops.render.render(write_still=True)
        pictures.append(Image.open(scene.render.filepath).convert('RGBA'))
    w, h = pictures[0].size
    row = Image.new('RGBA', (w * count, h))
    for i, p in enumerate(pictures):
        row.paste(p, (i * w, 0))
    return row


def main(names, out, samples, only=None):
    out.mkdir(parents=True, exist_ok=True)
    for name in names:
        set_up(samples)
        animal = Animal(name)
        for move, frames in moves_for(name).items():
            if only and move not in only:
                continue
            strip(animal, move, frames if not only else (frames[0], min(frames[1], 2)), samples).save(
                out / f'{name}-{move}.webp', quality=88, method=6
            )
            print('SAVED', name, move, flush=True)


if __name__ == '__main__':
    given = [v for v in sys.argv[1:] if v in KINDS]
    draft = '--draft' in sys.argv
    main(given or list(KINDS), Path('/tmp/pets/draft') if draft else OUT, 10 if draft else 40, ['walk', 'sit', 'eat', 'sleep'] if draft else None)
