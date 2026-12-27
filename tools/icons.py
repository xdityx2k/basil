"""Draws Basil's app icons in Blender: real glass, paper and metal on a coloured tile.

pip install bpy pillow numpy, then: python tools/icons.py client/public/icons [name ...]
"""
import math
import sys

import bpy
import numpy as np
from PIL import Image, ImageFilter

from studio import SIZE, add, ball, circle, glass, glow, linear, material, metal, paper, plastic, rounded, slab, smooth, soft, stage, tube

OUT = 256


def hill(points):
    return smooth([(-1.1, -1.2), *points, (1.1, -1.2)], 4)


def home():
    stage('#4a63ff', '#ff9d6e')
    slab(circle(0.46, 0.14, 0.2), glass('#ffb400', 0.05, 0.42, lit=0.42), 0.05, 0.2, 0.08)
    slab(hill([(-1.1, -0.12), (-0.55, 0.02), (-0.1, -0.02), (0.45, -0.34), (1.1, -0.42)]), glass('#ff5a9e', 0.16, 0.5, lit=0.16), 0.3, 0.16, 0.06)
    slab(hill([(-1.1, -0.72), (-0.5, -0.62), (0.1, -0.3), (0.62, -0.2), (1.1, -0.3)]), glass('#6a3dff', 0.08, 0.75, lit=0.14), 0.52, 0.18, 0.07)


def inbox():
    stage('#6ad6ff', '#0a62ff')
    tint = glass('#0f3fe0', 0.03, 1.3, lit=0.05)
    slab(soft([(-0.74, 0.12), (0.74, 0.12), (0.8, -0.66), (-0.8, -0.66)], 0.1), tint, 0.04, 0.1, 0.04)
    slab(rounded(0.98, 0.8, 0.05), paper('#ffd23f'), 0.2, 0.03, 0.01, (0, 0, 8), (0.05, 0.24))
    slab(rounded(1.02, 0.86, 0.05), paper('#ffffff'), 0.28, 0.03, 0.01, (0, 0, -3), (-0.03, 0.12))
    front = [(-0.8, 0.02), (-0.4, 0.02), (-0.27, -0.18), (0.27, -0.18), (0.4, 0.02), (0.8, 0.02), (0.8, -0.72), (-0.8, -0.72)]
    slab(soft(front, 0.12), glass('#1f62ff', 0.05, 0.85, lit=0.06), 0.42, 0.2, 0.05)


def ticket(w, h, holes=False):
    """A ticket on its side: round bites half way up, and a line of holes."""
    r, bite = 0.09, 0.1
    out = []
    for sx, sy, a in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        for i in range(13):
            t = math.radians(a + 90 * i / 12)
            out.append((sx * (w / 2 - r) + r * math.cos(t), sy * (h / 2 - r) + r * math.sin(t)))
        if a in (90, 270):
            s = -1 if a == 90 else 1
            y0 = 0.1
            for i in range(17):
                t = math.radians(90 - 180 * i / 16) if s < 0 else math.radians(270 - 180 * i / 16)
                out.append((s * w / 2 + bite * math.cos(t), y0 + bite * math.sin(t)))
    if not holes:
        return out
    return [out, *[circle(0.045, 0, y, 32)[::-1] for y in (-0.2, -0.36, -0.52)]]


def tickets():
    stage('#b14dff', '#4a10e0')
    slab(ticket(0.72, 1.36), glass('#ff3f9a', 0.05, 0.5, lit=0.2), 0.08, 0.14, 0.045, (0, 0, 13), (-0.27, 0.0))
    slab(ticket(0.72, 1.36, True), plastic('#ffffff'), 0.34, 0.13, 0.035, (0, 0, -12), (0.2, -0.02))


def projects():
    stage('#4dffd0', '#00a59a')
    back = [(-0.76, 0.5), (-0.24, 0.5), (-0.1, 0.36), (0.76, 0.36), (0.76, -0.6), (-0.76, -0.6)]
    slab(soft(back, 0.1), glass('#009a78', 0.05, 0.9, lit=0.06), 0.05, 0.12, 0.04)
    slab(rounded(1.16, 0.9, 0.05), paper('#ff5c7a'), 0.24, 0.03, 0.01, (0, 0, 5), (0.05, 0.12))
    slab(rounded(1.2, 0.86, 0.05), paper('#ffffff'), 0.31, 0.03, 0.01, (0, 0, -2), (-0.01, 0.03))
    slab(rounded(1.6, 0.9, 0.12, 0, -0.24), glass('#3df0c0', 0.12, 0.32, lit=0.1), 0.46, 0.18, 0.06)


def notes():
    stage('#ffe02e', '#ff9d0a')
    slab(rounded(0.9, 0.9, 0.05), plastic('#ff4f9e', 0.6, 0), 0.05, 0.05, 0.02, (0, 0, 14), (0.27, -0.2))
    for i in range(3):
        slab(rounded(1.04, 1.16, 0.05), paper('#fffdf6'), 0.14 + i * 0.05, 0.045, 0.014, (0, 0, -4), (-0.1 - 0.006 * i, -0.08 + 0.012 * i))
    ink = paper('#d3cdbf')
    for y, w in ((0.12, 0.72), (-0.1, 0.72), (-0.32, 0.44)):
        slab(rounded(w, 0.035, 0.017), ink, 0.29, 0.012, 0.004, (0, 0, -4), (-0.1 - (0.72 - w) / 2, y))
    slab(rounded(1.18, 0.32, 0.08), glass('#ff8a10', 0.04, 0.55, lit=0.14), 0.27, 0.2, 0.06, (0, 0, -4), (-0.06, 0.5))


def settings():
    stage('#93b4e8', '#33457a')
    slab([circle(0.78), circle(0.6)[::-1]], glass('#9fd0ff', 0.08, 0.1, lit=0.12), 0.04, 0.12, 0.05)
    for i in range(11):
        a = math.radians(225 - 27 * i)
        on = i < 7
        ball(0.036, glow('#35f07a', 2.4) if on else plastic('#5b6b8c'), (0.69 * math.cos(a), 0.69 * math.sin(a), 0.19))
    teeth = [((0.56 + (0.016 if i % 2 else 0)) * math.cos(i * math.pi / 90), (0.56 + (0.016 if i % 2 else 0)) * math.sin(i * math.pi / 90)) for i in range(180)]
    slab(teeth, metal('#c3c9d4', 0.3), 0.05, 0.34, 0.012)
    slab(circle(0.52), metal('#f1f3f7', 0.22, True), 0.3, 0.14, 0.03)
    a = math.radians(225 - 27 * 6)
    ball(0.05, glow('#35f07a', 3), (0.38 * math.cos(a), 0.38 * math.sin(a), 0.44), (1, 1, 0.5))


def leaf(length, width):
    t = np.linspace(0, math.pi, 41)
    side = [(width * math.sin(a) ** 1.15 * (1 + 0.3 * math.cos(a)), length * (1 - math.cos(a)) / 2) for a in t]
    return side + [(-x, y) for x, y in side[::-1][1:-1]]


def basil():
    stage('#f4ffe6', '#8df06a')
    tint = glass('#0fa02c', 0.03, 0.9, lit=0.035)
    vein = glass('#d8ffc2', 0.1, 0.1, lit=0.5)
    for turn, at, z, length in ((54, (-0.06, -0.42), 0.06, 0.92), (-54, (0.06, -0.42), 0.06, 0.92), (0, (0, -0.46), 0.28, 1.14)):
        slab(leaf(length, 0.33), tint, z, 0.2, 0.08, (0, 0, turn), at)
        a = math.radians(turn)
        tube([(at[0] - math.sin(a) * length * k, at[1] + math.cos(a) * length * k, z + 0.2) for k in (0.02, 0.45, 0.82)], 0.012, vein)
    tube([(0, -0.38, 0.2), (0.01, -0.56, 0.18), (0.05, -0.74, 0.14)], 0.045, tint)


def agents():
    stage('#6f7bff', '#2411a8')
    white = plastic('#ffffff', 0.22, 0.8)
    ball(0.62, white, (0, -0.08, 0.35), (1.06, 0.9, 0.55))
    ball(0.5, material('visor', Base_Color=linear('#0b0d1e'), Roughness=0.08, Coat_Weight=1.0), (0, -0.04, 0.5), (1.02, 0.58, 0.5))
    for x in (-0.22, 0.22):
        slab(rounded(0.13, 0.22, 0.064), glow('#4dffd2', 3.2), 0.74, 0.05, 0.02, (0, 0, 0), (x, -0.04))
    tube([(0, 0.4, 0.35), (0, 0.66, 0.35)], 0.025, metal())
    ball(0.085, glow('#ff5fb0', 1.6), (0, 0.7, 0.35))


def figma():
    stage('#3a3d4d', '#0c0d14')
    line = glow('#4aa8ff', 1.5)
    box = [(-0.62, -0.62), (0.62, -0.62), (0.62, 0.62), (-0.62, 0.62)]
    tube([(x, y, 0.1) for x, y in box], 0.012, line, True)
    slab(circle(0.33, -0.16, 0.16), glass('#ff4a2c', 0.06, 0.4, lit=0.3), 0.1, 0.16, 0.06)
    slab(rounded(0.62, 0.62, 0.14, 0.14, -0.16), glass('#8a55ff', 0.12, 0.35, lit=0.16), 0.34, 0.16, 0.06)
    for x, y in box:
        slab(rounded(0.17, 0.17, 0.03, x, y), plastic('#ffffff'), 0.08, 0.1, 0.02)


def tomato():
    stage('#ffe1d6', '#ff8a70')
    m = material('skin', Base_Color=linear('#f01808'), Roughness=0.1, Coat_Weight=1.0, Subsurface_Weight=0.35, Subsurface_Scale=0.2)
    for i in range(5):
        a = math.radians(90 + 72 * i)
        ball(0.47, m, (0.17 * math.cos(a), -0.1 + 0.12 * math.sin(a), 0.4), (1, 0.98, 0.8))
    green = plastic('#1f9e2c', 0.4)
    for i in range(6):
        slab(leaf(0.42, 0.085), green, 0.74 - 0.03 * (i % 2), 0.05, 0.02, (-18, 0, 60 * i + 14), (0, 0.32))
    tube([(0, 0.34, 0.8), (0.02, 0.5, 0.86), (0.08, 0.62, 0.9)], 0.04, green)


def bubble(w, h, tail):
    pts = [(w / 2 * math.cos(t), h / 2 * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 73)[:-1]]
    tip = (tail * w * 0.46, -h * 0.56)
    i = min(range(len(pts)), key=lambda k: math.dist(pts[k], tip))
    return pts[: i - 4] + smooth([pts[i - 4], tip, pts[i + 4]], 2, False) + pts[i + 5 :]


def whatsapp():
    stage('#5dff8f', '#00b050')
    slab(bubble(0.92, 0.78, 1), glass('#0a9a48', 0.05, 0.6, lit=0.06), 0.06, 0.2, 0.08, (0, 0, 0), (0.24, 0.26))
    slab(bubble(1.16, 0.98, -1), plastic('#ffffff'), 0.32, 0.16, 0.07, (0, 0, 0), (-0.14, -0.1))
    for x in (-0.28, 0, 0.28):
        ball(0.075, plastic('#10c060'), (-0.14 + x, -0.08, 0.48), (1, 1, 0.5))


def cloud():
    """Three round tops on a flat base with round ends."""
    pts = []
    for x in np.linspace(-0.74, 0.8, 121):
        tops = [y + math.sqrt(r * r - (x - cx) ** 2) for cx, y, r in ((-0.44, -0.1, 0.3), (0.02, 0.1, 0.42), (0.48, -0.08, 0.32)) if abs(x - cx) <= r]
        if tops:
            pts.append((x, max(tops)))
    left = [(-0.44 + 0.3 * math.cos(a), -0.1 + 0.3 * math.sin(a)) for a in np.linspace(1.5 * math.pi, math.pi, 16)]
    right = [(0.48 + 0.32 * math.cos(a), -0.08 + 0.32 * math.sin(a)) for a in np.linspace(0, -math.pi / 2, 16)]
    return left + pts[1:-1] + right


def weather():
    stage('#4fb4ff', '#1259ff')
    slab(circle(0.4, 0.3, 0.3), glass('#ffb400', 0.04, 0.42, lit=0.4), 0.06, 0.24, 0.1)
    slab(cloud(), glass('#dcecff', 0.16, 0.12, lit=0.2), 0.4, 0.26, 0.11, (0, 0, 0), (-0.06, -0.18))


def music():
    stage('#ff6a88', '#e0113f')
    slab(circle(0.7), material('vinyl', Base_Color=linear('#14101a'), Roughness=0.3, Coat_Weight=0.8), 0.06, 0.07, 0.02)
    for r in np.linspace(0.36, 0.64, 9):
        tube([(x, y, 0.13) for x, y in circle(r)], 0.005, material('groove', Base_Color=linear('#4a4456'), Roughness=0.2), True)
    slab(circle(0.27), plastic('#ffb400'), 0.13, 0.08, 0.03)
    ball(0.045, metal(), (0, 0, 0.22))
    tube([(0.74, 0.7, 0.3), (0.72, 0.1, 0.3), (0.42, -0.34, 0.26)], 0.03, metal())
    slab(rounded(0.14, 0.24, 0.04), metal(), 0.2, 0.1, 0.03, (0, 0, -34), (0.4, -0.36))


def toss():
    stage('#4fe8ff', '#0077c8')
    slab(soft([(-0.5, 0.12), (0.5, 0.12), (0.38, -0.74), (-0.38, -0.74)], 0.12), glass('#28a8ff', 0.05, 0.55, lit=0.06), 0.1, 0.24, 0.08)
    slab(rounded(1.18, 0.17, 0.08, 0, 0.14), plastic('#ffffff'), 0.3, 0.16, 0.05)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=0.27)
    ob = bpy.context.object
    rng = np.random.default_rng(4)
    for v in ob.data.vertices:
        v.co *= 1 + rng.uniform(-0.14, 0.1)
    add(ob, paper('#ffffff'), (0.16, 0.54, 0.36))


ICONS = dict(home=home, inbox=inbox, tickets=tickets, projects=projects, notes=notes, settings=settings, basil=basil, agents=agents,
             figma=figma, tomato=tomato, whatsapp=whatsapp, weather=weather, music=music, toss=toss)


# ---- the tile's shape, and the light that catches its edge ----
def finish(picture):
    n = SIZE * 2
    y, x = np.mgrid[0:n, 0:n]
    u, v = np.abs((x + 0.5) / n * 2 - 1) / 0.965, np.abs((y + 0.5) / n * 2 - 1) / 0.965
    tile = Image.fromarray(((u**5 + v**5) < 1).astype(np.uint8) * 255).resize((SIZE, SIZE), Image.LANCZOS)
    im = picture.convert('RGB')
    inner = np.asarray(tile.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(1.6)), np.float32) / 255
    rim = np.clip(np.asarray(tile, np.float32) / 255 - inner, 0, 1)
    row = np.linspace(1, 0, SIZE)[:, None]
    light = rim * (0.2 + 0.45 * np.abs(row * 2 - 1))
    # A soft sheen over the top half, like light on glass.
    sheen = np.clip(row - 0.45, 0, 1) * 0.16
    a = np.asarray(im, np.float32) / 255
    a = a + (1 - a) * np.clip(light + sheen, 0, 1)[..., None]
    out = Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).convert('RGBA')
    out.putalpha(tile)
    return out.resize((OUT, OUT), Image.LANCZOS)


def main():
    folder, *names = [a for a in sys.argv[1:] if not a.startswith('-')]
    for name in names or ICONS:
        ICONS[name]()
        raw = f'/tmp/icon-{name}.png'
        bpy.context.scene.render.filepath = raw
        bpy.ops.render.render(write_still=True)
        finish(Image.open(raw)).save(f'{folder}/{name}.webp', quality=90, method=6)


if __name__ == '__main__':
    main()
