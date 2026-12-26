"""Models Basil's dock icons in Blender, in Tal's black and cream style, and saves them to client/public/icons.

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
BLACK, CREAM = "black", "cream"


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
    world.node_tree.nodes["Background"].inputs[0].default_value = (1, 0.985, 0.96, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.42
    material(BLACK, (0.013, 0.013, 0.014), 0.36)
    material(CREAM, (0.87, 0.835, 0.765), 0.46)
    light((-4.2, -3.4, 6.2), 4.5, 560)
    light((5, -3, 2.4), 3, 130)
    light((1, 5, 5), 4, 260)


def material(name, colour, roughness):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    shader = m.node_tree.nodes["Principled BSDF"]
    shader.inputs["Base Color"].default_value = (*colour, 1)
    shader.inputs["Roughness"].default_value = roughness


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


def today():
    lean = -12
    box((2.5, 0.34, 2.3), BLACK, (0, 0.1, 0), (lean, 0, 0), 0.15)
    box((2.2, 0.16, 1.74), CREAM, (0, -0.14, -0.13), (lean, 0, 0), 0.07)
    for x in (-0.62, 0.62):
        ring(0.2, 0.062, CREAM, (x, 0.29, 1.12), (0, 90, 0))
    rod(0.33, 0.12, BLACK, (0, -0.27, -0.16), (90 + lean, 0, 0))
    for i in range(8):
        a = math.radians(i * 45)
        x, z = 0.57 * math.cos(a), 0.57 * math.sin(a)
        box((0.2, 0.1, 0.095), BLACK, (x, -0.27 + z * 0.21, -0.16 + z), (lean, -i * 45, 0), 0.045)


def inbox():
    box((2.7, 1.9, 0.2), BLACK, (0, 0, -0.75), bevel=0.09)
    for x in (-1.27, 1.27):
        box((0.18, 1.9, 0.8), BLACK, (x, 0, -0.45), bevel=0.08)
    box((2.7, 0.18, 0.8), BLACK, (0, 0.86, -0.45), bevel=0.08)
    box((2.7, 0.18, 0.46), BLACK, (0, -0.86, -0.6), bevel=0.08)
    box((2.1, 0.22, 1.5), CREAM, (0, 0.08, 0.35), (-10, 0, 0), 0.09)
    tube([(-0.9, 0.52), (0, -0.12), (0.9, 0.52)], 0.05, BLACK, (0, -0.05, 0.42), (80, 0, 0))


def projects():
    back = [*arc(-1.17, -0.8, 0.13, 180, 270), *arc(1.17, -0.8, 0.13, 270, 360), *arc(1.17, 0.62, 0.13, 0, 90)]
    back += [(0.02, 0.75), (-0.2, 1.0), *arc(-1.17, 0.87, 0.13, 90, 180)]
    plate(back, 0.24, BLACK, (0, 0.34, 0), bevel=0.07)
    box((2.1, 0.12, 1.6), CREAM, (0.02, 0.12, 0.22), (0, -3, 0), 0.05)
    box((2.1, 0.12, 1.5), CREAM, (0, -0.06, 0.1), bevel=0.05)
    box((2.66, 0.24, 1.5), BLACK, (0, -0.42, -0.2), (17, 0, 0), 0.11)
    box((0.62, 0.1, 0.17), CREAM, (-0.72, -0.71, 0.1), (17, 0, 0), 0.05)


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
    plate(ticket_shape(), 0.26, CREAM, (0.2, 0.36, 0.42), (90, -20, 0), 0.08)
    plate(ticket_shape(), 0.28, BLACK, (-0.06, -0.06, -0.12), (90, 8, 0), 0.09)
    plate(star(), 0.2, CREAM, (-0.42, -0.24, -0.07), (90, 8, 0), 0.05)
    for i in range(4):
        z = 0.46 - i * 0.31
        ball(0.055, CREAM, (0.52 + z * 0.14, -0.2, z - 0.18))


def reviews():
    bubble = [*arc(0.86, 0.5, 0.5, 0, 90), *arc(-0.86, 0.5, 0.5, 90, 180), *arc(-0.86, -0.36, 0.5, 180, 262)]
    bubble += [(-0.8, -1.2), (-0.74, -1.24), (-0.05, -0.86), *arc(0.86, -0.36, 0.5, 270, 360)]
    plate(bubble, 0.62, BLACK, bevel=0.2)
    tube([(-0.55, 0.08), (-0.13, -0.32), (0.62, 0.46)], 0.135, CREAM, (0, -0.33, 0))


def overview():
    for x in (-0.68, 0.68):
        rod(0.6, 1.15, BLACK, (x, 0.2, 0), (90, 0, 0), 0.1)
        rod(0.42, 0.7, BLACK, (x * 0.86, 1.0, 0), (90, 0, 0), 0.08)
        rod(0.66, 0.34, CREAM, (x, -0.46, 0), (90, 0, 0), 0.1)
        rod(0.47, 0.1, BLACK, (x, -0.63, 0), (90, 0, 0), 0.03)
        ball(0.085, CREAM, (x - 0.16, -0.68, 0.18))
    box((0.5, 0.7, 0.36), BLACK, (0, 0.3, 0.02), bevel=0.1)
    rod(0.19, 0.42, CREAM, (0, 0.2, 0.32), (90, 0, 0), 0.06)


def notes():
    box((2.3, 2.3, 0.3), BLACK, (0, 0, -0.55), bevel=0.1)
    for i in range(3):
        box((2.02, 2.02, 0.17), CREAM, (0, 0, -0.3 + i * 0.18), (0, 0, (-3, 2, 0)[i]), 0.045)
    tilt = (0, 62, 35)
    along = Vector((math.sin(math.radians(62)) * math.cos(math.radians(35)), math.sin(math.radians(62)) * math.sin(math.radians(35)), 0.47))
    middle = Vector((0.2, -0.1, 0.92))
    rod(0.2, 1.5, BLACK, middle, tilt, 0.03)
    rod(0.2, 0.26, CREAM, middle + along * 0.9, tilt, 0.06)
    rod(0.0, 0.42, CREAM, middle - along * 0.96, tilt, 0.0, top=0.2)
    rod(0.0, 0.16, BLACK, middle - along * 1.1, tilt, 0.0, top=0.078)


def settings():
    teeth, outline = 8, []
    for i in range(teeth):
        a = 360 / teeth * i
        outline += arc(0, 0, 0.98, a - 22.5, a - 13, 4) + arc(0, 0, 1.36, a - 9.5, a + 9.5, 6) + arc(0, 0, 0.98, a + 13, a + 22.5, 4)
    plate(outline, 0.62, BLACK, bevel=0.1)
    ring(0.52, 0.17, CREAM, (0, -0.28, 0), (90, 0, 0))
    rod(0.4, 0.1, BLACK, (0, -0.3, 0), (90, 0, 0), 0.03)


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
    leaf(CREAM, (0, 0, -0.35), (62, 0, 4), 1.02)
    leaf(BLACK, (-0.06, -0.12, -0.42), (52, 0, 68), 0.9)
    leaf(BLACK, (0.08, -0.12, -0.42), (52, 0, -58), 0.9)
    tube([(0.1, -1.35), (0.06, -0.95), (0, -0.4)], 0.095, BLACK)


def agents():
    box((2.1, 1.5, 1.75), BLACK, bevel=0.46)
    box((1.62, 0.2, 1.0), CREAM, (0, -0.72, 0.02), bevel=0.09)
    for x in (-0.38, 0.38):
        rod(0.17, 0.12, BLACK, (x, -0.84, 0.05), (90, 0, 0), 0.05)
    for x in (-1.1, 1.1):
        rod(0.34, 0.24, CREAM, (x, 0, 0), (0, 90, 0), 0.09)
    rod(0.06, 0.5, BLACK, (0, 0, 1.05))
    ball(0.2, CREAM, (0, 0, 1.35))


ICONS = {f.__name__: f for f in (today, inbox, projects, tickets, reviews, overview, notes, settings, basil, agents)}


# --- the tile -----------------------------------------------------------------------------------------------------------


def tile(size):
    """A cream tile with the corners of a Mac icon, lit from above."""
    big = size * 2
    c = big / 2
    r = c * 0.965
    edge = [math.radians(i) for i in range(360)]
    side = lambda v: c + r * math.copysign(abs(v) ** (2 / 5), v)
    mask = Image.new("L", (big, big))
    ImageDraw.Draw(mask).polygon([(side(math.cos(a)), side(math.sin(a))) for a in edge], fill=255)
    mask = mask.resize((size, size), Image.LANCZOS)
    shade = Image.linear_gradient("L").resize((size, size))
    face = Image.composite(Image.new("RGB", (size, size), "#e3ddd0"), Image.new("RGB", (size, size), "#fdfbf6"), shade)
    inner = mask.filter(ImageFilter.GaussianBlur(size / 90))
    rim = ImageChops.subtract(mask, ImageChops.offset(inner, 0, round(size / 70)))
    face.paste("#ffffff", mask=rim)
    face.putalpha(mask)
    return face


def compose(render):
    o = Image.open(render).convert("RGBA")
    o = o.crop(o.getbbox())
    room = round(RENDER * 0.76)
    scale = min(room / o.width, room / o.height)
    o = o.resize((round(o.width * scale), round(o.height * scale)), Image.LANCZOS)
    at = ((RENDER - o.width) // 2, (RENDER - o.height) // 2)
    icon = tile(RENDER)
    shadow = Image.new("L", (RENDER, RENDER))
    shadow.paste(o.getchannel("A").point(lambda v: v * 0.42), (at[0], at[1] + 26))
    shadow = ImageChops.multiply(shadow.filter(ImageFilter.GaussianBlur(20)), icon.getchannel("A"))
    icon.alpha_composite(Image.merge("RGBA", [Image.new("L", shadow.size, v) for v in (52, 44, 30)] + [shadow]))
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
            compose(picture).save(OUT / f"{name}.webp", quality=92, method=6)
