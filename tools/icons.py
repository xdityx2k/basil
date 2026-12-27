# Draws every app icon from layers of glass, the way app icons are built for the Mac and iPhone now: a plate with one clean colour, and
# one simple shape on it that is solid at the top, clear at the bottom and has a fine line of light all the way round.
# Nothing is painted by hand. A layer is only an outline; its light, its shadow and the blur behind it come from that outline.
# Run it with: npm run draw:icons
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

SIZE, SAVED = 1024, 256
Y, X = np.mgrid[0:SIZE, 0:SIZE].astype(np.float32) + 0.5
LIGHT = np.array([-0.5, -0.87])  # From the top, a little to the left.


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


def bezier(a, b, c, d, n=24):
    t = np.linspace(0, 1, n, endpoint=False)[:, None]
    a, b, c, d = (np.array(p, dtype=np.float32) for p in (a, b, c, d))
    return (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t**2 * c + t**3 * d


def plate(half, r):
    """A square whose corners start to bend early and gently, so they have no visible beginning."""
    bend = [(1.528665, 0), (1.088493, 0), (0.868407, 0), (0.631494, 0.074911), (0.372824, 0.16906)]
    bend = [*bend, *((y, x) for x, y in reversed(bend))]
    side = []
    for a, b, c, d in ((0, 1, 2, 3), (3, 4, 5, 6), (6, 7, 8, 9)):
        side.append(bezier(bend[a], bend[b], bend[c], bend[d]))
    corner = np.concatenate([*side, [bend[9]]]) * r - half  # Top left, from the top edge to the left one.
    whole = []
    for turn in range(4):
        c, k = np.cos(-turn * np.pi / 2), np.sin(-turn * np.pi / 2)
        whole.append(np.stack([corner[:, 0] * c - corner[:, 1] * k, corner[:, 0] * k + corner[:, 1] * c], 1))
    return polygon(np.concatenate(whole) + SIZE / 2)


PLATE = plate(458, 214)

# --- light -----------------------------------------------------------------------------------------------------------------------


def cover(d, soft=1.2):
    return np.clip(0.5 - d / soft, 0, 1)


def fall(d=None):
    """0 at the top of an outline, 1 at its bottom."""
    lo, hi = (0, SIZE) if d is None else (lambda rows: (rows[0], rows[-1] + 1))(np.nonzero((d < 0).any(1))[0])
    return np.clip((Y - lo) / (hi - lo), 0, 1)[..., None]


def ramp(top, bottom, d=None):
    t = fall(d)
    return rgb(top) * (1 - t) + rgb(bottom) * t


def facing(d):
    """Which way an edge faces the light: 1 towards it, -1 away."""
    gy, gx = np.gradient(gaussian_filter(d, 1.5))
    return (gx * LIGHT[0] + gy * LIGHT[1]) / np.maximum(np.hypot(gx, gy), 1e-6)


def blur(picture, much):
    return np.stack([gaussian_filter(picture[..., i], much, mode='nearest') for i in range(3)], -1)


def line(d, wide):
    """A thin line just inside an outline."""
    return np.exp(-(((d + wide * 0.9) / wide) ** 2))


class Icon:
    def __init__(self, top, bottom):
        self.rgb = ramp(top, bottom, PLATE)
        self.pale = rgb(top).min() > 0.9

    def shade(self, d, much, lift, spread):
        """The soft shadow under a layer, in a deeper tone of what it falls on."""
        dark = gaussian_filter(np.roll(cover(d), int(lift), 0), spread)[..., None] * much
        under = self.rgb**2.2 * 0.72 if not self.pale else self.rgb * 0.62
        self.rgb = self.rgb * (1 - dark) + under * dark

    def glass(self, d, top='#ffffff', bottom=None, solid=(1, 0.6), frost=24, shadow=0.55, rim=1.0):
        """White or tinted glass. `solid` is how much of its own colour it has at the top and at the bottom; the rest is what lies behind."""
        behind = blur(self.rgb, frost)
        behind = behind + (1 - behind) * 0.12
        self.shade(d, shadow, 14, 22)
        self.shade(d, shadow * 0.4, 3, 5)
        t = fall(d)
        t = t * t * (3 - 2 * t)
        much = solid[0] * (1 - t) + solid[1] * t
        body = behind * (1 - much) + ramp(top, bottom or top, d) * much
        # Light gathers just inside the edge, and is brightest where the edge turns to the light or away from it.
        turned = np.abs(facing(d))
        glow = np.clip(1 + d / 30, 0, 1) ** 2.2 * 0.26 + line(d, 3.6) * (0.55 + 0.45 * turned)
        body = body + (1 - body) * (glow * rim)[..., None]
        inside = cover(d)[..., None]
        self.rgb = self.rgb * (1 - inside) + body * inside
        return self

    def film(self, d, top, bottom, glow=0.34, clear=1.0):
        """Coloured film on a pale plate. Where two overlap their colours mix and deepen, like ink."""
        colour = ramp(top, bottom, d)
        halo = gaussian_filter(np.roll(cover(d), 16, 0), 26)[..., None] * glow * (1 - cover(d)[..., None])
        self.rgb = self.rgb * (1 - halo * (1 - colour) * 0.75)
        inside, turned = cover(d)[..., None], facing(d)
        body = self.rgb ** (0.92 * clear) * colour
        # One edge catches the light, and the other holds a thin shade.
        lit = line(d, 5.5) * (0.30 + 0.5 * np.clip(-turned, 0, 1)) + np.clip(1 + d / 40, 0, 1) ** 2 * 0.10
        body = body + (1 - body) * lit[..., None] * 0.62
        body = body * (1 - line(d - 1, 2.2) * 0.20 * np.clip(turned + 0.35, 0, 1))[..., None]
        self.rgb = self.rgb * (1 - inside) + body * inside
        return self

    def ink(self, d, top, bottom=None, much=1.0):
        inside = cover(d)[..., None] * much
        self.rgb = self.rgb * (1 - inside) + ramp(top, bottom or top, d) * inside
        return self

    def save(self, name, folder):
        turned = facing(PLATE)
        if self.pale:
            # A white plate shows its edge by a hair of grey instead of a line of light.
            self.rgb = self.rgb * (1 - np.exp(-((PLATE / 3.4) ** 2)) * (0.16 + 0.12 * np.clip(-turned, 0, 1)))[..., None]
            self.rgb = self.rgb + (1 - self.rgb) * (line(PLATE - 0, 9) * 0.9)[..., None]
        else:
            lit = line(PLATE, 6.5) * (0.30 + 0.42 * np.abs(turned) ** 1.5) + np.clip(1 + PLATE / 44, 0, 1) ** 2.4 * 0.20
            self.rgb = self.rgb + (1 - self.rgb) * lit[..., None]
        whole = np.dstack([np.clip(self.rgb, 0, 1), cover(PLATE)])
        # Colours are averaged as light, so thin edges keep their weight when the picture gets small.
        n = SIZE // SAVED
        lit = np.dstack([whole[..., :3] ** 2.2 * whole[..., 3:], whole[..., 3]]).reshape(SAVED, n, SAVED, n, 4).mean((1, 3))
        lit[..., :3] = (lit[..., :3] / np.maximum(lit[..., 3:], 1e-6)) ** (1 / 2.2)
        Image.fromarray((np.clip(lit, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').save(folder / f'{name}.webp', quality=95, method=6)


# --- the icons --------------------------------------------------------------------------------------------------------------------


def soft(d, r=5):
    """Takes the last sharpness off a corner."""
    return gaussian_filter(d, r)


def home():
    """A roof laid over the walls."""
    walls = cut(box(512, 592, 452, 420, 76), box(512, 734, 138, 236, 69))
    roof = soft(stroke([(236, 500), (512, 262), (788, 500)], 128), 3)
    return Icon('#ffffff', '#eceef1').film(walls, '#ffc400', '#ffad0a').film(roof, '#ff5a4d', '#ff3b52')


def inbox():
    letter = box(512, 520, 612, 436, 84)
    icon = Icon('#4fc3ff', '#0a5df0').glass(letter, solid=(0.94, 0.5))
    flap = np.maximum(polygon([(150, 226), (874, 226), (874, 330), (574, 566), (512, 592), (450, 566), (150, 330)], 60), letter)
    return icon.glass(soft(flap, 3), solid=(1, 0.88), shadow=0.6)


def ticket_shape(x, y, turn, grow=1.0):
    c, s = np.cos(np.radians(turn)), np.sin(np.radians(turn))
    at = lambda u, v: (x + (u * c - v * s) * grow, y + (u * s + v * c) * grow)
    body = box(x, y, 600 * grow, 380 * grow, 74 * grow, turn)
    return soft(cut(body, disc(*at(128, -190), 50 * grow), disc(*at(128, 190), 50 * grow)), 3), at


def tickets():
    back, _ = ticket_shape(572, 410, 16, 0.90)
    front, at = ticket_shape(492, 560, -10)
    tick = stroke([at(-190, 8), at(-122, 74), at(16, -74)], 54)
    holes = join(*(disc(*at(128, v), 12) for v in (-88, -30, 30, 88)))
    icon = Icon('#b583ff', '#5b21e6').glass(back, solid=(0.62, 0.30))
    return icon.glass(front, solid=(1, 0.70), frost=20).ink(join(tick, holes), '#8a4bff', '#6424ee')


def projects():
    back = soft(melt(box(512, 494, 588, 430, 74), box(366, 318, 296, 150, 62), 26), 3)
    front = box(512, 594, 636, 376, 82)
    icon = Icon('#46e3d4', '#0590a8').glass(back, solid=(0.70, 0.42))
    return icon.glass(front, solid=(1, 0.58), frost=28, shadow=0.65)


def notes():
    """Three notes on a wall. Where they overlap, you see both."""
    icon = Icon('#ffffff', '#eceef1')
    icon.film(box(642, 384, 352, 352, 70, 8), '#ff7db6', '#ff5b98')
    icon.film(box(630, 664, 352, 352, 70, -7), '#5cbcff', '#3a96ff')
    return icon.film(box(388, 520, 392, 392, 74, -4), '#ffdb3d', '#ffca1a')


def gear(x, y, teeth, outer, root, wide=0.5, turn=0.0):
    """A wheel with straight teeth, a little wider at the root than at the tip."""
    r, a = np.hypot(X - x, Y - y), np.arctan2(Y - y, X - x) + turn
    step = 2 * np.pi / teeth
    off = np.abs((a + step / 2) % step - step / 2) * r  # How far to the side of the nearest tooth's middle.
    half = np.pi * root / teeth * wide
    tooth = np.maximum(off - half + (r - root) * 0.24, r - outer)
    return soft(melt(r - root, tooth, 14), 4)


def settings():
    wheel = gear(512, 512, 10, 344, 276, 0.56, np.pi / 10)
    ring = cut(wheel, disc(512, 512, 196))
    spokes = join(*(stroke([(512, 512), (512 + 214 * np.cos(a), 512 + 214 * np.sin(a))], 44) for a in np.radians([-90, 30, 150])))
    hub = cut(melt(spokes, disc(512, 512, 84), 22), disc(512, 512, 34))
    icon = Icon('#a9afba', '#4b505b')
    icon.glass(np.maximum(hub, disc(512, 512, 214)), solid=(0.86, 0.5), shadow=0.4)
    return icon.glass(ring, solid=(1, 0.62), shadow=0.6)


def music():
    """A record, shiny and black, with the light lying across its grooves."""
    record = disc(512, 512, 322)
    icon = Icon('#ff6b81', '#f0163e')
    icon.shade(record, 0.75, 20, 26)
    r, a = np.hypot(X - 512, Y - 512), np.arctan2(Y - 512, X - 512)
    groove = 0.5 + 0.5 * np.sin(r * 0.55)
    gap = np.exp(-(((r - 236) / 5) ** 2))
    beam = lambda at, tight: np.clip(np.cos(a - np.radians(at)), 0, 1) ** tight + np.clip(np.cos(a - np.radians(at + 180)), 0, 1) ** tight
    black = np.ones((SIZE, SIZE, 3), np.float32) * rgb('#0c0c10')
    playing = np.clip((r - 134) / 8, 0, 1) * np.clip((306 - r) / 8, 0, 1)
    light = (beam(-52, 26) * 0.62 + beam(-52, 5) * 0.16) * playing * (0.72 + 0.28 * groove) * (1 - gap * 0.6)
    black += light[..., None] * rgb('#f4f6ff') + (beam(-20, 40) * playing * 0.22)[..., None] * rgb('#ff8fb0')
    black += (beam(-84, 40) * playing * 0.20)[..., None] * rgb('#8fb8ff')
    edge = line(record, 4) * (0.28 + 0.5 * np.abs(facing(record)) ** 2)
    black += (1 - black) * edge[..., None]
    inside = cover(record)[..., None]
    icon.rgb = icon.rgb * (1 - inside) + np.clip(black, 0, 1) * inside
    icon.glass(disc(512, 512, 128), '#ffffff', '#ffd9e0', solid=(1, 1), shadow=0.2)
    return icon.ink(disc(512, 512, 22), '#2a2a30', '#0c0c10')


def weather():
    icon = Icon('#5fb2ff', '#1551cf')
    icon.glass(disc(398, 400, 176), '#ffe267', '#ffb300', solid=(1, 1), shadow=0.3, rim=0.55)
    cloud = melt(melt(disc(412, 622, 124), disc(560, 536, 172), 16), disc(706, 628, 118), 16)
    cloud = melt(cloud, box(562, 684, 420, 124, 62), 10)
    return icon.glass(cloud, solid=(0.90, 0.34), frost=34, shadow=0.4)


def toss():
    """A ball of paper on its way into the bin."""
    icon = Icon('#ffd84a', '#ff8a00')
    ball = polygon([(452, 168), (560, 180), (640, 250), (640, 348), (560, 420), (446, 414), (376, 340), (382, 236)], 34)
    icon.glass(ball, solid=(1, 0.9), shadow=0.45)
    fold = [[(400, 262), (496, 296), (468, 404)], [(496, 296), (600, 216)], [(496, 296), (560, 352), (632, 336)]]
    icon.ink(np.maximum(join(*(stroke(f, 9) for f in fold)), ball + 10), '#f0b45a', '#eda23c', 0.62)
    bin_ = polygon([(262, 486), (762, 486), (690, 838), (334, 838)], 62)
    slots = [stroke([(512 + u * 1.0, 612), (512 + u * 0.80, 740)], 38) for u in (-116, 0, 116)]
    icon.glass(cut(bin_, *slots), solid=(0.86, 0.50), frost=20)
    return icon.glass(box(512, 494, 588, 92, 46), solid=(1, 0.92), shadow=0.5)


def star(x, y, r, n=0.66):
    """A star with four soft points."""
    u, v = np.abs(X - x) / r + 1e-4, np.abs(Y - y) / r + 1e-4
    f = (u**n + v**n) ** (1 / n)
    gy, gx = np.gradient(f)
    return soft(np.clip((f - 1) / np.maximum(np.hypot(gx, gy), 1e-4), -200, 200), 12) - 20


def agents():
    """Two stars: something here thinks along."""
    icon = Icon('#8b8bff', '#3b22d8').glass(star(692, 340, 196), solid=(0.72, 0.44))
    return icon.glass(star(448, 562, 316), solid=(1, 0.60), frost=20)


def leaf(tip, root, belly):
    """A leaf between two points: where two circles overlap."""
    a, b = np.array(tip, float), np.array(root, float)
    middle, along = (a + b) / 2, (b - a) / np.linalg.norm(b - a)
    side, half = np.array([-along[1], along[0]]), np.linalg.norm(b - a) / 2
    r = (half**2 + belly**2) / (2 * belly)
    one, two = middle + side * (r - belly), middle - side * (r - belly)
    return soft(np.maximum(disc(*one, r), disc(*two, r)), 6)


def basil():
    icon = Icon('#6fe667', '#0f9b45')
    icon.glass(leaf((188, 426), (524, 776), 118), solid=(0.72, 0.40))
    icon.glass(leaf((836, 426), (500, 776), 118), solid=(0.72, 0.40))
    return icon.glass(leaf((512, 172), (512, 806), 172), solid=(1, 0.66)).ink(stroke([(512, 430), (512, 742)], 20), '#39c45a', '#0f9a45')


def figma():
    icon = Icon('#ffffff', '#eceef1')
    s, x, y, over = 186, 512, 512, 14
    left = lambda cy: join(box(x - s / 2, cy, s, s, s / 2), box(x - s / 4 + over / 2, cy, s / 2 + over, s, 12))
    right = lambda cy: join(box(x + s / 2, cy, s, s, s / 2), box(x + s / 4 - over / 2, cy, s / 2 + over, s, 12))
    icon.film(left(y - s), '#ff6a3d', '#ff4a24').film(right(y - s), '#ff8f7d', '#ff6f5e')
    icon.film(left(y), '#b06bff', '#9747ff').film(box(x + s / 2, y, s, s, s / 2), '#3cbcff', '#1a9cf5')
    foot = join(box(x - s / 2, y + s, s, s, s / 2), box(x - s / 4, y + s * 0.75, s / 2, s / 2, 12))
    return icon.film(foot, '#2fdc97', '#0cc47c')


def whatsapp():
    icon = Icon('#5cf07a', '#12b03f')
    bubble = soft(melt(disc(522, 500, 296), polygon([(238, 800), (304, 604), (440, 740)], 26), 26), 3)
    horn = curve([(420, 396), (426, 472), (482, 556), (562, 610), (634, 612)])
    phone = soft(join(stroke(horn, 58), stroke([(410, 384), (440, 442)], 88), stroke([(588, 588), (646, 620)], 88)), 5)
    return icon.glass(cut(bubble, phone), solid=(1, 0.62))


def tomato():
    icon = Icon('#ffffff', '#eceef1')
    fruit = melt(disc(420, 572, 232), disc(604, 572, 232), 70)
    icon.film(fruit, '#ff5a45', '#ff2f2a')
    tips = [(286, 372), (392, 250), (640, 250), (742, 372)]
    crown = join(*(leaf(t, (516, 428), 42) for t in tips), stroke([(514, 420), (530, 280), (566, 196)], 44))
    return icon.glass(soft(crown, 3), '#5fe06a', '#1fa83e', solid=(1, 0.96), shadow=0.4, rim=0.6)


ICONS = [home, inbox, tickets, projects, notes, settings, music, weather, toss, agents, basil, figma, whatsapp, tomato]

if __name__ == '__main__':
    folder = Path(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).parent.parent / 'client' / 'public' / 'icons')
    folder.mkdir(parents=True, exist_ok=True)
    for draw in ICONS:
        if not sys.argv[2:] or draw.__name__ in sys.argv[2:]:
            draw().save(draw.__name__, folder)
