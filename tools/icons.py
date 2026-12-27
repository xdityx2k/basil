# Draws every app icon from flat layers of glass, the way Apple's own icons are built: a coloured plate, and a few clear shapes on it.
# Nothing is painted by hand. A layer is only an outline; its light, its shadow and the blur behind it come from that outline.
# Run it with: npm run draw:icons
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates

SIZE, SAVED = 1024, 256
Y, X = np.mgrid[0:SIZE, 0:SIZE].astype(np.float32) + 0.5
LIGHT = np.array([-0.42, -0.91])  # From the top, a little to the left.


def rgb(code):
    return np.array([int(code[i : i + 2], 16) / 255 for i in (1, 3, 5)], dtype=np.float32)


# --- outlines: how far every pixel is from an edge, negative inside -------------------------------------------------------------------


def box(x, y, w, h, r, turn=0.0):
    """A rounded box around its own middle."""
    c, s = np.cos(np.radians(turn)), np.sin(np.radians(turn))
    dx, dy = (X - x) * c + (Y - y) * s, (Y - y) * c - (X - x) * s
    qx, qy = np.abs(dx) - w / 2 + r, np.abs(dy) - h / 2 + r
    return np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r


def disc(x, y, r):
    return np.hypot(X - x, Y - y) - r


def polygon(points, r=0.0):
    """Any closed outline, with its corners rounded by r."""
    p = np.array(points, dtype=np.float32)
    if r:
        p = inset(p, r)
    d, inside = np.full(X.shape, 1e9, np.float32), np.zeros(X.shape, bool)
    for a, b in zip(p, np.roll(p, -1, 0)):
        e = b - a
        t = np.clip(((X - a[0]) * e[0] + (Y - a[1]) * e[1]) / (e @ e), 0, 1)
        d = np.minimum(d, np.hypot(X - a[0] - t * e[0], Y - a[1] - t * e[1]))
        if a[1] != b[1]:
            inside ^= ((a[1] > Y) != (b[1] > Y)) & (X < (b[0] - a[0]) * (Y - a[1]) / (b[1] - a[1]) + a[0])
    return np.where(inside, -d, d) - r


def inset(p, r):
    """The same outline, with every side moved in by r."""
    turn = np.sign(np.sum(p[:, 0] * np.roll(p[:, 1], -1) - np.roll(p[:, 0], -1) * p[:, 1]))
    out = []
    for before, at, after in zip(np.roll(p, 1, 0), p, np.roll(p, -1, 0)):
        u, v = (at - before) / np.linalg.norm(at - before), (after - at) / np.linalg.norm(after - at)
        n, m = turn * np.array([-u[1], u[0]]), turn * np.array([-v[1], v[0]])
        out.append(at + r * (n + m) / max(1 + n @ m, 0.15))
    return np.array(out, dtype=np.float32)


def stroke(points, w):
    """A line through the points, with round ends."""
    p = np.array(points, dtype=np.float32)
    d = np.full(X.shape, 1e9, np.float32)
    for a, b in zip(p, p[1:]):
        e = b - a
        t = np.clip(((X - a[0]) * e[0] + (Y - a[1]) * e[1]) / (e @ e), 0, 1)
        d = np.minimum(d, np.hypot(X - a[0] - t * e[0], Y - a[1] - t * e[1]))
    return d - w / 2


def curve(points, n=28):
    """A smooth line through a few points."""
    p = np.array([points[0], *points, points[-1]], dtype=np.float32)
    out = []
    for a, b, c, d in zip(p, p[1:], p[2:], p[3:]):
        for t in np.linspace(0, 1, n, endpoint=False):
            out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t**2 + (3 * b - a - 3 * c + d) * t**3))
    return [*out, p[-1]]


def join(*d):
    return np.minimum.reduce(d)


def cut(d, *holes):
    return np.maximum.reduce([d, *(-h for h in holes)])


def melt(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


# The plate has Apple's corners: the curve starts early and never has an edge.
def squircle(half, n=5.0):
    u, v = np.abs(X - SIZE / 2) / half, np.abs(Y - SIZE / 2) / half
    f = (u**n + v**n) ** (1 / n)
    slope = np.hypot((u / np.maximum(f, 1e-6)) ** (n - 1), (v / np.maximum(f, 1e-6)) ** (n - 1))
    return (f - 1) * half / np.maximum(slope, 0.5)


PLATE = squircle(458)

# --- light -----------------------------------------------------------------------------------------------------------------------


def cover(d, soft=1.2):
    return np.clip(0.5 - d / soft, 0, 1)


def ramp(top, bottom, d=None):
    """One colour above and another below, between the ends of an outline."""
    lo, hi = (0, SIZE) if d is None else (lambda rows: (rows[0], rows[-1] + 1))(np.nonzero((d < 0).any(1))[0])
    t = np.clip((Y - lo) / (hi - lo), 0, 1)[..., None]
    return rgb(top) * (1 - t) + rgb(bottom) * t


def edge(d):
    """Which way the edge faces the light: 1 towards it, -1 away."""
    gy, gx = np.gradient(gaussian_filter(d, 1.5))
    return (gx * LIGHT[0] + gy * LIGHT[1]) / np.maximum(np.hypot(gx, gy), 1e-6)


class Icon:
    def __init__(self, top, bottom, glow=0.22):
        self.rgb = ramp(top, bottom, PLATE)
        # Light falls on the upper half of the plate.
        shine = np.clip(1 - np.hypot((X - 400) / 640, (Y - 90) / 560), 0, 1)[..., None] ** 1.6
        self.rgb += (1 - self.rgb) * shine * glow

    def glass(self, d, top='#ffffff', bottom=None, solid=0.9, frost=16, shadow=0.26, lift=16, rim=0.85, deep=None):
        """A pane of coloured glass. `solid` is how much of its own colour it has; the rest is what lies behind it, blurred."""
        colour = ramp(top, bottom or top, d)
        under = rgb(deep) if deep else self.rgb[(np.abs(d) < 30) & (PLATE < 0)].mean(0) * 0.32
        for blur, down, much in ((lift * 1.5, lift, shadow), (lift * 0.3, lift * 0.25, shadow * 0.55)):
            dark = gaussian_filter(np.roll(cover(d), int(down), 0), blur)[..., None] * much
            self.rgb = self.rgb * (1 - dark) + under * dark
        inside, facing = cover(d)[..., None], edge(d)
        behind = self.rgb
        if solid < 1:
            # Near its edge a pane bends what is behind it.
            bend = np.clip(1 + d / 34, 0, 1) ** 2 * 26
            gy, gx = np.gradient(gaussian_filter(d, 2))
            at = np.stack([Y - 0.5 - gy * bend, X - 0.5 - gx * bend])
            behind = np.stack([map_coordinates(gaussian_filter(self.rgb[..., i], frost), at, order=1, mode='nearest') for i in range(3)], -1)
            behind = np.clip(behind * 1.06 + 0.03, 0, 1)
        body = behind * (1 - solid) + colour * solid
        # The body is brighter near the light and gathers a little at the far edge.
        inner = np.clip(1 + d / 60, 0, 1) ** 2
        body = body + (1 - body) * (inner * np.clip(facing, 0, 1) * 0.30)[..., None]
        body = body * (1 - inner * np.clip(-facing, 0, 1) * 0.10)[..., None]
        # The rim: a hair of light all the way round, strongest where it faces the light and where the light leaves again.
        line = np.exp(-(((d + 3.4) / 2.8) ** 2)) * (0.20 + 0.80 * np.abs(facing) ** 2.2) * rim
        body = body + (1 - body) * line[..., None]
        self.rgb = self.rgb * (1 - inside) + body * inside
        return self

    def ink(self, d, top, bottom=None, much=1.0, hollow=0.0):
        """Flat colour, for what is printed on a pane. `hollow` presses it in."""
        inside = cover(d)[..., None] * much
        self.rgb = self.rgb * (1 - inside) + ramp(top, bottom or top, d) * inside
        if hollow:
            deep = np.clip(1 + d / 22, 0, 1) ** 1.5 * np.clip(edge(d), 0, 1) * hollow * cover(d)
            self.rgb = self.rgb * (1 - deep[..., None])
        return self

    def save(self, name, folder):
        rim = np.exp(-(((PLATE + 4) / 3.4) ** 2)) * (0.10 + 0.62 * np.clip(edge(PLATE), 0, 1) ** 1.5 + 0.30 * np.clip(-edge(PLATE), 0, 1) ** 3)
        self.rgb = self.rgb + (1 - self.rgb) * rim[..., None]
        whole = np.dstack([np.clip(self.rgb, 0, 1), cover(PLATE)])
        # Colours are averaged as light, so thin edges keep their weight when the picture gets small.
        n = SIZE // SAVED
        lit = np.dstack([whole[..., :3] ** 2.2 * whole[..., 3:], whole[..., 3]]).reshape(SAVED, n, SAVED, n, 4).mean((1, 3))
        lit[..., :3] = (lit[..., :3] / np.maximum(lit[..., 3:], 1e-6)) ** (1 / 2.2)
        Image.fromarray((np.clip(lit, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').save(folder / f'{name}.webp', quality=94, method=6)


# --- the icons --------------------------------------------------------------------------------------------------------------------


def home():
    house = polygon([(512, 236), (800, 494), (736, 494), (736, 762), (288, 762), (288, 494), (224, 494)], 34)
    house = melt(house, box(676, 330, 74, 170, 16), 14)
    door = join(box(512, 690, 148, 190, 30), disc(512, 612, 74))
    door = np.maximum(door, Y - 726)
    return Icon('#ffc247', '#ff5a36').glass(house, '#ffffff', '#ffeadb', 0.94, deep='#7c1d00').ink(door, '#ff9a3d', '#ff6a37', hollow=0.35)


def inbox():
    letter = box(512, 520, 640, 452, 74)
    icon = Icon('#54c7ff', '#0a5cf5').glass(letter, '#ffffff', '#dcebff', 0.95, deep='#00226e')
    fold = curve([(214, 700), (420, 520), (470, 486)]), curve([(810, 700), (604, 520), (554, 486)])
    for line in fold:
        icon.ink(np.maximum(stroke(line, 13), letter + 8), '#8fb9f2', much=0.75)
    flap = polygon([(196, 262), (828, 262), (828, 330), (560, 560), (512, 584), (464, 560), (196, 330)], 40)
    return icon.glass(np.maximum(flap, letter), '#ffffff', '#f1f7ff', 0.97, shadow=0.34, lift=12, deep='#0b3f9c')


def ticket_shape(x, y, turn, grow=1.0):
    c, s = np.cos(np.radians(turn)), np.sin(np.radians(turn))
    at = lambda u, v: (x + (u * c - v * s) * grow, y + (u * s + v * c) * grow)
    body = box(x, y, 600 * grow, 356 * grow, 58 * grow, turn)
    return cut(body, disc(*at(118, -178), 44 * grow), disc(*at(118, 178), 44 * grow)), at


def tickets():
    back, _ = ticket_shape(540, 430, 13, 0.92)
    front, at = ticket_shape(500, 556, -11)
    icon = Icon('#c08bff', '#6a2cf0').glass(back, '#ffffff', '#e8d6ff', 0.46, deep='#2b007a')
    icon.glass(front, '#ffffff', '#f0e6ff', 0.96, shadow=0.36, deep='#2b007a')
    icon.ink(join(*(disc(*at(118, v), 9.5) for v in range(-112, 113, 32))), '#b58cf5')
    icon.ink(stroke([at(-172, 6), at(-108, 66), at(22, -72)], 50), '#8b45ff', '#6a2cf0')
    return icon


def projects():
    back = melt(box(512, 512, 620, 460, 66), box(352, 316, 300, 130, 52), 18)
    paper = box(512, 440, 516, 330, 34)
    front = box(512, 596, 664, 366, 66)
    icon = Icon('#5fe6cf', '#049a9c').glass(back, '#e9fffb', '#9fe9e0', 0.72, deep='#00403f')
    icon.glass(paper, '#ffffff', '#f4fffd', 1, lift=8, shadow=0.2, deep='#00403f')
    icon.ink(join(stroke([(330, 352), (560, 352)], 20), stroke([(330, 396), (470, 396)], 20)), '#8ad9d1')
    return icon.glass(front, '#ffffff', '#d9fbf5', 0.9, frost=20, shadow=0.36, deep='#00403f')


def notes():
    """A wall with notes on it: sheets of coloured glass, one over the other."""
    icon = Icon('#ffffff', '#e4e8ef', 0)
    icon.glass(box(640, 372, 330, 330, 40, 9), '#ff8fc4', '#ff4f9a', 0.86, deep='#6b0034')
    icon.glass(box(664, 676, 316, 316, 40, -7), '#6fd0ff', '#1f8fff', 0.84, deep='#002f6b')
    icon.glass(box(396, 536, 432, 432, 48, -5), '#ffe063', '#ffb800', 0.92, frost=12, shadow=0.34, deep='#6b4300')
    line = curve([(268, 560), (330, 452), (392, 560), (330, 616), (452, 590), (536, 470)])
    return icon.ink(stroke(line, 32), '#5b3b00', much=0.86)


def gear(x, y, teeth, outer, root, taper=0.56, turn=0.0):
    """A wheel with straight teeth. The teeth are a wave round the rim, flattened at both ends."""
    r, a = np.hypot(X - x, Y - y), np.arctan2(Y - y, X - x) + turn
    wave = np.cos(a * teeth)
    # Wider at the root than at the tip.
    t = np.clip((wave + taper * 0.5) * r * np.pi / teeth / 26 + 0.5, 0, 1)
    rim = root + (outer - root) * t * t * (3 - 2 * t)
    return gaussian_filter((r - rim).astype(np.float32), 2.4)


def settings():
    wheel = gear(512, 512, 12, 340, 282, turn=np.pi / 12)
    r = np.hypot(X - 512, Y - 512)
    window = np.maximum(r - 208, 92 - r)
    spokes = join(*(stroke([(512, 512), (512 + 240 * np.cos(a), 512 + 240 * np.sin(a))], 50) for a in np.radians([-90, 30, 150])))
    body = cut(wheel, cut(window, spokes - 6))
    body = cut(body, disc(512, 512, 40))
    icon = Icon('#b9bec8', '#5c626e', 0.30)
    # The well that the gear turns in.
    icon.ink(disc(512, 512, 388), '#4b505b', '#8b919d', 0.62, hollow=0.45)
    icon.glass(disc(512, 512, 236), '#2f333c', '#474d59', 0.92, rim=0.25, shadow=0)
    return icon.glass(body, '#ffffff', '#b9c0cc', 0.97, shadow=0.55, lift=14, rim=1, deep='#14161b')


def music():
    record = disc(512, 512, 330)
    icon = Icon('#ff7a9c', '#f0204f').glass(record, '#33343b', '#0d0d11', 1, shadow=0.42, rim=0.7, deep='#5b0015')
    r, a = np.hypot(X - 512, Y - 512), np.arctan2(Y - 512, X - 512)
    groove = (np.sin(r * 0.42) * 0.5 + 0.5) * (r > 150) * (r < 312)
    shine = np.clip(np.cos((a + np.radians(58)) * 2), 0, 1) ** 10 * (r > 146) * (r < 318)
    icon.rgb += (groove * 0.035 + shine * (0.30 + groove * 0.16))[..., None]
    icon.glass(disc(512, 512, 132), '#ffd76a', '#ff9d2e', 1, shadow=0.2, lift=6, deep='#000000')
    return icon.ink(disc(512, 512, 24), '#3a1206', '#6b2a10', hollow=0.3)


def weather():
    icon = Icon('#57b8ff', '#1c6df2').glass(disc(400, 396, 168), '#ffe574', '#ffb21a', 1, shadow=0.18, rim=0.6, deep='#7a4300')
    cloud = join(disc(420, 606, 128), disc(566, 520, 172), disc(712, 620, 114), box(566, 668, 420, 132, 66))
    cloud = melt(melt(disc(420, 606, 128), disc(566, 520, 172), 40), disc(712, 620, 114), 40)
    cloud = melt(cloud, box(566, 672, 440, 124, 62), 26)
    return icon.glass(cloud, '#ffffff', '#dcecff', 0.80, frost=26, deep='#002a7a')


def toss():
    icon = Icon('#ffd36b', '#ff8a1f')
    basket = polygon([(262, 470), (762, 470), (694, 818), (330, 818)], 44)
    ball = polygon([(420, 214), (520, 176), (622, 222), (664, 322), (610, 426), (500, 452), (398, 402), (366, 300)], 30)
    icon.glass(ball, '#ffffff', '#f0e7dc', 1, deep='#7a3300')
    for line in ([(420, 226), (498, 300), (470, 446)], [(498, 300), (616, 230)], [(498, 300), (560, 372), (652, 326)], [(560, 372), (530, 446)]):
        icon.ink(stroke(line, 8), '#cdbfae', much=0.8)
    icon.glass(basket, '#ffffff', '#ffe9cf', 0.66, frost=14, deep='#7a3300')
    bars = [[(340 + i * 86, 556), (372 + i * 70, 742)] for i in range(5)]
    icon.ink(np.maximum(join(*(stroke(b, 26) for b in bars)), basket + 12), '#ff9a3a', '#f47a10', 0.75)
    return icon.glass(box(512, 474, 572, 78, 39), '#ffffff', '#fff3e3', 0.96, lift=9, deep='#7a3300')


def agents():
    """Two stars: something here thinks along."""
    icon = Icon('#8f7bff', '#3a1fd1')

    def star(x, y, r, n=0.62):
        u, v = np.abs(X - x) / r + 1e-4, np.abs(Y - y) / r + 1e-4
        f = (u**n + v**n) ** (1 / n)
        gy, gx = np.gradient(f)
        return gaussian_filter(np.clip((f - 1) / np.maximum(np.hypot(gx, gy), 1e-4), -200, 200), 5) - 5

    icon.glass(star(454, 560, 330), '#ffffff', '#ded6ff', 0.94, deep='#12005c')
    return icon.glass(star(728, 300, 156), '#ffffff', '#efeaff', 0.78, lift=10, deep='#12005c')


def leaf(tip, root, belly):
    """A leaf between two points: where two circles overlap."""
    a, b = np.array(tip, float), np.array(root, float)
    middle, along = (a + b) / 2, (b - a) / np.linalg.norm(b - a)
    side, half = np.array([-along[1], along[0]]), np.linalg.norm(b - a) / 2
    r = (half**2 + belly**2) / (2 * belly)
    one, two = middle + side * (r - belly), middle - side * (r - belly)
    return np.maximum(disc(*one, r), disc(*two, r))


def basil():
    icon = Icon('#8be36a', '#128a3c')
    left, right, top = leaf((196, 470), (512, 742), 104), leaf((828, 470), (512, 742), 104), leaf((512, 180), (512, 742), 158)
    icon.glass(gaussian_filter(left, 5), '#eaffdf', '#b9f29f', 0.66, deep='#00380f')
    icon.glass(gaussian_filter(right, 5), '#eaffdf', '#b9f29f', 0.66, deep='#00380f')
    icon.glass(gaussian_filter(top, 5), '#ffffff', '#dcffd0', 0.94, deep='#00380f')
    icon.ink(stroke([(512, 330), (512, 836)], 20), '#37a34f', '#ffffff', 0.9)
    return icon


def figma():
    icon = Icon('#43464f', '#15161a', 0.14)
    s, x, y = 178, 512, 512
    half = lambda cx, cy, left, right: np.maximum(box(cx, cy, s, s, s / 2), -1e9) if left and right else join(
        box(cx, cy, s, s, s / 2), box(cx + (s / 4 if left else -s / 4), cy, s / 2, s, 0)
    )
    icon.glass(half(x - s / 2, y - s, True, False), '#ff7a55', '#f24e1e', 0.96, shadow=0.3, lift=8)
    icon.glass(half(x + s / 2, y - s, False, True), '#ff9c86', '#ff6a50', 0.96, shadow=0.3, lift=8)
    icon.glass(half(x - s / 2, y, True, False), '#bd7dff', '#9747ff', 0.96, shadow=0.3, lift=8)
    icon.glass(box(x + s / 2, y, s, s, s / 2), '#5cc8ff', '#1a9cf5', 0.96, shadow=0.3, lift=8)
    foot = join(box(x - s / 2, y + s, s, s, s / 2), box(x - s / 4, y + s * 0.75, s / 2, s / 2, 0))
    return icon.glass(foot, '#3fe0a0', '#0cbf77', 0.96, shadow=0.3, lift=8)


def whatsapp():
    icon = Icon('#6df089', '#12b642')
    bubble = melt(disc(520, 498, 292), polygon([(246, 806), (300, 610), (436, 742)], 14), 24)
    icon.glass(bubble, '#ffffff', '#e4ffeb', 0.95, deep='#00430f')
    horn = curve([(418, 392), (424, 470), (482, 556), (566, 612), (636, 612)])
    phone = join(stroke(horn, 62), stroke([(408, 380), (440, 440)], 92), stroke([(588, 588), (646, 622)], 92))
    return icon.ink(gaussian_filter(phone, 4), '#2fd35d', '#10ad3e')


def tomato():
    icon = Icon('#ffffff', '#ffe3da', 0)
    fruit = melt(disc(420, 566, 236), disc(604, 566, 236), 60)
    icon.glass(fruit, '#ff6a50', '#db1f14', 1, shadow=0.4, rim=0.5, deep='#6b0b00')
    shine = np.clip(1 - np.hypot((X - 376) / 120, (Y - 456) / 74), 0, 1)[..., None]
    icon.rgb += (1 - icon.rgb) * shine * 0.55
    tips = [(300, 352), (404, 258), (520, 236), (640, 262), (730, 356)]
    crown = join(*(leaf(t, (512, 420), 34) for t in tips), stroke([(512, 420), (540, 250), (578, 196)], 34))
    return icon.glass(gaussian_filter(crown, 5), '#6fd45c', '#1f8f36', 1, shadow=0.34, lift=8, rim=0.5, deep='#4a0800')


ICONS = [home, inbox, tickets, projects, notes, settings, music, weather, toss, agents, basil, figma, whatsapp, tomato]

if __name__ == '__main__':
    folder = Path(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).parent.parent / 'client' / 'public' / 'icons')
    folder.mkdir(parents=True, exist_ok=True)
    for draw in ICONS:
        if not sys.argv[2:] or draw.__name__ in sys.argv[2:]:
            draw().save(draw.__name__, folder)
