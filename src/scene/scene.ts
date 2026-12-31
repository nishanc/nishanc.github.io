// Draws the tiles with plain WebGL2: one shader pair and one draw call per frame.
// All 2400 tiles are the same objects in every chapter; the vertex shader moves them from
// their place in shape A to their place in shape B.
import type { RGB, Shades } from '../colour.ts';
import { INTRO, N, STRIDE, TAN, createShapes, hash, lerp, smooth, type Shapes, type Vec3, type View } from './shapes.ts';

const VS = `#version 300 es
precision highp float;
in vec2 q, st; // corner; random seed and photo number
in vec3 p0; in vec2 r0, s0; in vec3 p1; in vec2 r1, s1; // place, turn, size+light in shapes A and B
uniform mat4 VP; uniform vec2 shift, ptr; uniform float T, chaos, aspect, ptrAmt, born;
out vec2 uv; out float lum, dep; flat out float tile;
const float PI = 3.14159265;
vec3 h3(float n){ return fract(sin(vec3(n, n + 1.7, n + 3.1) * vec3(91.3, 47.9, 73.7)) * 43758.5) - .5; }
void main(){
  float d = st.x * .4, t = smoothstep(0., 1., clamp((T - d) / .6, 0., 1.)), arc = sin(t * PI) * chaos;
  vec3 h = h3(st.x * 100.);
  vec3 p = mix(p0, p1, t) + arc * h * vec3(7., 5., 7.);
  vec2 r = mix(r0, r1, t) + arc * h.xy * 7.;
  float s = mix(s0.x, s1.x, t);
  lum = mix(s0.y, s1.y, t);
  // first load: every tile starts somewhere else, turned, and spirals home
  float in1 = clamp((born - st.x * .45) / .55, 0., 1.), away = pow(1. - in1, 3.);
  vec3 off = h * vec3(26., 17., 15.); float sw = away * 1.6, cs = cos(sw), sn = sin(sw);
  p += away * vec3(off.x * cs - off.y * sn, off.x * sn + off.y * cs, off.z); r += away * h.yz * 11.;
  s = mix(max(s, .085), s, 1. - away);
  vec4 c = VP * vec4(p, 1.); c.xy += shift * c.w;
  vec2 e = (c.xy / c.w - ptr) * vec2(aspect, 1.);
  float near = exp(-dot(e, e) * 34.) * ptrAmt;
  s *= 1. + near * 1.7; lum = min(lum + near * .42 * step(lum, 1.), 1.98);
  vec3 v = vec3(q * s, 0.);
  float cp = cos(r.y), sp = sin(r.y), cy = cos(r.x), sy = sin(r.x);
  v = vec3(v.x, v.y * cp, v.y * sp); v = vec3(v.x * cy + v.z * sy, v.y, -v.x * sy + v.z * cy);
  gl_Position = VP * vec4(p + v, 1.); gl_Position.xy += shift * gl_Position.w;
  gl_Position.z -= near * .12 * gl_Position.w;
  dep = gl_Position.w; uv = q + .5; tile = st.y;
}`;
const GROUND = `
uniform vec3 cBg, cAcc; uniform vec2 res; uniform float glow;
float n2(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 ground(){ vec2 u = gl_FragCoord.xy / res;
  float a = exp(-(pow((u.x - 1.06) * 2.3, 2.) + pow((u.y - .84) * 3.0, 2.)) * 2.2);
  float b = exp(-(pow((u.x + .05) * 2.9, 2.) + pow((u.y - .12) * 4.6, 2.)) * 2.2);
  return cBg * (1. - .35 * abs(u.y - .55)) + cAcc * (a * .34 + b * .20) * glow + (n2(gl_FragCoord.xy) - .5) / 200.; }`;
const FS = `#version 300 es
precision highp float; precision highp sampler2D;
in vec2 uv; in float lum, dep; flat in float tile; out vec4 o;
uniform sampler2D atlas; uniform vec3 c0, c1, c2; uniform vec2 fog;
${GROUND}
void main(){
  vec2 g = vec2(mod(tile, 8.), floor(tile / 8.)), u = vec2(uv.x, 1. - uv.y) * .94 + .03;
  float a = texture(atlas, (g + u) / vec2(8., 6.)).r, v = min(lum, 1.);
  float l = clamp(v * (.5 + .8 * a), 0., 1.);
  vec3 c = l < .5 ? mix(c0, c1, l * 2.) : mix(c1, c2, l * 2. - 1.);
  if (lum > 1.) c = mix(c, cAcc * (.55 + .7 * a), clamp((lum - 1.) * 1.1, 0., 1.));
  o = vec4(mix(c, ground(), smoothstep(fog.x, fog.y, dep)), 1.);
}`;
const VSB = `#version 300 es
in vec2 q; void main(){ gl_Position = vec4(q * 2., .9999, 1.); }`;
const FSB = `#version 300 es
precision highp float; out vec4 o; ${GROUND} void main(){ o = vec4(ground(), 1.); }`;

export interface Frame {
  a: number; b: number; t: number;      // `t` of the way from chapter a to chapter b
  steps: number[];                      // step inside each chapter
  colours: Shades;
  pointer: [number, number]; reach: number; // where the pointer is, and how strongly tiles react to it
  tilt: number[];
  chaos: number;                        // 0 = tiles move straight, 1 = they scatter on the way
  born: number;                         // 0 = scattered, 1 = assembled
}

const image = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(`Could not load ${src}`)); i.src = src; });

export async function createScene(canvas: HTMLCanvasElement, atlasSrc: string) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return null;

  /* ---------- shaders: compile while the tile photos load, without holding up the page ---------- */
  const start = (vs: string, fs: string) => {
    const p = gl.createProgram();
    for (const [type, code] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) { const s = gl.createShader(type)!; gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(p, s); }
    gl.linkProgram(p);
    return p;
  };
  const P = start(VS, FS), B = start(VSB, FSB), wait = gl.getExtension('KHR_parallel_shader_compile');
  const photos = await image(atlasSrc);
  if (wait) while (![P, B].every(p => gl.getProgramParameter(p, wait.COMPLETION_STATUS_KHR))) await new Promise(r => setTimeout(r, 16));
  for (const p of [P, B]) if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || gl.getAttachedShaders(p)!.map(s => gl.getShaderInfoLog(s)).join('\n') || 'shader failed');

  const locations = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>([[P, new Map()], [B, new Map()]]);
  const U = (p: WebGLProgram, name: string) => { const m = locations.get(p)!; if (!m.has(name)) m.set(name, gl.getUniformLocation(p, name)); return m.get(name)!; };

  /* ---------- tile photos ---------- */
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, photos);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 4); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);

  /* ---------- geometry: a shape's data is made the first time it is needed ---------- */
  const buffer = (data: Float32Array<ArrayBuffer>) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); return b; };
  const attribute = (p: WebGLProgram, name: string, size: number, stride: number, offset: number, divisor: number) => { const l = gl.getAttribLocation(p, name); if (l < 0) return; gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, stride * 4, offset * 4); gl.vertexAttribDivisor(l, divisor); };
  const quad = buffer(new Float32Array([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5]));
  const fixed = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) fixed.set([hash(i), Math.floor(hash(i + 999) * 48)], i * 2);
  const seeds = buffer(fixed);
  const backdrop = gl.createVertexArray();
  gl.bindVertexArray(backdrop); gl.bindBuffer(gl.ARRAY_BUFFER, quad); attribute(B, 'q', 2, 2, 0, 0);

  let shapes!: Shapes, narrow: boolean | null = null, aspect = 1, width = 0, height = 0;
  let buffers: WebGLBuffer[] = [], pairs = new Map<number, WebGLVertexArrayObject>();
  const pair = (a: number, b: number) => {
    const key = a * 16 + b, known = pairs.get(key);
    if (known) return known;
    for (const i of [a, b]) buffers[i] ??= buffer(shapes.build[i]());
    const v = gl.createVertexArray();
    gl.bindVertexArray(v);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad); attribute(P, 'q', 2, 2, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, seeds); attribute(P, 'st', 2, 2, 0, 1);
    [a, b].forEach((i, k) => { gl.bindBuffer(gl.ARRAY_BUFFER, buffers[i]); attribute(P, `p${k}`, 3, STRIDE, 0, 1); attribute(P, `r${k}`, 2, STRIDE, 3, 1); attribute(P, `s${k}`, 2, STRIDE, 5, 1); });
    pairs.set(key, v);
    return v;
  };
  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (w === width && h === height) return;
    width = w; height = h; aspect = w / h;
    const ratio = Math.min(devicePixelRatio || 1, w < 760 ? 1.75 : 2);
    canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
    if (aspect < 0.85 !== narrow) {
      narrow = aspect < 0.85; shapes = createShapes(narrow);
      pairs.forEach(v => gl.deleteVertexArray(v)); buffers.forEach(b => gl.deleteBuffer(b)); pairs = new Map(); buffers = [];
    }
  };
  resize();

  /* ---------- drawing ---------- */
  let VP = new Float32Array(16), offset: [number, number] = [0, 0];
  const look = (c: View) => { // yaw turns right, pitch looks down
    const f = 1 / TAN, n = 0.1, r = 160, cy = Math.cos(c.yaw), sy = Math.sin(c.yaw), cp = Math.cos(c.pitch), sp = Math.sin(c.pitch), [x, y, z] = c.p;
    const R = [[cy, 0, sy], [sy * sp, cp, -cy * sp], [-sy * cp, sp, cy * cp]], t = R.map(k => -(k[0] * x + k[1] * y + k[2] * z));
    const sx = f / aspect, A = (r + n) / (n - r), D = 2 * r * n / (n - r), m: number[] = [];
    for (let i = 0; i < 3; i++) m.push(R[0][i] * sx, R[1][i] * f, R[2][i] * A, -R[2][i]);
    m.push(t[0] * sx, t[1] * f, t[2] * A + D, -t[2]);
    return new Float32Array(m);
  };
  const both = <T extends number | number[]>(u: T, v: T, e: number): T => (Array.isArray(u) ? u.map((q, i) => lerp(q, (v as number[])[i], e)) : lerp(u as number, v as number, e)) as T;

  return {
    resize,
    draw({ a, b, t, steps, colours: col, pointer, reach, tilt, chaos, born }: Frame) {
      const e = smooth(0.05, 0.95, t), A = shapes.camera(a, steps[a], aspect), Z = shapes.camera(b, steps[b], aspect);
      const c: View = { p: both(A.p, Z.p, e), yaw: both(A.yaw, Z.yaw, e), pitch: both(A.pitch, Z.pitch, e), shift: both(A.shift, Z.shift, e), fog: both(A.fog, Z.fog, e), glow: both(A.glow, Z.glow, e) };
      // the view leans a little with the pointer, most on the portrait
      const faceOn = (a === INTRO ? 1 - t : 0) + (b === INTRO ? t : 0), amount = 0.25 + 0.75 * faceOn, rx = tilt[0] * 0.16 * amount, ry = tilt[1] * 0.08 * amount, far = 14;
      c.p = [c.p[0] - Math.cos(c.yaw) * rx * far * 0.9, c.p[1] + ry * far * 0.8, c.p[2] - Math.sin(c.yaw) * rx * far * 0.9]; c.yaw += rx * 0.9; c.pitch += ry * 0.8;
      VP = look(c); offset = c.shift;

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.clear(gl.DEPTH_BUFFER_BIT);
      const colour = (p: WebGLProgram, name: string, v: RGB) => gl.uniform3fv(U(p, name), v);
      const ground = (p: WebGLProgram) => { gl.useProgram(p); colour(p, 'cBg', col.ground); colour(p, 'cAcc', col.glow); gl.uniform2f(U(p, 'res'), canvas.width, canvas.height); gl.uniform1f(U(p, 'glow'), c.glow); };
      ground(B); gl.bindVertexArray(backdrop); gl.depthMask(false); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.depthMask(true);

      const vao = pair(a, b);
      ground(P); colour(P, 'c0', col.shade); colour(P, 'c1', col.bright); colour(P, 'c2', col.highlight);
      gl.uniformMatrix4fv(U(P, 'VP'), false, VP);
      gl.uniform2fv(U(P, 'shift'), offset); gl.uniform2fv(U(P, 'ptr'), pointer); gl.uniform2fv(U(P, 'fog'), c.fog);
      gl.uniform1f(U(P, 'T'), t); gl.uniform1f(U(P, 'chaos'), chaos); gl.uniform1f(U(P, 'aspect'), aspect); gl.uniform1f(U(P, 'ptrAmt'), reach); gl.uniform1f(U(P, 'born'), born);
      gl.bindVertexArray(vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, N);
    },

    /** Turns a point in the scene into page pixels, for the labels. */
    project([x, y, z]: Vec3) {
      const m = VP, w = m[3] * x + m[7] * y + m[11] * z + m[15];
      return { x: ((m[0] * x + m[4] * y + m[8] * z + m[12]) / w + offset[0] + 1) / 2 * width, y: (1 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w - offset[1]) / 2 * height, front: w > 0 };
    },
    gateTop: (i: number) => shapes.gateTop(i),
  };
}
export type Scene = NonNullable<Awaited<ReturnType<typeof createScene>>>;
