"""Shapes the four pets and saves them to client/public/pets.

    pip install numpy scikit-image && python tools/pets.py

Each pet is a few soft shapes melted together. Every part is saved with how far each of its points moves when the pet
is thin and when it is round, so the app can show anything in between.
"""

import json
from pathlib import Path

import numpy as np
from skimage.measure import marching_cubes

OUT = Path(__file__).parent.parent / "client/public/pets"
PART_STEP = {"body": 0.036, "lying": 0.036, "head": 0.025, "ear": 0.03, "tail": 0.034}

V = lambda *a: np.array(a, float)  # noqa: E731


# --- shapes: each is a function from points to distances ----------------------------------------------------------------


def ball(at, r):
    at, r = V(*at), np.broadcast_to(np.array(r, float), 3)

    def f(p):
        q = (p - at) / r
        k = np.linalg.norm(q, axis=-1)
        g = np.linalg.norm(q / r, axis=-1)
        return k * (k - 1) / np.maximum(g, 1e-6)

    return f


def rod(a, b, ra, rb=None):
    a, b, rb = V(*a), V(*b), ra if rb is None else rb

    def f(p):
        t = np.clip(((p - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1)
        return np.linalg.norm(p - a - t[..., None] * (b - a), axis=-1) - (ra + (rb - ra) * t)

    return f


def bend(points, radii):
    """A tube along a smooth line."""
    points, t = np.array(points, float), np.linspace(0, 1, 15)
    x = np.linspace(0, 1, len(points))
    fit = [np.polyfit(x, points[:, i], min(3, len(points) - 1)) for i in range(3)]
    line = np.stack([np.polyval(c, t) for c in fit], -1)
    r = np.interp(t, np.linspace(0, 1, len(radii)), radii)
    return melt(*[rod(line[i], line[i + 1], r[i], r[i + 1]) for i in range(len(t) - 1)], k=0.02)


def flat(f, normal, at, k=0.03):
    """Cuts a shape along a plane, keeping what is behind it."""
    n = V(*normal) / np.linalg.norm(normal)
    return lambda p: smooth_max(f(p), (p - V(*at)) @ n, k)


def smooth_min(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * h * k / 6


smooth_max = lambda a, b, k: -smooth_min(-a, -b, k)  # noqa: E731


def melt(*shapes, k=0.14):
    def f(p):
        d = shapes[0](p)
        for s in shapes[1:]:
            d = smooth_min(d, s(p), k)
        return d

    return f


def both(shape):
    """The shape on the left and on the right."""
    return lambda p: shape(np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1))


# --- animals ------------------------------------------------------------------------------------------------------------


def sitting(w, leg=0.125, chest=1.0):
    """`w` goes from -1, thin, to 1, round."""
    g = 1 + 0.27 * w if w > 0 else 1 + 0.4 * w
    return melt(
        ball((0, 0.56 + 0.02 * w, -0.05), (0.46 * g, 0.55, 0.45 * g)),
        ball((0, 0.92, 0.04), (0.33 * chest * (1 + 0.2 * w), 0.36, 0.31 * (1 + 0.13 * w))),
        ball((0, 0.5, 0.16 + 0.09 * max(w, 0)), (0.36 * g, 0.36, 0.3 * g)),
        both(rod((0.2, 0.78, 0.2), (0.2, 0.13, 0.37), leg * (1.12 + 0.24 * w), leg * (1 + 0.2 * w))),
        both(ball((0.2, 0.085, 0.44), (0.15, 0.105, 0.19))),
        both(ball((0.4 * (1 + 0.1 * w), 0.31, 0.0), (0.24 * (1 + 0.26 * w), 0.31 * (1 + 0.1 * w), 0.35 * (1 + 0.12 * w)))),
        both(ball((0.45 * (1 + 0.06 * w), 0.085, 0.34), (0.15, 0.1, 0.23))),
        k=0.12,
    )


def lying(w, leg=0.125):
    g = 1 + 0.25 * w if w > 0 else 1 + 0.38 * w
    return melt(
        ball((0, 0.33 + 0.03 * w, -0.2), (0.5 * g, 0.36 * (1 + 0.16 * w), 0.62)),
        ball((0, 0.4, 0.22), (0.36 * (1 + 0.14 * w), 0.31, 0.34)),
        both(rod((0.27, 0.2, 0.2), (0.27, 0.11, 0.62), leg * 1.1, leg)),
        both(ball((0.27, 0.09, 0.7), (0.15, 0.1, 0.19))),
        both(ball((0.46 * (1 + 0.08 * w), 0.25, -0.32), (0.25 * (1 + 0.14 * w), 0.27, 0.36))),
        both(ball((0.53, 0.085, 0.03), (0.14, 0.1, 0.23))),
        k=0.12,
    )


# The head and what hangs on it are drawn around the neck, at (0, 0, 0). So is the tail, around where it starts.
def head(w, muzzle, cheeks=0.0, size=(0.53, 0.45, 0.46)):
    c = 1 + 0.17 * w
    return melt(
        ball((0, 0.36, 0.1), size),
        both(ball((0.25, 0.23, 0.26), ((0.23 + cheeks) * c, 0.19 * c, 0.21 * c))),
        *muzzle,
        k=0.12,
    )


BLACK, CREAM, WHITE, PINK = (38, 38, 41), (243, 232, 212), (252, 248, 240), (236, 170, 160)
GOLD, TAN, FOX, SOCK, GREY = (224, 170, 104), (201, 141, 76), (229, 112, 44), (58, 42, 38), (222, 211, 199)

socks = lambda c, h=0.2: (lambda p: p[..., 1] - h, c, 0.05)  # noqa: E731
chest = lambda c: (ball((0, 0.8, 0.42), (0.27, 0.5, 0.36)), c, 0.05)  # noqa: E731
bib = lambda c: (ball((0, 0.33, 0.55), (0.28, 0.26, 0.32)), c, 0.05)  # noqa: E731
muzzle_patch = lambda c: (ball((0, 0.17, 0.62), (0.3, 0.21, 0.42)), c, 0.04)  # noqa: E731


def ear_up(height, width, lean, depth=0.1):
    outer = melt(ball((0, height * 0.32, 0), (width, height * 0.75, depth)), ball((lean * 0.5, height * 0.86, 0), (width * 0.36, height * 0.3, depth * 0.7)), k=0.16)
    return flat(outer, (0, 0.15, 1), (0, height * 0.4, depth * 0.46), 0.05)


ANIMALS = {
    "cat": {
        "colour": BLACK,
        "head": lambda w: head(w, [ball((0, 0.2, 0.47), (0.17, 0.12, 0.13))]),
        "body": sitting,
        "lying": lying,
        "ear": ear_up(0.36, 0.2, 0.05),
        "tail": bend([(0, 0, 0), (0.42, 0.0, -0.12), (0.72, 0.2, 0.0), (0.66, 0.62, 0.02)], [0.09, 0.088, 0.085, 0.08]),
        "paint": {
            "head": [muzzle_patch(CREAM)],
            "body": [chest(CREAM), socks(CREAM, 0.17)],
            "lying": [bib(CREAM), socks(CREAM, 0.13)],
            "ear": [(ball((0.01, 0.13, 0.12), (0.11, 0.2, 0.09)), PINK, 0.03)],
            "tail": [(ball((0.68, 0.68, 0.02), 0.17), CREAM, 0.03)],
        },
        "ears": {"at": (0.3, 0.68, 0.06), "tilt": 0.3, "turn": 0.25},
        "eyes": {"at": (0.225, 0.37, 0.485), "r": 0.108, "iris": "#d9b13b", "slit": 1},
        "mouth": (0, 0.165, 0.595),
        "nose": (0, 0.25, 0.585, 0.052),
    },
    "dog": {
        "colour": GOLD,
        "head": lambda w: head(w, [ball((0, 0.19, 0.5), (0.215, 0.165, 0.23))], -0.03, (0.48, 0.46, 0.45)),
        "body": lambda w: sitting(w, 0.14, 1.12),
        "lying": lambda w: lying(w, 0.135),
        "ear": melt(ball((0.04, -0.02, 0), (0.14, 0.13, 0.085)), ball((0.13, -0.27, 0.03), (0.16, 0.29, 0.075)), k=0.12),
        "tail": bend([(0, 0, 0), (0.05, 0.22, -0.26), (0.08, 0.52, -0.24), (0.06, 0.66, -0.04)], [0.1, 0.125, 0.12, 0.06]),
        "paint": {
            "head": [muzzle_patch(CREAM), (ball((0, 0.62, 0.42), (0.075, 0.3, 0.3)), CREAM, 0.04)],
            "body": [chest(CREAM), socks(CREAM, 0.13)],
            "lying": [bib(CREAM), socks(CREAM, 0.1)],
            "ear": [(lambda p: p[..., 1] + 0.05, TAN, 0.16)],
            "tail": [(lambda p: 0.52 - p[..., 1], CREAM, 0.08)],
        },
        "ears": {"at": (0.38, 0.62, 0.06), "tilt": -0.05, "turn": 0.2},
        "eyes": {"at": (0.205, 0.41, 0.485), "r": 0.098, "iris": "#5a3216"},
        "mouth": (0, 0.13, 0.7),
        "nose": (0, 0.285, 0.705, 0.075),
    },
    "rabbit": {
        "colour": WHITE,
        "head": lambda w: head(w, [ball((0, 0.21, 0.44), (0.2, 0.14, 0.14))], 0.03, (0.47, 0.46, 0.45)),
        "body": lambda w: sitting(w, 0.11, 0.95),
        "lying": lambda w: lying(w, 0.115),
        "ear": flat(bend([(0, -0.05, 0), (0.03, 0.3, 0), (0.05, 0.6, -0.01), (0.05, 0.86, 0.0)], [0.085, 0.135, 0.14, 0.075]), (0, 0, 1), (0, 0, 0.045), 0.05),
        "tail": ball((0, 0.04, -0.12), 0.2),
        "paint": {
            "head": [(both(ball((0.3, 0.2, 0.42), 0.09)), (246, 205, 195), 0.07)],
            "body": [(ball((0, 0.62, -0.5), (0.7, 0.7, 0.42)), GREY, 0.2)],
            "lying": [(ball((0, 0.55, -0.45), (0.7, 0.4, 0.6)), GREY, 0.2)],
            "ear": [(ball((0.035, 0.45, 0.09), (0.085, 0.4, 0.1)), PINK, 0.03)],
            "tail": [],
        },
        "ears": {"at": (0.17, 0.72, 0.02), "tilt": 0.14, "turn": 0.12},
        "eyes": {"at": (0.25, 0.39, 0.45), "r": 0.102, "iris": "#4a2418"},
        "mouth": (0, 0.17, 0.57),
        "nose": (0, 0.262, 0.565, 0.045),
    },
    "fox": {
        "colour": FOX,
        "head": lambda w: head(w, [rod((0, 0.21, 0.42), (0, 0.18, 0.68), 0.17, 0.085)], 0.04, (0.49, 0.42, 0.42)),
        "body": lambda w: sitting(w, 0.115, 0.95),
        "lying": lambda w: lying(w, 0.12),
        "ear": ear_up(0.46, 0.21, 0.04),
        "tail": bend([(0, 0, 0), (0.5, 0.02, -0.12), (0.86, 0.3, 0.02), (0.74, 0.86, 0.06)], [0.1, 0.21, 0.24, 0.07]),
        "paint": {
            "head": [
                (both(ball((0.3, 0.13, 0.4), (0.28, 0.17, 0.4))), WHITE, 0.035),
                (ball((0, 0.06, 0.6), (0.18, 0.12, 0.3)), WHITE, 0.03),
            ],
            "body": [chest(WHITE), socks(SOCK, 0.2)],
            "lying": [bib(WHITE), socks(SOCK, 0.12)],
            "ear": [(lambda p: 0.27 - p[..., 1], SOCK, 0.05), (ball((0.01, 0.13, 0.12), (0.11, 0.22, 0.09)), WHITE, 0.03)],
            "tail": [(ball((0.74, 0.86, 0.05), (0.3, 0.3, 0.3)), WHITE, 0.03)],
        },
        "ears": {"at": (0.31, 0.64, 0.05), "tilt": 0.26, "turn": 0.22},
        "eyes": {"at": (0.215, 0.37, 0.44), "r": 0.094, "iris": "#7a3d12"},
        "mouth": (0, 0.1, 0.66),
        "nose": (0, 0.215, 0.765, 0.056),
    },
}


# --- turning shapes into points -----------------------------------------------------------------------------------------


def slope(f, p, e=0.004):
    n = np.stack([f(p + e * axis) - f(p - e * axis) for axis in np.eye(3)], -1)
    return n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9)


def onto(f, p):
    """Moves points to the nearest place on another shape."""
    p = p.copy()
    for _ in range(12):
        p -= np.clip(f(p), -0.05, 0.05)[..., None] * slope(f, p) * 0.8
    return p


def surface(f, step):
    axes = [np.arange(-1.3, 1.7, step)] * 3
    d = f(np.stack(np.meshgrid(*axes, indexing="ij"), -1))
    points, faces, *_ = marching_cubes(d, 0, spacing=(step,) * 3)
    return onto(f, points - 1.3), faces


def coloured(p, base, paint):
    c = np.tile(np.array(base, float), (len(p), 1))
    for shape, colour, soft in paint:
        k = np.clip(0.5 - shape(p) / (2 * soft), 0, 1)[:, None]
        c += (np.array(colour, float) - c) * k * k * (3 - 2 * k)
    return c


def save(name, a):
    blobs, parts, at = [], {}, 0
    for part in ("body", "lying", "head", "ear", "tail"):
        shape = a[part]
        changes = part in ("body", "lying", "head")
        f = shape(0) if changes else shape
        p, faces = surface(f, PART_STEP[part])
        arrays = {
            "position": np.round(p * 8192).astype("<i2"),
            "normal": np.round(slope(f, p) * 127).astype("i1"),
            "color": np.round(coloured(p, a["colour"], a["paint"][part])).astype("u1"),
            "index": faces.astype("<u2"),
        }
        if changes:
            arrays["thin"] = np.round((onto(shape(-1), p) - p) * 384).clip(-127, 127).astype("i1")
            arrays["round"] = np.round((onto(shape(1), p) - p) * 384).clip(-127, 127).astype("i1")
        info = {}
        for key, v in arrays.items():
            raw = v.tobytes()
            raw += b"\0" * (-len(raw) % 4)
            info[key] = [at, v.size]
            blobs.append(raw)
            at += len(raw)
        parts[part] = info
        assert len(p) < 65536
    about = json.dumps({"parts": parts, **{k: a[k] for k in ("ears", "eyes", "mouth", "nose")}}).encode()
    about += b" " * (-len(about) % 4)
    OUT.mkdir(exist_ok=True)
    (OUT / f"{name}.bin").write_bytes(len(about).to_bytes(4, "little") + about + b"".join(blobs))
    print(name, at // 1024, "KB")


if __name__ == "__main__":
    for name, a in ANIMALS.items():
        save(name, a)
