// Draws a pet with its coat. The skin is drawn once, and then again and again a little further out. A fur texture says where in each
// of those layers there is a hair, and that is all the fur there is: it bends because the layers move apart.
import type { Body, Model } from './body.ts';
import { VIEW } from './view.ts';

const HANDS = 5;

const VERTEX = `#version 300 es
layout(location=0) in vec3 at; layout(location=1) in float what; layout(location=2) in vec3 normal; layout(location=3) in vec3 lies;
layout(location=4) in float hair; layout(location=5) in vec4 colour; layout(location=6) in uvec4 bones; layout(location=7) in vec4 weights;
uniform vec4 bone[66]; uniform vec3 flow[22]; uniform vec4 hand[${HANDS}]; uniform vec2 stroke[${HANDS}];
uniform vec2 turn; uniform vec4 frame; uniform float layers, fat, breath, tongue; uniform vec2 tilt;
out vec3 root, facing, strand, paint; out float t, shade, deep; flat out int kind; out vec3 local;
vec3 whole(uint b, vec4 v) { int i = int(b) * 3; return vec3(dot(bone[i], v), dot(bone[i + 1], v), dot(bone[i + 2], v)); }
void main() {
  kind = int(what + .5);
  t = kind == 0 ? float(gl_InstanceID) / layers : 0.;
  // Places are stored as whole numbers: 8192 to a unit, and a thousandth of a unit for hair.
  vec4 rest = vec4(at * (32767. / 8192.), 1); float reach = hair * .255;
  if (kind == 4) rest.xyz += lies * reach * (1. - tongue);
  vec3 p = vec3(0), n = vec3(0), l = vec3(0), blown = vec3(0);
  float body = 0.;
  for (int i = 0; i < 4; i++) {
    float w = weights[i];
    if (w == 0.) continue;
    p += w * whole(bones[i], rest); n += w * whole(bones[i], vec4(normal, 0)); l += w * whole(bones[i], vec4(lies, 0));
    blown += w * flow[bones[i]];
    body += bones[i] == 0u ? w : 0.;
  }
  n = normalize(n);
  p += n * (body * (fat + breath * .006));
  if (kind == 0) {
    // A hair rises from the skin, lies down along it, and gives way to air, weight and hands.
    vec3 lie = l * (.35 * t + .6 * t * t) + n * (.62 * t - .34 * t * t);
    vec3 blow = blown - n * min(dot(blown, n), 0.);
    lie += blow * t * t * .8 - vec3(0, 0, .12 * t * t);
    vec2 seen = vec2(turn.x * p.x - turn.y * p.y, p.z);
    for (int i = 0; i < ${HANDS}; i++) {
      float near = hand[i].z * smoothstep(hand[i].w, 0., distance(seen, hand[i].xy));
      vec3 way = vec3(turn.x * stroke[i].x, -turn.y * stroke[i].x, stroke[i].y);
      lie = mix(lie, lie * .45 + way * (.35 * t + .5 * t * t), near);
    }
    strand = lie + l * .1;
    p += lie * reach;
  } else strand = n;
  vec3 v = vec3(turn.x * p.x - turn.y * p.y, turn.y * p.x + turn.x * p.y, p.z);
  facing = vec3(turn.x * n.x - turn.y * n.y, turn.y * n.x + turn.x * n.y, n.z);
  strand = vec3(turn.x * strand.x - turn.y * strand.y, turn.y * strand.x + turn.x * strand.y, strand.z);
  gl_Position = vec4((v.x - frame.x) * frame.z, (v.z * tilt.y + v.y * tilt.x - frame.y) * frame.w, (v.y * tilt.y - v.z * tilt.x) * .3, 1);
  deep = smoothstep(.012, .06, reach); root = rest.xyz; paint = colour.rgb * colour.rgb; shade = colour.a; local = lies;
}`;

const FRAGMENT = `#version 300 es
precision highp float; precision mediump sampler3D;
in vec3 root, facing, strand, paint; in float t, shade, deep; flat in int kind; in vec3 local;
uniform sampler3D fuzz; uniform float dense, lid, lit; uniform vec2 pupil; uniform vec3 tint, cover;
out vec4 result;
const vec3 KEY = normalize(vec3(.42, -.68, .60)), RIM = normalize(vec3(-.62, .45, .56)), HALF = normalize(KEY - vec3(0, 1, 0));
void main() {
  vec3 n = normalize(facing), c = paint; float alpha = 1., gloss = 0.;
  if (kind == 0) {
    // Fine hairs, that gather in locks where the coat is long.
    vec2 f = texture(fuzz, root * dense * mix(1.9, 1.35, deep)).rg;
    vec2 lock = texture(fuzz, root * dense * .42).rg;
    // Hairs are thinner towards their ends, and some are longer than others.
    alpha = t == 0. ? 1. : smoothstep(0., .24, f.r * mix(1., .62 + .62 * lock.r, deep) - t * .92);
    if (alpha < .1) discard;
    c *= mix(1., .80 + .30 * f.g + .16 * lock.g, .35 + .65 * deep) * mix(mix(.88, .46, deep), mix(1.05, 1.2, deep), t);
    // Light runs along a hair twice: white off its surface, and a little lower in its own colour.
    vec3 s = normalize(strand);
    float a = dot(normalize(s + n * .12), HALF), b = dot(normalize(s - n * .16), HALF);
    gloss = .10 * pow(max(0., 1. - a * a), 40.) * t;
    c += c * .42 * pow(max(0., 1. - b * b), 9.) * t * (.6 + .8 * f.g);
  } else if (kind == 1) {
    // The eye: a dark rim, a coloured ring, the pupil, and a lid that closes over it.
    vec3 e = normalize(local); float r = length(e.yz);
    vec3 ring = c * mix(1.5, .55, smoothstep(.15, .72, r)) * (.86 + .28 * sin(atan(e.z, e.y) * 26.));
    c = mix(ring, vec3(.012, .008, .007), smoothstep(.66, .78, r));
    c = mix(vec3(.004), c, smoothstep(.86, 1.06, length(e.yz / (pupil * .78))));
    float edge = mix(.70, -.62, lid) - e.y * e.y * .25;
    float closed = smoothstep(edge - .05, edge + .05, e.z);
    // The lid has the colour of the coat, and a dark edge where it meets the other one.
    c = mix(c, mix(cover * .8, vec3(.02, .012, .01), smoothstep(.16, .02, e.z - edge)), closed);
    gloss = (1. - closed) * (1.3 * pow(max(0., dot(n, HALF)), 260.) + .12 * pow(max(0., dot(n, normalize(vec3(-.4, -.8, .5)))), 40.));
    n = mix(n, normalize(n + KEY), .4);
  } else if (kind == 3) alpha = .5;
  else gloss = .5 * pow(max(0., dot(n, HALF)), 34.);
  float sun = max(0., (dot(n, KEY) + .34) / 1.34), back = max(0., dot(n, RIM));
  vec3 light = vec3(1., .955, .89) * sun * 1.42 + vec3(.90, .95, 1.) * (.36 + .20 * n.z) + vec3(.88, .94, 1.) * back * (.35 + .75 * t);
  c = (c * light * mix(.34, 1., shade) + gloss) * lit * tint;
  c = c / (1. + max(0., max(c.r, max(c.g, c.b)) - .8));
  result = vec4(pow(c, vec3(1. / 2.2)) * alpha, alpha);
}`;

/** The fur texture: a small block of space full of hairs, seen from their ends. It repeats on every side. */
function fuzz(size = 64, cells = 16) {
  const out = new Uint8Array(size ** 3 * 2);
  const hairs = Float32Array.from({ length: cells ** 3 * 5 }, Math.random);
  const every = cells / size;
  const RADIUS = 0.66;
  for (let i = 0, z = 0; z < size; z++)
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++, i += 2) {
        const [px, py, pz] = [(x + 0.5) * every, (y + 0.5) * every, (z + 0.5) * every];
        let [best, colour] = [0, 0];
        // Only the eight nearest cells can reach this place.
        for (let k = 0; k < 8; k++) {
          const [cx, cy, cz] = [Math.round(px) - (k & 1), Math.round(py) - ((k >> 1) & 1), Math.round(pz) - (k >> 2)];
          const n = (((cz + cells) % cells) * cells + ((cy + cells) % cells)) * cells + ((cx + cells) % cells);
          const at = n * 5;
          const d =
            (px - cx - 0.2 - hairs[at]! * 0.6) ** 2 +
            (py - cy - 0.2 - hairs[at + 1]! * 0.6) ** 2 +
            (pz - cz - 0.2 - hairs[at + 2]! * 0.6) ** 2;
          const v = (0.42 + 0.58 * hairs[at + 3]!) * (1 - d / RADIUS ** 2);
          if (v > best) [best, colour] = [v, hairs[at + 4]!];
        }
        out[i] = best * 255;
        out[i + 1] = colour * 255;
      }
  return { size, data: out };
}

function program(gl: WebGL2RenderingContext) {
  const p = gl.createProgram();
  const shaders = (
    [
      [gl.VERTEX_SHADER, VERTEX],
      [gl.FRAGMENT_SHADER, FRAGMENT],
    ] as const
  ).map(([type, text]) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, text);
    gl.compileShader(s);
    gl.attachShader(p, s);
    return s;
  });
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS))
    throw new Error(shaders.map((s) => gl.getShaderInfoLog(s)).join() + gl.getProgramInfoLog(p));
  return p;
}

/** A hand on the coat: where it is, which way it strokes, and how much of that is still left. */
export interface Hand {
  x: number;
  y: number;
  dx: number;
  dy: number;
  left: number;
}

export class Painter {
  readonly #gl: WebGL2RenderingContext;
  readonly #at = new Map<string, WebGLUniformLocation | null>();
  readonly #program: WebGLProgram;
  readonly #model: Model;

  constructor(canvas: OffscreenCanvas | HTMLCanvasElement, model: Model, points: Uint8Array, corners: Uint8Array) {
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' }) as WebGL2RenderingContext | null;
    if (!gl) throw new Error('No WebGL');
    this.#gl = gl;
    this.#model = model;
    this.#program = program(gl);
    gl.useProgram(this.#program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, corners, gl.STATIC_DRAW);
    // One point is 28 bytes, laid out by tools/pets.py.
    const SIZE = 28;
    const floats = (place: number, n: number, type: number, offset: number, normal = true) => {
      gl.enableVertexAttribArray(place);
      gl.vertexAttribPointer(place, n, type, normal, SIZE, offset);
    };
    floats(0, 3, gl.SHORT, 0);
    floats(1, 1, gl.SHORT, 6, false);
    floats(2, 3, gl.BYTE, 8);
    floats(3, 3, gl.BYTE, 12);
    floats(4, 1, gl.UNSIGNED_BYTE, 15);
    floats(5, 4, gl.UNSIGNED_BYTE, 16);
    gl.enableVertexAttribArray(6);
    gl.vertexAttribIPointer(6, 4, gl.UNSIGNED_BYTE, SIZE, 20);
    floats(7, 4, gl.UNSIGNED_BYTE, 24);
    const { size, data } = fuzz();
    gl.bindTexture(gl.TEXTURE_3D, gl.createTexture());
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RG8, size, size, size, 0, gl.RG, gl.UNSIGNED_BYTE, data);
    for (const edge of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, edge, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }
  #uniform(name: string) {
    if (!this.#at.has(name)) this.#at.set(name, this.#gl.getUniformLocation(this.#program, name));
    return this.#at.get(name)!;
  }

  /** `light` is how bright it is where the pet stands, and `tint` the colour of that light. */
  draw(body: Body, hands: Hand[], light: number, tint: readonly [number, number, number]) {
    const gl = this.#gl;
    const { width, height } = gl.canvas;
    const scale = width / VIEW.wide;
    const u = (name: string) => this.#uniform(name);
    gl.viewport(0, 0, width, height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform4fv(u('bone'), body.bones);
    gl.uniform3fv(u('flow'), body.flow);
    gl.uniform2f(u('turn'), Math.cos(body.turn), Math.sin(body.turn));
    gl.uniform2f(u('tilt'), Math.sin(0.1), Math.cos(0.1));
    gl.uniform4f(u('frame'), VIEW.middle, VIEW.high / 2 - VIEW.ground, 2 / VIEW.wide, 2 / VIEW.high);
    const layers = Math.round(Math.min(34, 12 + scale / 14));
    gl.uniform1f(u('layers'), layers);
    // Hairs never get thinner than the screen can show.
    gl.uniform1f(u('dense'), Math.min(6.4, Math.max(1.8, scale / 40)));
    gl.uniform1f(u('fat'), body.fat);
    gl.uniform1f(u('breath'), body.breath);
    gl.uniform1f(u('lid'), body.lid);
    gl.uniform1f(u('tongue'), body.tongue);
    gl.uniform1f(u('lit'), light);
    gl.uniform3f(u('tint'), ...tint);
    gl.uniform2f(u('pupil'), ...this.#model.pupil);
    gl.uniform3f(u('cover'), ...this.#model.lid);
    const [where, ways] = [new Float32Array(HANDS * 4), new Float32Array(HANDS * 2)];
    hands.slice(-HANDS).forEach((h, i) => {
      where.set([h.x, h.y, h.left, 0.3], i * 4);
      ways.set([h.dx, h.dy], i * 2);
    });
    gl.uniform4fv(u('hand'), where);
    gl.uniform2fv(u('stroke'), ways);
    const { fur, triangles } = this.#model;
    gl.drawElements(gl.TRIANGLES, triangles - fur, gl.UNSIGNED_SHORT, fur * 2);
    gl.drawElementsInstanced(gl.TRIANGLES, fur, gl.UNSIGNED_SHORT, 0, layers);
  }
}
