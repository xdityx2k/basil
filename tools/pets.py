# Models the four pets and saves each as one small file that the page draws live: a skin with bones, the colour of the coat at every
# point, how long the fur is there and which way it lies. Run it with: npm run draw:pets
#
# A body is a set of soft shapes melted into one skin. Its bones are plain segments between joints, seen from the side. How it moves
# is up to the page: client/src/pet/poses.ts.
import base64
import json
import sys
from pathlib import Path

import bpy
import numpy as np
from skimage.measure import marching_cubes

OUT = Path(__file__).parent.parent / 'client' / 'public' / 'pets'
TRIANGLES = 20_000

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


def ball(p, at, r):
    r = np.array(r, dtype=np.float32)
    return (np.linalg.norm((p - np.array(at, dtype=np.float32)) / r, axis=-1) - 1) * r.min()


# --- the animals ----------------------------------------------------------------------------------------------------------------
# Joints are (x, z), with x towards the nose. Legs also have a distance from the middle.

# Every animal is built the way it is under its fur: a deep chest, a waist that lifts behind it, a heavy thigh and a thin shin.


def cat():
    return dict(
        joints=dict(
            hip=(-0.52, 0.76), chest=(0.24, 0.72), neck=(0.45, 0.89), head=(0.65, 1.07), snout=(0.85, 1.03),
            tail=[(-0.72, 0.80), (-0.98, 0.80), (-1.18, 0.95), (-1.24, 1.22)],
            fore=[(0.26, 0.62), (0.17, 0.42), (0.21, 0.17), (0.28, 0.045)],
            hind=[(-0.50, 0.68), (-0.31, 0.43), (-0.62, 0.21), (-0.49, 0.045)],
            apart=0.105,
        ),
        body=dict(chest=0.215, waist=0.185, hip=0.205, belly=0.025, narrow=1.18, neck=0.135),
        legs=dict(fore=[0.115, 0.066, 0.048, 0.055], hind=[0.175, 0.105, 0.047, 0.055]),
        tail=[0.052, 0.048, 0.046, 0.038],
        head=lambda p: [
            ball(p, (0.655, 0, 1.09), (0.16, 0.158, 0.142)),
            *(ball(p, (0.80, 0.032 * s, 1.022), (0.055, 0.045, 0.040)) for s in (1, -1)),
            ball(p, (0.785, 0, 1.0), (0.05, 0.045, 0.045)),
            limb(p, (0.70, 0, 1.13), (0.83, 0, 1.055), 0.06, 0.03),
            *(limb(p, (0.66, 0.075 * s, 1.04), (0.74, 0.082 * s, 1.03), 0.08, 0.05) for s in (1, -1)),
        ],
        ear=((0.625, 0.098, 1.185), (0.605, 0.142, 1.355)), ear_shape=(0.088, 0.012, (2.1, 1, 1)),
        eye=((0.788, 0.074, 1.095), 0.042, (0.34, 0.40, 0.10), (0.90, 0.40)),
        nose=((0.858, 0, 1.052), (0.014, 0.019, 0.013), (0.55, 0.22, 0.21)),
        fur=0.062, coat=cat_coat, lid=(0.50, 0.22, 0.07), big=1.42, short=0.72, pupil=(0.56, 0.86), whiskers=True, droops=False, fluffy=False, feathers=False, tail_fur=0.6,
    )  # fmt: skip


def dog():
    """A golden retriever, a few months old: more head than legs, and paws it still has to grow into."""
    return dict(
        joints=dict(
            hip=(-0.44, 0.70), chest=(0.20, 0.70), neck=(0.36, 0.92), head=(0.55, 1.14), snout=(0.93, 1.03),
            tail=[(-0.62, 0.77), (-0.80, 0.85), (-0.95, 0.98), (-1.04, 1.16)],
            fore=[(0.22, 0.58), (0.13, 0.39), (0.17, 0.16), (0.25, 0.07)],
            hind=[(-0.42, 0.62), (-0.24, 0.41), (-0.52, 0.21), (-0.39, 0.07)],
            apart=0.145,
        ),
        body=dict(chest=0.275, waist=0.235, hip=0.235, belly=0.0, narrow=1.12, neck=0.19),
        legs=dict(fore=[0.145, 0.098, 0.078, 0.088], hind=[0.195, 0.128, 0.074, 0.086]),
        tail=[0.07, 0.068, 0.062, 0.03],
        head=lambda p: [
            # The skull, a clear step down to the muzzle, and cheeks.
            ball(p, (0.535, 0, 1.185), (0.205, 0.198, 0.182)),
            ball(p, (0.655, 0, 1.225), (0.105, 0.135, 0.095)),
            limb(p, (0.70, 0, 1.095), (0.865, 0, 1.075), 0.108, 0.088, (1, 0.96, 1)),
            *(limb(p, (0.72, 0.05 * s, 1.055), (0.875, 0.048 * s, 1.035), 0.075, 0.062) for s in (1, -1)),
            *(ball(p, (0.60, 0.115 * s, 1.09), (0.10, 0.075, 0.085)) for s in (1, -1)),
        ],
        jaw=lambda p: limb(p, (0.66, 0, 0.995), (0.835, 0, 0.955), 0.062, 0.05, (1, 0.86, 1)),
        tongue=((0.80, 0, 0.990), (0.925, 0, 0.965), (0.955, 0, 0.900)),
        ear=((0.505, 0.165, 1.250), (0.600, 0.250, 1.030)), ear_shape=(0.085, 0.098, (1, 1.75, 1)),
        eye=((0.728, 0.098, 1.200), 0.046, (0.085, 0.034, 0.012), (0.90, 0.36)),
        nose=((0.945, 0, 1.108), (0.040, 0.054, 0.038), (0.016, 0.013, 0.013)),
        fur=0.115, coat=dog_coat, lid=(0.52, 0.30, 0.12), big=1.12, short=1, pupil=(0.66, 0.66), whiskers=False, droops=True, fluffy=True, feathers=True, tail_fur=1.7,
    )  # fmt: skip


def fox():
    return dict(
        joints=dict(
            hip=(-0.46, 0.80), chest=(0.26, 0.77), neck=(0.45, 0.95), head=(0.66, 1.15), snout=(0.99, 1.06),
            tail=[(-0.66, 0.82), (-0.90, 0.67), (-1.15, 0.52), (-1.40, 0.47)],
            fore=[(0.28, 0.68), (0.19, 0.48), (0.22, 0.19), (0.29, 0.045)],
            hind=[(-0.44, 0.72), (-0.27, 0.48), (-0.58, 0.24), (-0.46, 0.045)],
            apart=0.095,
        ),
        body=dict(chest=0.205, waist=0.165, hip=0.185, belly=0.03, narrow=1.18, neck=0.135),
        legs=dict(fore=[0.108, 0.060, 0.043, 0.052], hind=[0.162, 0.095, 0.044, 0.052]),
        tail=[0.06, 0.112, 0.125, 0.035],
        head=lambda p: [
            ball(p, (0.665, 0, 1.17), (0.135, 0.132, 0.112)),
            limb(p, (0.76, 0, 1.125), (0.965, 0, 1.065), 0.072, 0.029),
            limb(p, (0.74, 0, 1.075), (0.93, 0, 1.035), 0.045, 0.022),
            *(limb(p, (0.655, 0.085 * s, 1.11), (0.75, 0.102 * s, 1.065), 0.078, 0.038) for s in (1, -1)),
        ],
        ear=((0.625, 0.088, 1.25), (0.60, 0.124, 1.435)), ear_shape=(0.088, 0.012, (1.9, 1, 1)),
        eye=((0.782, 0.074, 1.178), 0.034, (0.50, 0.25, 0.04), (0.86, 0.48)),
        nose=((0.992, 0, 1.078), (0.020, 0.024, 0.018), (0.014, 0.012, 0.012)),
        fur=0.10, coat=fox_coat, lid=(0.52, 0.17, 0.035), big=1.36, short=0.74, pupil=(0.62, 0.82), whiskers=True, droops=False, fluffy=True, feathers=False, tail_fur=1.5,
    )  # fmt: skip


def rabbit():
    return dict(
        joints=dict(
            hip=(-0.36, 0.42), chest=(0.13, 0.36), neck=(0.29, 0.47), head=(0.45, 0.65), snout=(0.67, 0.59),
            tail=[(-0.61, 0.40), (-0.65, 0.43), (-0.68, 0.46), (-0.70, 0.49)],
            fore=[(0.18, 0.30), (0.10, 0.19), (0.16, 0.08), (0.24, 0.035)],
            hind=[(-0.32, 0.34), (-0.10, 0.23), (-0.42, 0.07), (-0.15, 0.04)],
            apart=0.115,
        ),
        body=dict(chest=0.195, waist=0.235, hip=0.255, belly=0.05, narrow=1.05, neck=0.15),
        legs=dict(fore=[0.085, 0.055, 0.045, 0.048], hind=[0.19, 0.13, 0.055, 0.055]),
        tail=[0.06, 0.068, 0.07, 0.06],
        head=lambda p: [
            ball(p, (0.455, 0, 0.665), (0.150, 0.122, 0.132)),
            limb(p, (0.52, 0, 0.635), (0.62, 0, 0.60), 0.094, 0.062),
            *(ball(p, (0.635, 0.025 * s, 0.585), (0.042, 0.036, 0.034)) for s in (1, -1)),
        ],
        ear=((0.385, 0.058, 0.775), (0.300, 0.098, 1.10)), ear_shape=(0.042, 0.056, (2.2, 1, 1)),
        eye=((0.525, 0.107, 0.70), 0.034, (0.045, 0.022, 0.014), (0.36, 0.92)),
        nose=((0.678, 0, 0.618), (0.012, 0.017, 0.011), (0.55, 0.26, 0.25)),
        fur=0.082, coat=rabbit_coat, lid=(0.42, 0.33, 0.25), big=1.32, short=1, pupil=(0.78, 0.78), whiskers=True, droops=False, fluffy=False, feathers=False, tail_fur=1.0,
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


def near_line(p, points, r):
    """1 on a line across the face, on both sides of it, and 0 away from it."""
    side = np.stack([p[:, 0], np.abs(p[:, 1]), p[:, 2]], 1)
    d = np.min([distance_to(side, a, b)[0] for a, b in zip(points, points[1:])], 0)
    return np.clip(1.5 - d / r, 0, 1)


def cat_coat(p, near):
    ginger, dark, cream = rgb(0.56, 0.235, 0.065), rgb(0.27, 0.085, 0.02), rgb(0.84, 0.70, 0.54)
    x, y, z = p.T
    warm = noise(p, 7)
    c = blend(np.tile(ginger, (len(p), 1)), ginger * 1.35, warm * 0.6)
    stripes = np.sin(x * 25 + 2.4 * np.sin(z * 7) + warm * 2.6) * 0.5 + 0.5
    c = blend(c, dark, (stripes - 0.56) * 3.2 * np.clip((z - 0.42) * 4, 0, 1) * (near['head'] < 0.5) * 0.85)
    legs = np.sin(z * 46 + warm) * 0.5 + 0.5
    c = blend(c, dark, (legs - 0.62) * 2.4 * (near['leg'] > 0.5) * np.clip((z - 0.12) * 9, 0, 1))
    rings = np.sin(near['tail_at'] * 28) * 0.5 + 0.5
    c = np.where(near['tail'][:, None] > 0.5, blend(np.tile(ginger, (len(p), 1)), dark, (rings - 0.5) * 2.6), c)
    brow = (near['head'] > 0.5) * (z > 1.14) * np.clip((np.sin(np.abs(y) * 88) - 0.1) * 2, 0, 1) * (x < 0.80)
    c = blend(c, dark, brow * 0.7)
    c = blend(c, dark, near_line(p, [(0.77, 0.105, 1.09), (0.62, 0.17, 1.06)], 0.014) * 0.7)
    pale = np.maximum.reduce([
        np.clip((1.055 - z) * 26, 0, 1) * np.clip((x - 0.745) * 22, 0, 1) * (near['head'] > 0.5),
        np.clip((0.985 - z) * 14, 0, 1) * (near['head'] > 0.5),
        np.clip((0.58 - z) * 9, 0, 1) * (np.abs(y) < 0.10) * (near['leg'] < 0.5),
        np.clip((0.085 - z) * 26, 0, 1),
        np.clip((x - 0.34) * 7, 0, 1) * np.clip((0.88 - z) * 6, 0, 1) * np.clip(1.1 - near['head'] * 1.6, 0, 1),
        near_line(p, [(0.80, 0.07, 1.135), (0.77, 0.10, 1.12)], 0.014) * 0.6,
    ])  # fmt: skip
    c = blend(c, cream, pale)
    c = blend(c, rgb(0.62, 0.36, 0.28), near['in_ear'] * 0.85)
    return blend(c, rgb(0.09, 0.04, 0.03), near_line(p, [(0.862, 0.0, 1.03), (0.845, 0.025, 1.01), (0.81, 0.055, 1.005)], 0.007) * 0.7)


def dog_coat(p, near):
    gold, cream, deep = rgb(0.62, 0.345, 0.125), rgb(0.90, 0.735, 0.50), rgb(0.40, 0.175, 0.05)
    dark = rgb(0.035, 0.02, 0.016)
    x, y, z = p.T
    body, head = near['head'] < 0.5, near['head'] > 0.5
    c = blend(np.tile(gold, (len(p), 1)), deep, (noise(p, 4) - 0.5) * 0.45 + np.clip((z - 0.80) * 2.4, 0, 0.42) * body)
    # Paler underneath, on the chest, the paws, and under the tail.
    c = blend(c, cream, np.clip((0.62 - z) * 3.2, 0, 0.8) * (near['leg'] < 0.5) * body)
    c = blend(c, cream, np.clip((0.30 - z) * 4, 0, 0.75))
    c = blend(c, cream, np.clip((x - 0.30) * 4, 0, 0.85) * np.clip((1.02 - z) * 4, 0, 1) * np.clip(1.1 - near['head'] * 1.6, 0, 1))
    c = blend(c, cream, near['tail'] * np.clip((0.90 - z) * 5 + 0.25, 0, 0.7))
    # The face: a pale muzzle and brows, a blaze that fades up between the eyes, and darker ears.
    c = blend(c, cream, np.clip((x - 0.70) * 7, 0, 0.88) * head * np.clip((1.20 - z) * 8, 0, 1))
    c = blend(c, cream, np.exp(-((y / 0.042) ** 2)) * np.clip((x - 0.60) * 8, 0, 0.6) * head)
    c = blend(c, cream, near_line(p, [(0.735, 0.062, 1.285), (0.700, 0.105, 1.290)], 0.022) * 0.55)
    c = blend(c, deep, near['ear'] * (0.55 + 0.4 * noise(p, 11)))
    c = blend(c, deep, head * np.clip((z - 1.27) * 5, 0, 0.35))
    # The rims of the eyes, the lips and the line between nose and mouth are dark in every dog.
    c = blend(c, dark, near_line(p, [(0.775, 0.070, 1.178), (0.745, 0.125, 1.180), (0.72, 0.142, 1.205)], 0.013) * 0.85)
    c = blend(c, dark, near_line(p, [(0.955, 0.0, 1.075), (0.945, 0.0, 1.030)], 0.008) * 0.9)
    c = blend(c, dark, near_line(p, [(0.940, 0.0, 1.022), (0.925, 0.055, 1.000), (0.84, 0.112, 0.995), (0.74, 0.135, 1.020)], 0.011) * 0.92)
    return blend(c, dark, near['toes'] * 0.55)


def fox_coat(p, near):
    red, white, black = rgb(0.58, 0.175, 0.030), rgb(0.86, 0.81, 0.74), rgb(0.022, 0.017, 0.016)
    x, y, z = p.T
    c = blend(np.tile(red, (len(p), 1)), rgb(0.70, 0.30, 0.08), noise(p, 8) * 0.55)
    c = blend(c, red * 0.55, np.clip((z - 0.90) * 6, 0, 1) * (near['head'] < 0.5) * 0.6)
    c = blend(c, white, np.clip((0.66 - z) * 9, 0, 1) * (np.abs(y) < 0.10) * (near['leg'] < 0.5) * (near['tail'] < 0.5))
    c = blend(c, white, np.clip((x - 0.32) * 7, 0, 1) * np.clip((0.99 - z) * 8, 0, 1) * np.clip(1.1 - near['head'] * 1.6, 0, 1))
    face = 1.105 - (x - 0.75) * 0.16 + np.clip(np.abs(y) - 0.05, 0, 1) * 0.25
    c = blend(c, white, np.clip((face - z) * 40, 0, 1) * np.clip((x - 0.62) * 12, 0, 1) * (near['head'] > 0.5))
    c = blend(c, black, np.clip((0.40 - z) * 6, 0, 0.95) * (near['leg'] > 0.5))
    c = blend(c, black, near['tail'] * np.clip((noise(p, 16) - 0.55) * 2, 0, 0.45))
    c = blend(c, white, np.clip((near['tail_at'] - 0.80) * 14, 0, 1) * (near['tail'] > 0.5))
    c = blend(c, rgb(0.70, 0.55, 0.44), near['in_ear'] * 0.9)
    c = blend(c, black, near['ear'] * (1 - near['in_ear']) * np.clip((z - 1.40) * 14, 0, 1))
    c = blend(c, black, near_line(p, [(0.90, 0.045, 1.085), (0.80, 0.082, 1.135)], 0.010) * 0.55)
    return blend(c, black, near_line(p, [(0.985, 0.0, 1.05), (0.93, 0.034, 1.04), (0.83, 0.07, 1.045)], 0.007) * 0.8)


def rabbit_coat(p, near):
    grey, white, brown = rgb(0.33, 0.235, 0.16), rgb(0.86, 0.81, 0.75), rgb(0.15, 0.10, 0.068)
    x, y, z = p.T
    c = blend(np.tile(grey, (len(p), 1)), brown, noise(p, 11) * 0.75)
    c = blend(c, rgb(0.44, 0.28, 0.16), np.clip((x - 0.10) * 5, 0, 1) * np.clip((0.62 - z) * 5, 0, 1) * (near['head'] < 0.5) * 0.6)
    c = blend(c, white, np.clip((0.24 - z) * 8, 0, 1) * (np.abs(y) < 0.17))
    c = blend(c, white, np.clip((0.075 - z) * 24, 0, 0.75))
    c = blend(c, white, near['tail'] * np.clip((0.46 - z) * 14 + 0.3, 0, 1))
    c = blend(c, white, np.clip((0.575 - z) * 18, 0, 0.9) * (near['head'] > 0.5))
    ring = np.linalg.norm(np.stack([x - 0.525, np.abs(y) - 0.107, z - 0.70], 1), axis=1)
    c = blend(c, white, np.clip((0.066 - ring) * 34, 0, 0.7))
    c = blend(c, brown * 0.8, near['ear'] * np.clip((z - 1.12) * 14, 0, 0.8))
    return blend(c, rgb(0.60, 0.36, 0.30), near['in_ear'] * 0.75)


KINDS = dict(cat=cat, dog=dog, rabbit=rabbit, fox=fox)

# --- from shapes to a skin with bones --------------------------------------------------------------------------------------------


def bones_of(kind):
    """Every bone as its two ends in 3D, by name."""
    j = kind['joints']
    at = lambda xz, y=0.0: (xz[0], y, xz[1])
    out = {'body': (at(j['hip']), at(j['chest'])), 'neck': (at(j['chest']), at(j['neck'])), 'nape': (at(j['neck']), at(j['head']))}
    out['head'] = (at(j['head']), at(j['snout']))
    tail = [j['hip'], *j['tail']]
    for i in range(len(tail) - 1):
        out[f'tail{i}'] = (at(tail[i]), at(tail[i + 1]))
    for name in ('fore', 'hind'):
        for side, y in (('L', j['apart']), ('R', -j['apart'])):
            for i in range(3):
                out[f'{name}{side}{i}'] = (at(j[name][i], y), at(j[name][i + 1], y))
    for side, y in (('L', 1), ('R', -1)):
        out[f'ear{side}'] = tuple((x, y * abs(v), z) for x, v, z in kind['ear'])
    return out


def distance_to(p, a, b):
    a, b = np.array(a, dtype=np.float32), np.array(b, dtype=np.float32)
    t = np.clip(((p - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1)
    return np.linalg.norm(p - a - t[:, None] * (b - a), axis=1), t


def made_young(kind):
    """A young animal's head is large for its body (`big`) and its legs are short (`short`)."""
    size, short = kind['big'], kind['short']
    legs = 0.62 * kind['joints']['hip'][1]
    drop = legs * (1 - short)
    lower = lambda z: z * short if z < legs else z - drop
    joints = {n: [(x, lower(z)) for x, z in v] if n in ('tail', 'fore', 'hind') else v for n, v in kind['joints'].items()}
    joints.update({n: (kind['joints'][n][0], lower(kind['joints'][n][1])) for n in ('hip', 'chest', 'neck', 'head')})
    x, z = kind['joints']['head']
    old, at = np.array((x, 0, z), dtype=np.float32), np.array((x, 0, z - drop), dtype=np.float32)
    grown = lambda p: tuple(float(v) for v in at + (np.array(p) - old) * size)
    around = lambda shapes: lambda p: shapes(old + (p - at) / size)
    (eye, r, iris, looks), (nose, wide, colour) = kind['eye'], kind['nose']
    snout = grown((kind['joints']['snout'][0], 0, kind['joints']['snout'][1]))
    kind['joints'] = dict(joints, snout=(snout[0], snout[2]))
    # Coats are painted on the animal as it was drawn, before all this.
    upright = lambda p: np.where(p[:, 2] < legs * short, p[:, 2] / short, p[:, 2] + drop)
    kind['drawn'] = lambda p, head: np.where(head[:, None] > 0.5, old + (p - at) / size, np.stack([p[:, 0], p[:, 1], upright(p)], 1))
    head = around(kind['head'])
    kind['head'] = lambda p: [d * size for d in head(p)]
    if 'jaw' in kind:
        jaw = around(kind['jaw'])
        kind['jaw'] = lambda p: jaw(p) * size
        kind['tongue'] = tuple(grown(v) for v in kind['tongue'])
    foot, end = (np.array(grown(v)) for v in kind['ear'])
    kind['ear'] = tuple(foot), tuple(foot + (end - foot) * (1 if kind['droops'] else 0.8))
    root, tip, flat = kind['ear_shape']
    kind['ears'] = lambda p: [limb(p, *((x, y * s, z) for x, y, z in kind['ear']), root * size, tip * size, flat) for s in (1, -1)]
    kind['eye'] = (grown(eye), r * size, iris, looks)
    kind['nose'] = (grown(nose), tuple(v * size for v in wide), colour)
    return kind


def toes_of(paw, y, r):
    """Where each toe is, and how big. The two in the middle reach furthest."""
    x, _ = paw
    return [((x + r * reach, y + r * aside, r * 0.52), (r * 0.62, r * 0.36, r * 0.50)) for aside, reach in ((-0.74, 0.62), (-0.26, 0.98), (0.26, 0.98), (0.74, 0.62))]


def between_toes(kind, points):
    """1 in the grooves between two toes, and 0 elsewhere."""
    out = np.zeros(len(points), np.float32)
    for name, radii in kind['legs'].items():
        r = radii[3]
        for side in (1, -1):
            y = kind['joints']['apart'] * side
            for aside in (-0.5, 0, 0.5):
                x = kind['joints'][name][3][0]
                d, _ = distance_to(points, (x + r * 0.95, y + r * aside, r * 0.2), (x + r * 1.45, y + r * aside, r * 0.75))
                out = np.maximum(out, np.clip(1.6 - d / (r * 0.1), 0, 1))
    return out


def depth(kind, flat):
    """How far each point is from the skin, negative inside the body."""
    j = kind['joints']
    b = kind['body']
    thin = (1, b['narrow'], 1)
    at = lambda xz, y=0.0: (xz[0], y, xz[1])
    # The waist sits above the straight line from hip to chest.
    middle = ((j['hip'][0] * 0.6 + j['chest'][0] * 0.4), (j['hip'][1] + j['chest'][1]) / 2 + b['belly'])
    d = limb(flat, at(j['chest']), at(middle), b['chest'], b['waist'], thin)
    d = melt(d, limb(flat, at(middle), at(j['hip']), b['waist'], b['hip'], thin), 0.08)
    d = melt(d, limb(flat, at(j['chest']), at(j['neck']), b['chest'] * 0.8, b['neck'], thin), 0.10)
    d = melt(d, limb(flat, at(j['neck']), at(j['head']), b['neck'], b['neck'] * 0.82), 0.07)
    for name, r in kind['legs'].items():
        for y in (j['apart'], -j['apart']):
            joints = j[name]
            for i in range(3):
                d = melt(d, limb(flat, at(joints[i], y), at(joints[i + 1], y), r[i], r[i + 1]), 0.03 if i else 0.06)
            # The paw, longer than it is high, with four toes.
            x, _ = joints[3]
            d = melt(d, ball(flat, (x + 0.01, y, r[3] * 0.80), (r[3] * 1.25, r[3] * 1.05, r[3] * 0.80)), 0.03)
            for toe in toes_of(joints[3], y, r[3]):
                d = melt(d, ball(flat, *toe), 0.012)
    tail = [j['hip'], *j['tail']]
    radii = [kind['tail'][0], *kind['tail']]
    for i in range(len(tail) - 1):
        d = melt(d, limb(flat, at(tail[i]), at(tail[i + 1]), radii[i], radii[i + 1]), 0.04)
    skull = None
    for part in kind['head'](flat):
        skull = part if skull is None else melt(skull, part, 0.035)
    if 'jaw' in kind:
        # It hangs a little open, so it only grows together with the head at the back.
        skull = melt(skull, kind['jaw'](flat), 0.008)
    d = melt(d, skull, 0.05)
    ears = np.minimum(*kind['ears'](flat))
    d = melt(d, ears, 0.02)
    return d


def skin_of(kind):
    step = 0.015
    axes = [np.arange(-1.62, 1.36, step), np.arange(-0.36, 0.37, step), np.arange(-0.06, 1.68, step)]
    p = np.stack(np.meshgrid(*axes, indexing='ij'), -1).astype(np.float32)
    d = depth(kind, p.reshape(-1, 3))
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
        elif n[:3] == 'ear':
            d = d + np.clip(-points[:, 1] * (1 if n[3] == 'L' else -1), 0, 1) * 3
        pull.append(1 / np.maximum(d, 0.012) ** 5)
    w = np.stack(pull, 1)
    # Ears and everything else above the neck belongs to the head alone.
    hx, hz = kind['joints']['head']
    nx, nz = kind['joints']['neck']
    up = ((points[:, 0] - nx) * (hx - nx) + (points[:, 2] - nz) * (hz - nz)) / ((hx - nx) ** 2 + (hz - nz) ** 2)
    is_head = np.clip((up - 0.45) * 3, 0, 1) * (points[:, 0] > nx - 0.20)
    # An ear bends at its root and follows its own bone from there.
    only = np.zeros_like(w)
    for side, shape in zip('LR', kind['ears'](points)):
        _, t = distance_to(points, *bones[f'ear{side}'])
        only[:, names.index(f'ear{side}')] = np.clip(t * 2.6, 0, 1) * (shape < 0.012)
    only[:, names.index('head')] = 1 - only.sum(1)
    w /= w.sum(1, keepdims=True)
    w = w * (1 - is_head[:, None]) + only * is_head[:, None]
    return names, w, is_head


# --- the coat -------------------------------------------------------------------------------------------------------------------


def nearness(kind, points, bones, is_head, normals):
    """What each point belongs to, from 0 to 1. The coats are painted with it."""
    j = kind['joints']
    tail = [j['hip'], *j['tail']]
    d = [distance_to(points, (a[0], 0, a[1]), (b[0], 0, b[1])) for a, b in zip(tail[1:], tail[2:])]
    nearest = np.argmin([x[0] for x in d], 0)
    along = (nearest + np.array([x[1] for x in d])[nearest, np.arange(len(points))]) / len(d)
    on_tail = (np.min([x[0] for x in d], 0) < max(kind['tail']) * 1.6) * (points[:, 0] < tail[1][0] + 0.02)
    on_leg = np.min([distance_to(points, *b)[0] for n, b in bones.items() if n[:4] in ('fore', 'hind') and n[5] != '0'], 0) < 0.095
    ears = np.minimum(*kind['ears'](points)) < 0.015
    # The hollow of an ear looks ahead.
    in_ear = ears * (normals[:, 0] > 0.45) * (kind['droops'] is False)
    return dict(tail=on_tail * 1.0, tail_at=along, leg=on_leg * 1.0, ear=ears * 1.0, in_ear=in_ear * 1.0, head=is_head, toes=between_toes(kind, points))


def length_of(kind, points, bones, near):
    """How long the fur is: short on the face, the legs and the ears, longest on the chest and the tail."""
    j, fluffy = kind['joints'], kind['fluffy']
    x, _, z = points.T
    is_head = near['head']
    length = np.full(len(points), 0.75)
    belly = np.clip((j['chest'][1] - kind['body']['chest'] * 0.55 - z) * 9, 0, 1) * (near['leg'] < 0.5) * fluffy
    length = np.maximum(length, 0.75 + belly * 0.45)
    length = np.where(near['leg'] > 0.5, 0.34, length)
    if kind['feathers']:
        # Longer hair behind the front legs and under the thighs.
        for name in ('foreL1', 'foreR1', 'hindL1', 'hindR1'):
            a, b = bones[name]
            d, t = distance_to(points, a, b)
            behind = (x < a[0] + (b[0] - a[0]) * t - 0.02) * (d < 0.12)
            length = np.where(behind, 0.95, length)
    length = np.where((near['tail'] < 0.5) & (z < 0.19 * j['hip'][1]), 0.16, length) * (1 - 0.7 * near['toes'])
    length = np.where(is_head > 0.6, 0.34, length)
    length = np.where(near['ear'] > 0.5, 0.42 if kind['droops'] else 0.16, length)
    ruff = np.clip((x - j['chest'][0]) * 6, 0, 1) * (is_head < 0.5) * (near['leg'] < 0.5) * (z < j['neck'][1]) * (z > 0.4 * j['chest'][1])
    length = np.maximum(length, ruff * (1.35 if fluffy else 0.95))
    length = np.where(near['tail'] > 0.5, 1.5 if fluffy else kind['tail_fur'], length)
    muzzle = np.clip((x - (j['head'][0] + j['snout'][0]) / 2) * 12, 0, 1) * (is_head > 0.6)
    length = length * (1 - 0.62 * muzzle)
    nose = np.linalg.norm(points - np.array(kind['nose'][0]), axis=1)
    eyes = np.min([np.linalg.norm(points - np.array(kind['eye'][0]) * (1, s, 1), axis=1) for s in (1, -1)], 0)
    length = np.where((nose < 0.04) | (eyes < kind['eye'][1] * 1.3), 0.05, length)
    return length * kind['fur']


def flow_of(kind, points, bones, normals):
    """Which way the fur lies: from the nose back over the body, and down the legs."""
    near = np.stack([distance_to(points, *b)[0] for b in bones.values()], 1)
    ways = []
    for name, (a, b) in bones.items():
        way = np.subtract(b, a, dtype=np.float32)
        ways.append((way if name[:4] in ('fore', 'hind', 'tail') else -way) / np.linalg.norm(way))
    w = 1 / near**4
    w /= w.sum(1, keepdims=True)
    from_nose = points - np.array(kind['nose'][0], dtype=np.float32)
    from_nose /= np.linalg.norm(from_nose, axis=1, keepdims=True)
    head = w[:, list(bones).index('head')][:, None]
    flow = (w @ np.array(ways, dtype=np.float32)) * (1 - head) + from_nose * head
    flow -= normals * (flow * normals).sum(1, keepdims=True)
    return flow / np.maximum(np.linalg.norm(flow, axis=1, keepdims=True), 1e-6)


def shade_of(kind, points, normals):
    """How much light the body itself keeps away: between the legs, under the belly, behind the ears."""
    much = np.zeros(len(points), dtype=np.float32)
    for far in (0.05, 0.12, 0.24):
        much += np.clip(1 - depth(kind, points + normals * far) / far, 0, 1) / 3
    return 1 - 0.75 * np.clip(much, 0, 1)


# --- the file -------------------------------------------------------------------------------------------------------------------

FUR, EYE, NOSE, WHISKER, TONGUE = range(5)


def thinned(points, faces, is_head):
    """Fewer triangles, but most of them where you look: on the head."""
    mesh = bpy.data.meshes.new('skin')
    mesh.from_pydata(points.tolist(), [], faces.tolist())
    thing = bpy.data.objects.new('skin', mesh)
    bpy.context.collection.objects.link(thing)
    group = thing.vertex_groups.new(name='body')
    for v in range(len(points)):
        group.add([v], float(1 - 0.72 * is_head[v]), 'REPLACE')
    soft = thing.modifiers.new('soft', 'SMOOTH')
    soft.factor, soft.iterations = 0.5, 2
    fewer = thing.modifiers.new('fewer', 'DECIMATE')
    fewer.ratio, fewer.vertex_group = TRIANGLES / len(faces), 'body'
    seen = thing.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    seen.calc_loop_triangles()
    p, n = np.empty(len(seen.vertices) * 3, np.float32), np.empty(len(seen.vertices) * 3, np.float32)
    seen.vertices.foreach_get('co', p)
    seen.vertices.foreach_get('normal', n)
    t = np.empty(len(seen.loop_triangles) * 3, np.int32)
    seen.loop_triangles.foreach_get('vertices', t)
    return p.reshape(-1, 3), n.reshape(-1, 3), t.reshape(-1, 3)


def sphere(at, size, rows=14, round_=20):
    """Points, normals and triangles of an egg."""
    a, b = np.meshgrid(np.linspace(0, np.pi, rows), np.linspace(0, 2 * np.pi, round_), indexing='ij')
    n = np.stack([np.sin(a) * np.cos(b), np.sin(a) * np.sin(b), np.cos(a)], -1).reshape(-1, 3)
    i = np.arange(rows * round_).reshape(rows, round_)
    q = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 3)
    return np.array(at) + n * np.array(size), n, q


class Parts:
    """Everything that makes up the animal, joined into one list of points."""

    def __init__(self):
        self.columns, self.triangles, self.count = [], [], 0

    def add(self, points, normals, lies, length, colour, shade, bones, weights, faces, what):
        n = len(points)
        def full(v, w):
            v = np.asarray(v, np.float32)
            return np.broadcast_to(v[:, None] if v.shape == (n,) else v, (n, w))

        self.columns.append(
            np.concatenate(
                [points, full(what, 1), normals, lies, full(length, 1), full(colour, 3), full(shade, 1), full(bones, 4), full(weights, 4)], 1
            )
        )
        self.triangles.append(np.asarray(faces) + self.count)
        self.count += n

    def packed(self):
        c = np.concatenate(self.columns)
        small = lambda v, s: np.clip(np.round(v * s), -127, 127).astype(np.int8)
        byte = lambda v, s: np.clip(np.round(v * s), 0, 255).astype(np.uint8)
        layout = np.dtype([
            ('at', '<i2', 3), ('what', '<i2'), ('normal', 'i1', 3), ('pad', 'i1'), ('lies', 'i1', 3), ('length', 'u1'),
            ('colour', 'u1', 3), ('shade', 'u1'), ('bones', 'u1', 4), ('weights', 'u1', 4),
        ])  # fmt: skip
        out = np.zeros(len(c), layout)
        out['at'], out['what'] = np.round(c[:, 0:3] * 8192).astype(np.int16), c[:, 3]
        out['normal'], out['lies'], out['length'] = small(c[:, 4:7], 127), small(c[:, 7:10], 127), byte(c[:, 10], 1000)
        # The square root keeps the steps between dark colours small.
        out['colour'], out['shade'] = byte(np.sqrt(np.clip(c[:, 11:14], 0, 1)), 255), byte(c[:, 14], 255)
        out['bones'], out['weights'] = c[:, 15:19].astype(np.uint8), byte(c[:, 19:23], 255)
        return out.tobytes(), np.concatenate(self.triangles).astype('<u2').tobytes()


LONG, ROUND = 14, 16
TONGUE_FACES = [
    q
    for i in range(LONG - 1)
    for k in range(ROUND)
    for a, b in ((i * ROUND + k, i * ROUND + (k + 1) % ROUND),)
    for q in ((a, a + ROUND, b), (b, a + ROUND, b + ROUND))
]


def tongue_of(path):
    """A soft flat shape along three points, with a hollow down its middle. In the order that `Parts.add` wants it."""
    a, b, c = (np.array(v) for v in path)
    points, normals, colour = [], [], []
    for i in range(LONG):
        f = i / (LONG - 1)
        at = (1 - f) ** 2 * a + 2 * f * (1 - f) * b + f * f * c
        along = 2 * (1 - f) * (b - a) + 2 * f * (c - b)
        along /= np.linalg.norm(along)
        up = np.array([-along[2], 0, along[0]])
        wide = 0.044 * (1 - max(0, (f - 0.62) / 0.38) ** 2.4) ** 0.5 + 1e-4
        for k in range(ROUND):
            t = 2 * np.pi * k / ROUND
            groove = 0.006 * np.exp(-((np.cos(t) / 0.22) ** 2)) * (np.sin(t) > 0)
            points.append(at + np.array([0, 1, 0]) * wide * np.cos(t) + up * (0.012 * np.sin(t) * min(1, wide / 0.02) - groove))
            n = np.array([0, 1, 0]) * np.cos(t) * 0.5 + up * np.sin(t)
            normals.append(n / np.linalg.norm(n))
            colour.append(np.array([0.86, 0.30, 0.32]) * (0.72 if groove > 0.003 else 1))
    points = np.array(points)
    # It keeps the way back into the mouth in the place of the fur, so the page can pull it in.
    back = a - points
    far = np.linalg.norm(back, axis=1)
    return points, np.array(normals), back / np.maximum(far, 1e-6)[:, None], np.minimum(far, 0.25), np.array(colour), 1


def add_face(parts, kind, head):
    """Eyes, a nose and whiskers. They move with the head alone."""
    ride = ([head, 0, 0, 0], [1, 0, 0, 0])
    (ex, ey, ez), r, iris, looks = kind['eye']
    for side in (1, -1):
        out = np.array([looks[0], looks[1] * side, 0.06])
        out /= np.linalg.norm(out)
        across = np.cross([0, 0, 1], out)
        across /= np.linalg.norm(across)
        up = np.cross(out, across)
        p, n, f = sphere(np.array([ex, ey * side, ez]) - out * r * 0.55, (r * 1.08,) * 3, 24, 32)
        # An eye has no fur, so it keeps the way it looks in the place of the fur's direction.
        parts.add(p, n, np.stack([n @ out, n @ across, n @ up], 1), 0, iris, 1, *ride, f, EYE)
    at, size, colour = kind['nose']
    p, n, f = sphere(at, size)
    parts.add(p, n, np.zeros_like(p), 0, colour, 1, *ride, f, NOSE)
    if 'tongue' in kind:
        parts.add(*tongue_of(kind['tongue']), *ride, TONGUE_FACES, TONGUE)
    x, _, z = at
    for side in (1, -1) if kind['whiskers'] else ():
        for k, lift in enumerate((-0.07, 0.0, 0.05)):
            a, b = np.array([x - 0.04, 0.045 * side, z - 0.03]), np.array([x - 0.07 - 0.03 * k, 0.27 * side, z - 0.045 + lift])
            p = np.array([a - (0, 0, 0.0016), a + (0, 0, 0.0016), b])
            parts.add(p, np.tile([0, side, 0.0], (3, 1)), np.zeros((3, 3)), 0, (0.8, 0.8, 0.8), 1, *ride, [[0, 1, 2]], WHISKER)


def export(name):
    kind = made_young(KINDS[name]())
    bones = bones_of(kind)
    points, faces = skin_of(kind)
    _, _, is_head = weights_of(points, bones, kind)
    points, normals, faces = thinned(points, faces, is_head)
    names, w, is_head = weights_of(points, bones, kind)
    near = nearness(kind, points, bones, is_head, normals)
    colour = np.clip(kind['coat'](kind['drawn'](points, is_head), near), 0, 1)
    top = np.argsort(-w, 1)[:, :4]
    most = np.take_along_axis(w, top, 1)
    parts = Parts()
    parts.add(
        points, normals, flow_of(kind, points, bones, normals), length_of(kind, points, bones, near), colour,
        shade_of(kind, points, normals), top, most / most.sum(1, keepdims=True), faces, FUR,
    )  # fmt: skip
    fur = len(faces) * 3
    add_face(parts, kind, names.index('head'))
    vertices, triangles = parts.packed()
    head = dict(
        vertices=parts.count, fur=fur, triangles=len(triangles) // 2, joints=kind['joints'], pupil=kind['pupil'], lid=kind['lid'],
        body=dict(chest=kind['body']['chest'], hip=kind['body']['hip']), droops=kind['droops'],
        bones={n: [[round(float(v), 4) for v in end] for end in b] for n, b in bones.items()},
    )  # fmt: skip
    OUT.mkdir(parents=True, exist_ok=True)
    head['points'], head['corners'] = (base64.b64encode(v).decode() for v in (vertices, triangles))
    file = OUT / f'{name}.json'
    file.write_text(json.dumps(head, separators=(',', ':')))
    print(name, parts.count, 'points', len(triangles) // 6, 'triangles', file.stat().st_size // 1024, 'kB')


if __name__ == '__main__':
    for name in sys.argv[1:] or KINDS:
        export(name)
