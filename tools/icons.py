"""Models Basil's dock icons in Blender, in full colour like the icons on a Mac, and saves them to client/public/icons.

    pip install bpy pillow && python tools/icons.py [name ...]
"""

import math
import sys
import tempfile
from pathlib import Path

import bpy
from mathutils import Vector
from PIL import Image, ImageChops, ImageDraw, ImageFilter

OUT = Path(__file__).parent.parent / "client/public/icons"
RENDER = 640
SAVED = 256
COLOURS = {
    "white": "#ffffff", "silver": "#dfe4ec", "grey": "#8d95a3", "ink": "#22252e",
    "red": "#ff3b30", "coral": "#ff7a5c", "yellow": "#ffc700", "lemon": "#ffe04a", "pink": "#ff5fa0",
    "sky": "#4cb8ff", "blue": "#0a7cff", "navy": "#123a8f", "violet": "#8b5cf6", "mint": "#5fdc9a",
    "leaf": "#2fae4e", "forest": "#168a3c", "teal": "#13b8b0",
}
# The top and bottom colour of each icon's tile.
TILES = {
    "home": ("#8fe0ff", "#2b9df4"),
    "toss": ("#c9d3e2", "#7488a6"),
    "music": ("#ff7a8a", "#f5264f"),
    "weather": ("#59b7ff", "#1c62e0"),
    "today": ("#ffffff", "#e4e9f2"),
    "inbox": ("#5cc8ff", "#0a6cf5"),
    "tickets": ("#ffd84d", "#ff9500"),
    "overview": ("#9d8bff", "#5a35e0"),
    "notes": ("#4fe3d0", "#0a9fb0"),
    "settings": ("#e9edf3", "#a3abb9"),
    "basil": ("#f3ffe9", "#b9edb0"),
    "agents": ("#ff9ccb", "#f0357f"),
}


# --- the studio ---------------------------------------------------------------------------------------------------------


def studio():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 24
    scene.cycles.use_denoising = True
    scene.render.film_transparent = True
    scene.render.resolution_x = scene.render.resolution_y = RENDER
    scene.view_settings.view_transform = "Standard"
    world = scene.world = bpy.data.worlds.new("room")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (1, 1, 1, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.42
    for name, colour in COLOURS.items():
        material(name, colour)
    light((-4.2, -3.4, 6.2), 4.5, 560)
    light((5, -3, 2.4), 3, 130)
    light((1, 5, 5), 4, 260)


def linear(colour):
    """A web colour as the renderer counts light."""
    parts = [int(colour[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    return [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in parts]


def material(name, colour):
    """Smooth plastic under a thin clear coat."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    shader = m.node_tree.nodes["Principled BSDF"]
    shader.inputs["Base Color"].default_value = (*linear(colour), 1)
    shader.inputs["Roughness"].default_value = 0.38
    shader.inputs["Coat Weight"].default_value = 0.5
    shader.inputs["Coat Roughness"].default_value = 0.12


def light(at, size, power):
    lamp = bpy.data.lights.new("lamp", "AREA")
    lamp.size, lamp.energy = size, power
    o = bpy.data.objects.new("lamp", lamp)
    o.location = at
    o.rotation_euler = (-Vector(at)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.collection.objects.link(o)


def shoot(path):
    """Looks at everything from above and to the side, close enough to fill the picture."""
    scene = bpy.context.scene
    camera = scene.camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    camera.data.type = "ORTHO"
    direction = Vector((0.52, -1, 0.5)).normalized()
    camera.rotation_euler = (-direction).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(camera)
    bpy.context.view_layer.update()
    into_view = camera.matrix_world.to_3x3().inverted()
    corners = [
        into_view @ (o.matrix_world @ Vector(c))
        for o in scene.objects
        if o.type in {"MESH", "CURVE"}
        for c in o.bound_box
    ]
    low, high = (Vector(f(c[i] for c in corners) for i in range(3)) for f in (min, max))
    centre = (low + high) / 2
    camera.location = camera.matrix_world.to_3x3() @ Vector((centre.x, centre.y, 0)) + direction * 12
    camera.data.ortho_scale = max(high.x - low.x, high.y - low.y) * 1.04
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)


# --- shapes -------------------------------------------------------------------------------------------------------------


def finish(o, colour, at, turn, bevel=0.0):
    o.location = at
    o.rotation_euler = [math.radians(a) for a in turn]
    o.data.materials.append(bpy.data.materials[colour])
    if bevel:
        m = o.modifiers.new("round", "BEVEL")
        m.width, m.segments, m.limit_method = bevel, 6, "ANGLE"
    for p in getattr(o.data, "polygons", []):
        p.use_smooth = True
    return o


def box(size, colour, at=(0, 0, 0), turn=(0, 0, 0), bevel=0.08):
    bpy.ops.mesh.primitive_cube_add(size=1)
    o = bpy.context.object
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    return finish(o, colour, at, turn, bevel)


def rod(radius, length, colour, at=(0, 0, 0), turn=(0, 0, 0), bevel=0.04, top=None):
    bpy.ops.mesh.primitive_cone_add(vertices=96, radius1=radius, radius2=radius if top is None else top, depth=length)
    return finish(bpy.context.object, colour, at, turn, bevel)


def ball(radius, colour, at=(0, 0, 0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=radius)
    return finish(bpy.context.object, colour, at, (0, 0, 0))


def ring(radius, thickness, colour, at=(0, 0, 0), turn=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=radius, minor_radius=thickness, major_segments=96, minor_segments=24)
    return finish(bpy.context.object, colour, at, turn)


def plate(points, depth, colour, at=(0, 0, 0), turn=(90, 0, 0), bevel=0.05):
    """A flat outline with a thickness, standing up and facing the front."""
    curve = bpy.data.curves.new("plate", "CURVE")
    curve.dimensions, curve.fill_mode = "2D", "BOTH"
    curve.extrude, curve.bevel_depth, curve.bevel_resolution = depth / 2 - bevel, bevel, 6
    line = curve.splines.new("POLY")
    line.points.add(len(points) - 1)
    for p, (x, y) in zip(line.points, points):
        p.co = (x, y, 0, 1)
    line.use_cyclic_u = True
    o = bpy.data.objects.new("plate", curve)
    bpy.context.collection.objects.link(o)
    return finish(o, colour, at, turn)


def tube(points, radius, colour, at=(0, 0, 0), turn=(90, 0, 0)):
    curve = bpy.data.curves.new("tube", "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth, curve.bevel_resolution, curve.use_fill_caps = radius, 8, True
    line = curve.splines.new("POLY")
    line.points.add(len(points) - 1)
    for p, (x, y) in zip(line.points, points):
        p.co = (x, y, 0, 1)
    o = bpy.data.objects.new("tube", curve)
    bpy.context.collection.objects.link(o)
    finish(o, colour, at, turn)
    for x, y in (points[0], points[-1]):
        bpy.context.view_layer.update()
        ball(radius, colour, o.matrix_world @ Vector((x, y, 0)))
    return o


def arc(cx, cy, r, start, end, steps=16):
    turns = [math.radians(start + (end - start) * i / steps) for i in range(steps + 1)]
    return [(cx + r * math.cos(a), cy + r * math.sin(a)) for a in turns]


def rounded(w, h, r):
    x, y = w / 2 - r, h / 2 - r
    return [*arc(x, y, r, 0, 90), *arc(-x, y, r, 90, 180), *arc(-x, -y, r, 180, 270), *arc(x, -y, r, 270, 360)]


# --- the icons ----------------------------------------------------------------------------------------------------------


def home():
    box((1.9, 1.5, 1.35), "white", (0, 0.1, -0.35), bevel=0.09)
    plate([(-1.35, 0), (0, 1.18), (1.35, 0)], 1.9, "red", (0, 0.1, 0.24), bevel=0.12)
    box((0.3, 0.34, 0.7), "coral", (0.72, 0.42, 1.05), bevel=0.05)
    box((0.56, 0.14, 0.86), "blue", (-0.36, -0.68, -0.58), bevel=0.06)
    ball(0.055, "lemon", (-0.2, -0.77, -0.6))
    box((0.52, 0.14, 0.5), "lemon", (0.46, -0.68, -0.3), bevel=0.06)
    box((2.6, 2.2, 0.18), "mint", (0, 0, -1.1), bevel=0.09)


def toss():
    bin_height = 1.7
    rod(0.72, bin_height, "ink", (0.1, 0, -0.35), bevel=0.05, top=0.98)
    ring(0.98, 0.09, "silver", (0.1, 0, 0.5))
    rod(0.9, 0.02, "grey", (0.1, 0, 0.52), bevel=0.0)
    for x, y, z, r in ((-0.2, -0.1, 0.62, 0.42), (0.5, 0.2, 0.6, 0.4), (-0.85, -0.5, 1.6, 0.44)):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=r)
        paper = finish(bpy.context.object, "white", (x, y, z), (20, 40, 10))
        for i, v in enumerate(paper.data.vertices):
            v.co *= 0.82 + 0.3 * abs(math.sin(i * 12.9898) * 43758.5453 % 1)
        for face in paper.data.polygons:
            face.use_smooth = False


def music():
    for x in (-0.62, 0.72):
        rod(0.42, 0.34, "white", (x, 0, -0.85 + (x > 0) * 0.16), (90, 18, 0), 0.13)
        box((0.17, 0.26, 1.85), "white", (x + 0.32, 0, 0.12 + (x > 0) * 0.16), bevel=0.07)
    box((1.52, 0.3, 0.42), "white", (0.37, 0, 1.0), (0, -7, 0), 0.09)


def weather():
    ball(0.86, "yellow", (0.62, 0.5, 0.5))
    for x, z, r in ((-0.95, -0.42, 0.52), (-0.3, -0.05, 0.78), (0.5, -0.2, 0.62), (1.05, -0.5, 0.42)):
        ball(r, "white", (x, -0.2, z))
    box((2.3, 0.9, 0.62), "white", (0.05, -0.2, -0.63), bevel=0.29)


def today():
    lean = -10
    box((2.4, 0.36, 2.3), "white", (0, 0.1, 0), (lean, 0, 0), 0.16)
    box((2.44, 0.42, 0.66), "red", (0, -0.05, 0.86), (lean, 0, 0), 0.16)
    for x in (-0.62, 0.62):
        rod(0.12, 0.62, "silver", (x, -0.02, 1.26), (lean, 0, 0), 0.06)
    rod(0.38, 0.16, "yellow", (0, -0.2, -0.3), (90 + lean, 0, 0), 0.06)
    for i in range(8):
        a = math.radians(i * 45)
        x, z = 0.63 * math.cos(a), 0.63 * math.sin(a)
        box((0.2, 0.12, 0.11), "yellow", (x, -0.2 + z * 0.18, -0.3 + z), (lean, -i * 45, 0), 0.05)


def inbox():
    box((2.7, 1.9, 0.22), "white", (0, 0, -0.78), bevel=0.1)
    for x in (-1.26, 1.26):
        box((0.2, 1.9, 0.86), "white", (x, 0, -0.45), bevel=0.09)
    box((2.7, 0.2, 0.86), "white", (0, 0.86, -0.45), bevel=0.09)
    box((2.7, 0.2, 0.5), "white", (0, -0.86, -0.62), bevel=0.09)
    box((2.1, 0.24, 1.5), "lemon", (0, 0.08, 0.38), (-10, 0, 0), 0.1)
    tube([(-0.9, 0.52), (0, -0.12), (0.9, 0.52)], 0.055, "coral", (0, -0.06, 0.45), (80, 0, 0))
    ball(0.33, "red", (0.98, -0.12, 1.12))


def ticket_shape(w=2.6, h=1.5, notch=0.24, r=0.17):
    x, y = w / 2, h / 2
    right = [*arc(x - r, y - r, r, 90, 0), *arc(x, 0, notch, 90, 270)]
    corner = [*arc(x - r, r - y, r, 0, -90)]
    left = [*arc(r - x, r - y, r, 270, 180), *arc(-x, 0, notch, -90, 90)]
    return [*right, *corner, *left, *arc(r - x, y - r, r, 180, 90)]


def star(points=5, big=0.42, small=0.2):
    turn = [math.pi / 2 + i * math.pi / points for i in range(points * 2)]
    return [((small if i % 2 else big) * math.cos(a), (small if i % 2 else big) * math.sin(a)) for i, a in enumerate(turn)]


def tickets():
    plate(ticket_shape(), 0.28, "pink", (0.22, 0.38, 0.44), (90, -20, 0), 0.09)
    plate(ticket_shape(), 0.3, "white", (-0.06, -0.06, -0.12), (90, 8, 0), 0.1)
    plate(star(), 0.22, "red", (-0.42, -0.26, -0.07), (90, 8, 0), 0.06)
    for i in range(4):
        z = 0.46 - i * 0.31
        ball(0.06, "grey", (0.52 + z * 0.14, -0.21, z - 0.18))


def overview():
    for x in (-0.68, 0.68):
        rod(0.6, 1.15, "white", (x, 0.2, 0), (90, 0, 0), 0.1)
        rod(0.42, 0.7, "silver", (x * 0.86, 1.0, 0), (90, 0, 0), 0.08)
        rod(0.67, 0.36, "lemon", (x, -0.46, 0), (90, 0, 0), 0.11)
        rod(0.5, 0.12, "navy", (x, -0.63, 0), (90, 0, 0), 0.04)
        rod(0.4, 0.06, "sky", (x, -0.68, 0), (90, 0, 0), 0.02)
        ball(0.1, "white", (x - 0.15, -0.71, 0.17))
    box((0.5, 0.7, 0.36), "silver", (0, 0.3, 0.02), bevel=0.1)
    rod(0.2, 0.42, "coral", (0, 0.2, 0.32), (90, 0, 0), 0.06)


def notes():
    for i, colour in enumerate(("sky", "pink", "lemon")):
        box((2.2, 2.2, 0.22), colour, (0, 0, -0.5 + i * 0.25), (0, 0, (-14, 9, 0)[i]), 0.06)
    tilt = (0, 62, 35)
    along = Vector((math.sin(math.radians(62)) * math.cos(math.radians(35)), math.sin(math.radians(62)) * math.sin(math.radians(35)), 0.47))
    middle = Vector((0.2, -0.1, 0.92))
    rod(0.21, 1.5, "blue", middle, tilt, 0.03)
    rod(0.215, 0.14, "silver", middle + along * 0.82, tilt, 0.03)
    rod(0.21, 0.26, "coral", middle + along * 1.0, tilt, 0.07)
    rod(0.0, 0.42, "white", middle - along * 0.96, tilt, 0.0, top=0.21)
    rod(0.0, 0.16, "ink", middle - along * 1.1, tilt, 0.0, top=0.082)


def gear(teeth, inner, outer):
    outline, step = [], 360 / teeth
    for i in range(teeth):
        a = step * i
        outline += arc(0, 0, inner, a - step * 0.5, a - step * 0.29, 4) + arc(0, 0, outer, a - step * 0.2, a + step * 0.2, 6)
        outline += arc(0, 0, inner, a + step * 0.29, a + step * 0.5, 4)
    return outline


def settings():
    plate(gear(10, 1.08, 1.4), 0.5, "grey", bevel=0.09)
    rod(0.95, 0.2, "ink", (0, -0.2, 0), (90, 0, 0), 0.04)
    plate(gear(8, 0.6, 0.8), 0.3, "white", (0, -0.36, 0), bevel=0.07)
    rod(0.26, 0.14, "blue", (0, -0.54, 0), (90, 0, 0), 0.05)


def leaf(colour, at, turn, size):
    """One plump leaf, folded a little along its middle."""
    rows, columns, points, faces = 28, 16, [], []
    for side in (1, -1):
        for i in range(rows + 1):
            t = i / rows
            half = 0.62 * math.sin(math.pi * t**0.8) ** 0.8 if 0 < t < 1 else 0
            for j in range(columns + 1):
                u = j / columns * 2 - 1
                fat = 0.16 * math.sin(math.pi * t) ** 0.5 * max(0, 1 - u**4) ** 0.5
                crease = 0.09 * math.exp(-((u / 0.13) ** 2)) * math.sin(math.pi * t) ** 0.5
                bend = 0.2 * u * u * math.sin(math.pi * t) - 0.35 * (t - 0.35) ** 2
                points.append((u * half, t * 2, bend + side * fat - (crease if side > 0 else 0)))
        first = 0 if side > 0 else (rows + 1) * (columns + 1)
        for i in range(rows):
            for j in range(columns):
                a = first + i * (columns + 1) + j
                quad = (a, a + 1, a + columns + 2, a + columns + 1)
                faces.append(quad if side > 0 else quad[::-1])
    mesh = bpy.data.meshes.new("leaf")
    mesh.from_pydata([[c * size for c in p] for p in points], [], faces)
    o = bpy.data.objects.new("leaf", mesh)
    bpy.context.collection.objects.link(o)
    finish(o, colour, at, turn)
    weld = o.modifiers.new("weld", "WELD")
    weld.merge_threshold = 0.002
    smooth = o.modifiers.new("smooth", "SUBSURF")
    smooth.render_levels = 1


def basil():
    leaf("mint", (0, 0, -0.35), (62, 0, 4), 1.02)
    leaf("leaf", (-0.06, -0.12, -0.42), (52, 0, 68), 0.9)
    leaf("forest", (0.08, -0.12, -0.42), (52, 0, -58), 0.9)
    tube([(0.1, -1.35), (0.06, -0.95), (0, -0.4)], 0.095, "forest")


def agents():
    box((2.1, 1.5, 1.75), "white", bevel=0.46)
    box((1.62, 0.2, 1.0), "ink", (0, -0.72, 0.02), bevel=0.09)
    for x in (-0.38, 0.38):
        rod(0.18, 0.12, "sky", (x, -0.84, 0.05), (90, 0, 0), 0.05)
    for x in (-1.1, 1.1):
        rod(0.34, 0.24, "yellow", (x, 0, 0), (0, 90, 0), 0.09)
    rod(0.07, 0.5, "silver", (0, 0, 1.05))
    ball(0.22, "yellow", (0, 0, 1.35))


ICONS = {f.__name__: f for f in (home, toss, music, weather, today, inbox, tickets, overview, notes, settings, basil, agents)}


# --- the tile -----------------------------------------------------------------------------------------------------------


def tile(size, top, bottom):
    """A coloured tile with the corners of a Mac icon, lit from above."""
    big = size * 2
    c = big / 2
    r = c * 0.965
    edge = [math.radians(i) for i in range(360)]
    side = lambda v: c + r * math.copysign(abs(v) ** (2 / 5), v)
    mask = Image.new("L", (big, big))
    ImageDraw.Draw(mask).polygon([(side(math.cos(a)), side(math.sin(a))) for a in edge], fill=255)
    mask = mask.resize((size, size), Image.LANCZOS)
    shade = Image.linear_gradient("L").resize((size, size))
    face = Image.composite(Image.new("RGB", (size, size), bottom), Image.new("RGB", (size, size), top), shade)
    inner = mask.filter(ImageFilter.GaussianBlur(size / 90))
    rim = ImageChops.subtract(mask, ImageChops.offset(inner, 0, round(size / 70)))
    face.paste("#ffffff", mask=rim.point(lambda v: v * 0.6))
    face.putalpha(mask)
    return face


def compose(render, colours):
    o = Image.open(render).convert("RGBA")
    o = o.crop(o.getbbox())
    room = round(RENDER * 0.76)
    scale = min(room / o.width, room / o.height)
    o = o.resize((round(o.width * scale), round(o.height * scale)), Image.LANCZOS)
    at = ((RENDER - o.width) // 2, (RENDER - o.height) // 2)
    icon = tile(RENDER, *colours)
    shadow = Image.new("L", (RENDER, RENDER))
    shadow.paste(o.getchannel("A").point(lambda v: v * 0.42), (at[0], at[1] + 26))
    shade = [int(colours[1][i : i + 2], 16) // 4 for i in (1, 3, 5)]
    shadow = ImageChops.multiply(shadow.filter(ImageFilter.GaussianBlur(20)), icon.getchannel("A"))
    icon.alpha_composite(Image.merge("RGBA", [Image.new("L", shadow.size, v) for v in shade] + [shadow]))
    icon.alpha_composite(o, at)
    return icon.resize((SAVED, SAVED), Image.LANCZOS)


if __name__ == "__main__":
    wanted = sys.argv[1:] or ICONS
    with tempfile.TemporaryDirectory() as scratch:
        for name in wanted:
            studio()
            ICONS[name]()
            picture = Path(scratch) / f"{name}.png"
            shoot(picture)
            compose(picture, TILES[name]).save(OUT / f"{name}.webp", quality=92, method=6)
