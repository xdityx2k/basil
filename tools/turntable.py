"""Draws the record player in Blender: the plinth with its record, and the arm on its own so it can swing.

pip install bpy pillow numpy, then: python tools/turntable.py client/public/player
The label of the record is left out, because that is the cover of what is playing.
"""
import math
import sys

import bpy
from PIL import Image

from studio import DRAFT, add, ball, circle, glow, linear, material, metal, plastic, rounded, slab, stage, tube

# The same measures place the label and the arm in client/src/styles/player.css.
W, H = 4.2, 3.3
CENTRE, RECORD = (-0.5, 0.0), 1.38
PIVOT, REACH = (1.42, 0.98), 2.06
WIDE = 420 if DRAFT else 880


def set_up(transparent):
    stage('#ffffff', '#ffffff')
    s = bpy.context.scene
    # The tile of the icons isn't needed here.
    for ob in [o for o in s.objects if o.type == 'MESH']:
        bpy.data.objects.remove(ob)
    s.cycles.samples = 48 if DRAFT else 140
    s.render.film_transparent = transparent
    s.camera.data.type, s.camera.data.ortho_scale = 'ORTHO', W
    s.camera.location = (0, 0, 6)
    s.render.resolution_x, s.render.resolution_y = WIDE, round(WIDE * H / W)
    return s


def walnut():
    m = material('walnut', Roughness=0.38, Coat_Weight=0.35, Coat_Roughness=0.2)
    t = m.node_tree
    p = t.nodes['Principled BSDF']
    pos, stretch, grain, fine, ramp, mix, bump = (
        t.nodes.new('ShaderNode' + k) for k in ('NewGeometry', 'Mapping', 'TexNoise', 'TexNoise', 'ValToRGB', 'MixRGB', 'Bump')
    )
    stretch.inputs['Scale'].default_value = (0.55, 6.5, 1)
    grain.inputs['Scale'].default_value, grain.inputs['Detail'].default_value, grain.inputs['Distortion'].default_value = 1.5, 7, 1.1
    fine.inputs['Scale'].default_value, fine.inputs['Detail'].default_value = 16, 4
    e = ramp.color_ramp.elements
    e[0].position, e[0].color = 0.3, linear('#4a2a18')
    e[1].position, e[1].color = 0.72, linear('#a4683c')
    e.new(0.5).color = linear('#7a4526')
    mix.blend_type, mix.inputs[0].default_value = 'MULTIPLY', 0.35
    for a, b in (
        (pos.outputs['Position'], stretch.inputs['Vector']),
        (stretch.outputs[0], grain.inputs['Vector']),
        (stretch.outputs[0], fine.inputs['Vector']),
        (grain.outputs[0], ramp.inputs[0]),
        (ramp.outputs[0], mix.inputs[1]),
        (fine.outputs[0], mix.inputs[2]),
        (mix.outputs[0], p.inputs['Base Color']),
        (fine.outputs[0], bump.inputs['Height']),
        (bump.outputs[0], p.inputs['Normal']),
    ):
        t.links.new(a, b)
    bump.inputs['Strength'].default_value = 0.06
    return m


def vinyl():
    """Black and shiny along the grooves, which is what makes the two bright wedges of a real record."""
    m = material('vinyl', Base_Color=linear('#08080a'), Roughness=0.24, Anisotropic=0.95)
    t = m.node_tree
    p = t.nodes['Principled BSDF']
    p.inputs['Specular IOR Level'].default_value = 0.42
    tangent, pos, far, many, wave, songs, gap, both, bump = (
        t.nodes.new('ShaderNode' + k)
        for k in ('Tangent', 'NewGeometry', 'VectorMath', 'Math', 'Math', 'Math', 'Math', 'Math', 'Bump')
    )
    tangent.direction_type, tangent.axis = 'RADIAL', 'Z'
    far.operation, far.inputs[1].default_value = 'DISTANCE', (*CENTRE, 0.2)
    many.operation, many.inputs[1].default_value = 'MULTIPLY', 520
    wave.operation = 'SINE'
    # A smooth ring between the songs.
    songs.operation, songs.inputs[1].default_value = 'PINGPONG', 0.095
    gap.operation, gap.inputs[1].default_value = 'GREATER_THAN', 0.008
    both.operation = 'MULTIPLY'
    for a, b in (
        (tangent.outputs[0], p.inputs['Tangent']),
        (pos.outputs['Position'], far.inputs[0]),
        (far.outputs['Value'], many.inputs[0]),
        (many.outputs[0], wave.inputs[0]),
        (far.outputs['Value'], songs.inputs[0]),
        (songs.outputs[0], gap.inputs[0]),
        (wave.outputs[0], both.inputs[0]),
        (gap.outputs[0], both.inputs[1]),
        (both.outputs[0], bump.inputs['Height']),
        (bump.outputs[0], p.inputs['Normal']),
    ):
        t.links.new(a, b)
    bump.inputs['Strength'].default_value, bump.inputs['Distance'].default_value = 0.22, 0.01
    return m


def base():
    steel, dark = metal('#d9dbe0', 0.22), plastic('#1b1b1e', 0.4)
    spun = metal('#d6d8dd', 0.26, spun=True)
    slab(rounded(W, H, 0.27), walnut(), z=-0.4, thick=0.4, edge=0.05)
    # A lip under the platter, the platter with its dots, and the record.
    slab(circle(RECORD + 0.14, n=160), dark, z=0, thick=0.03, edge=0.01, at=CENTRE)
    slab(circle(RECORD + 0.1, n=160), spun, z=0.02, thick=0.14, edge=0.02, at=CENTRE)
    for i in range(72):
        a = 2 * math.pi * i / 72
        ball(0.011, dark, (CENTRE[0] + (RECORD + 0.065) * math.cos(a), CENTRE[1] + (RECORD + 0.065) * math.sin(a), 0.16))
    slab(circle(RECORD, n=200), vinyl(), z=0.16, thick=0.04, edge=0.012, at=CENTRE)
    # What the arm stands on, and where it rests.
    slab(circle(0.3), metal('#c9ccd2', 0.3, spun=True), z=0, thick=0.1, edge=0.03, at=PIVOT)
    slab(circle(0.19), dark, z=0.1, thick=0.1, edge=0.02, at=PIVOT)
    slab(rounded(0.2, 0.1, 0.04), dark, z=0, thick=0.2, edge=0.02, at=(PIVOT[0], -0.42))
    # Start, two speeds, and a small light.
    slab(circle(0.2), metal('#c3c6cc', 0.32), z=0, thick=0.05, edge=0.02, at=(-1.72, -1.26))
    slab(circle(0.165), spun, z=0.03, thick=0.07, edge=0.025, at=(-1.72, -1.26))
    for x in (0.98, 1.2):
        slab(circle(0.07), steel, z=0, thick=0.07, edge=0.02, at=(x, -1.36))
    ball(0.028, glow('#66ff9a', 3), (1.42, -1.36, 0.01))
    slab(rounded(0.12, 0.62, 0.05), dark, z=0, thick=0.02, edge=0.008, at=(1.86, -0.9))
    slab(rounded(0.2, 0.1, 0.03), steel, z=0.02, thick=0.08, edge=0.02, at=(1.86, -0.86))


def arm():
    """Straight down from the pivot, as it rests."""
    chrome, dark = metal('#eceef2', 0.12), plastic('#202024', 0.35)
    x, y = PIVOT
    z = 0.36
    bend = y - REACH + 0.5
    tube([(x, y + 0.36, z), (x, bend, z), (x - 0.05, bend - 0.14, z - 0.01)], 0.032, chrome)
    slab(circle(0.12), metal('#dfe2e7', 0.2, spun=True), z=z - 0.08, thick=0.2, edge=0.04, at=(x, y))
    # The weight that balances it.
    bpy.ops.mesh.primitive_cylinder_add(radius=0.115, depth=0.27, vertices=96)
    weight = add(bpy.context.object, metal('#aeb2ba', 0.25), (x, y + 0.42, z), (90, 0, 0))
    bevel = weight.modifiers.new('soft', 'BEVEL')
    bevel.width, bevel.segments = 0.025, 4
    # The head, turned a little inwards, with its finger lift.
    slab(rounded(0.17, 0.42, 0.045), dark, z=z - 0.1, thick=0.1, edge=0.02, turn=(0, 0, -14), at=(x - 0.1, bend - 0.31))
    slab(rounded(0.11, 0.2, 0.02), metal('#e6e8ec', 0.2), z=z - 0.01, thick=0.03, edge=0.01, turn=(0, 0, -14), at=(x - 0.1, bend - 0.29))
    tube([(x - 0.02, bend - 0.38, z), (x + 0.09, bend - 0.41, z + 0.03)], 0.014, chrome)
    # Only its shadow on the record and the wood shows, not what it falls on.
    bpy.ops.mesh.primitive_plane_add(size=9, location=(0, 0, 0.12))
    bpy.context.object.is_shadow_catcher = True


def draw(out, name, build, transparent):
    s = set_up(transparent)
    build()
    s.render.image_settings.file_format = 'PNG'
    s.render.filepath = f'/tmp/player-{name}.png'
    bpy.ops.render.render(write_still=True)
    im = Image.open(s.render.filepath).convert('RGBA')
    im.save(f'{out}/{name}.webp', quality=88, method=6)


if __name__ == '__main__':
    out = sys.argv[1]
    draw(out, 'base', base, True)
    draw(out, 'arm', arm, True)
