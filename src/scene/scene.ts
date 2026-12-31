// Draws the tiles with plain WebGL2: one shader pair and one draw call per frame.
// The same tiles are used in every chapter; the vertex shader moves them from their place
// in shape A to their place in shape B. Two shapes get extra care there: the landscape
// (rolls past as the page scrolls) and the photo (each tile shows its piece of the picture).
import { FAINT, type RGB, type Shades } from '../colour.ts';
import { GRID, INTRO, LAND, LAND_ROWS, N, PHOTO, PHOTO_COLS, PHOTO_ROWS, STRIDE, TAN, createShapes, hash, lerp, smooth, type Shapes, type Spot, type Vec3, type View } from './shapes.ts';

/** How the ground rises and falls, one line per kind; `form` says how much of each. */
export const FORMS = 6;
const VS = `#version 300 es
precision highp float;
in vec2 q, st; // corner; random seed and photo number
in vec3 p0; in vec2 r0, s0; in vec3 p1; in vec2 r1, s1; // place, turn, size+light in shapes A and B
uniform mat4 VP; uniform vec2 shift, ptr, land, pic; uniform vec4 site, rim; uniform float T, chaos, aspect, ptrAmt, born, travel, clock, stir, pics, form[${FORMS}];
out vec2 uv; out float lum, dep, flatness, hot, real; flat out float tile; flat out vec2 cell;
const float PI = 3.14159265, LEN = ${(LAND_ROWS * GRID).toFixed(3)};
vec3 h3(float n){ return fract(sin(vec3(n, n + 1.7, n + 3.1) * vec3(91.3, 47.9, 73.7)) * 43758.5) - .5; }
float steps(float x){ return floor(x) + smoothstep(.72, 1., fract(x)); }
float hill(vec2 p){
  float swell = sin(p.x * .27 + p.y * .19) * .95 + sin(p.x * -.15 + p.y * .33 + 1.) * .8, h = 0.;
  h += form[0] * swell;                                                                    // long waves
  h += form[1] * (sin(p.x * .42) * sin(p.y * .36) * 1.1);                                  // rows of low mounds
  h += form[2] * (steps(swell * 1.5 + p.x * .08) / 1.15);                                  // terraces
  h += form[3] * sin(length(vec2(p.x, mod(p.y, 34.) - 17.)) * .95) * 1.05;                 // rings
  h += form[4] * (abs(fract(p.x * .085 + p.y * .03) - .5) * 5. + abs(fract(p.y * .075 - p.x * .02) - .5) * 5. - 2.6); // ridges
  h += form[5] * sin(p.x * .2 + p.y * .12) * .4;                                           // nearly calm
  return h;
}
vec3 turned(vec2 a, vec2 r){
  float cp = cos(r.y), sp = sin(r.y), cy = cos(r.x), sy = sin(r.x);
  vec3 v = vec3(a.x, a.y * cp, a.y * sp);
  return vec3(v.x * cy + v.z * sy, v.y, -v.x * sy + v.z * cy);
}
vec3 facing(vec3 v){ return vec3(v.x * site.z - v.z * site.w, v.y, v.x * site.w + v.z * site.z); } // from the landscape's own axes to the scene's
vec3 lay(vec3 p, out vec3 ax, out vec3 az, out float lit){ // puts a tile on the ground: its place, its two edges and how much light it catches
  float z = mod(p.z + travel, LEN) - LEN + 3., w = z - travel, e = .35, h = hill(vec2(p.x, w));
  ax = normalize(vec3(e, hill(vec2(p.x + e, w)) - h, 0.)); az = normalize(vec3(0., hill(vec2(p.x, w - e)) - h, -e));
  lit = clamp(dot(normalize(cross(ax, az)), normalize(vec3(-.55, .62, .5))), 0., 1.);
  ax = facing(ax); az = facing(az);
  vec3 g = facing(vec3(p.x, h, z));
  return vec3(g.x + site.x, g.y, g.z + site.y);
}
void main(){
  float d = st.x * .4, t = smoothstep(0., 1., clamp((T - d) / .6, 0., 1.)), arc = sin(t * PI) * chaos, turf = mix(land.x, land.y, t);
  vec3 h = h3(st.x * 100.), a = p0, b = p1, ax, az, ex = vec3(0.), ez = vec3(0.); vec2 l = vec2(s0.y, s1.y); float lit;
  if (land.x > .5) { a = lay(p0, ax, az, lit); l.x = lit * (.8 + s0.y * .5); ex = ax; ez = az; }
  if (land.y > .5) { b = lay(p1, ax, az, lit); l.y = lit * (.8 + s1.y * .5); ex = ax; ez = az; }
  vec3 p = mix(a, b, t) + arc * h * vec3(7., 5., 7.);
  vec2 r = mix(r0, r1, t) + arc * h.xy * 7.;
  float s = mix(s0.x, s1.x, t);
  lum = mix(l.x, l.y, t);
  // first load: most tiles come in from the left and the right, each along its own sine wave;
  // one in five comes from above or below and circles home
  float go = clamp((born - st.x * .42) / .58, 0., 1.), away = pow(1. - go, 2.);
  vec3 k = h3(st.x * 100. + 9.) + .5, home = clamp(p, -6., 6.), off;
  if (k.x > .2) {
    float turns = mix(1.4, 3.4, k.y), high = mix(.45, 1.9, k.z), wave = h.x * 6.283 + away * turns * 6.283, calmer = 1. - exp(-away * 9.); // how many waves, how high, where they start; flat at the end
    float side = h.x > 0. ? rim.y + 1.5 + k.y * 6. : rim.x - 1.5 - k.y * 6.;
    off = vec3((side - home.x) * away, high * sin(wave) * calmer + h.y * 5. * away, high * .7 * cos(wave) * calmer + h.z * 5. * away);
  } else {
    float sw = (1. - away) * (h.z > 0. ? 1.6 : -1.6), cs = cos(sw), sn = sin(sw);
    vec2 from = vec2(h.x * 16., (h.y > 0. ? rim.w + 1.5 + k.y * 5. : rim.z - 1.5 - k.y * 5.) - home.y);
    off = away * vec3(from.x * cs - from.y * sn, from.x * sn + from.y * cs, h.z * 12.);
  }
  p += off; r += away * h.yz * 11.;
  lum = mix(lum, min(lum, .42), smoothstep(.02, .3, away)); // dimmed on the way, so the text they pass stays readable; they light up as they arrive
  s = mix(max(s, .085 * step(.001, s)), s, 1. - away) * smoothstep(0., .05, go); // tiles without a size stay hidden, and so does a tile that hasn't left yet
  // the pointer: tiles near it grow and light up; on the ground they rise, with rings running outwards; on the photo they come loose
  vec4 c = VP * vec4(p, 1.); c.xy += shift * c.w;
  vec2 e = (c.xy / c.w - ptr) * vec2(aspect, 1.);
  float d2 = dot(e, e), far = sqrt(d2), photo = mix(pic.x, pic.y, t), ground = smoothstep(.5, 1., turf);
  float near = exp(-d2 * mix(34., 11., ground)) * ptrAmt, plain = 1. - max(ground, photo);
  float ring = sin(far * 17. - clock * 7.) * exp(-far * 2.6) * stir * ground;
  p.y += ground * (near * 1.25 + ring * .55);
  p += facing(vec3(h.xy * .5, 1.)) * near * photo * 1.5; r += near * photo * h.yx * 2.4;
  s *= 1. + near * (1.7 * plain - .12 * ground);
  lum = min(lum + near * .42 * plain * step(lum, 1.) + ring * .3, 1.98); hot = near * ground;
  vec3 v = mix(turned(q * s, r), (ex * q.x + ez * q.y) * s, ground);
  gl_Position = VP * vec4(p + v, 1.); gl_Position.xy += shift * gl_Position.w;
  gl_Position.z -= near * .12 * gl_Position.w * plain;
  dep = gl_Position.w; uv = q + .5; tile = st.y; flatness = smoothstep(0., .5, turf); // faint as soon as they leave the corridor, so flying tiles never shout over the text
  float id = float(gl_InstanceID); cell = vec2(mod(id, ${PHOTO_COLS}.), floor(id / ${PHOTO_COLS}.));
  real = smoothstep(.5, 1., photo) * pics * step(id, ${PHOTO_COLS * PHOTO_ROWS - 1}.5);
}`;
const GROUND = `
uniform vec3 cBg, cAcc; uniform vec2 res; uniform float glow, pale;
float n2(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 ground(){ vec2 u = gl_FragCoord.xy / res;
  float a = exp(-(pow((u.x - 1.06) * 2.3, 2.) + pow((u.y - .84) * 3.0, 2.)) * 2.2);
  float b = exp(-(pow((u.x + .05) * 2.9, 2.) + pow((u.y - .12) * 4.6, 2.)) * 2.2);
  float beam = (a * .34 + b * .20) * glow;
  vec3 night = cBg * (1. - .35 * abs(u.y - .55)) + cAcc * beam, day = mix(cBg, cAcc, beam * .55);
  return mix(night, day, pale) + (n2(gl_FragCoord.xy) - .5) / 200.; }`;
const FS = `#version 300 es
precision highp float; precision highp sampler2D;
in vec2 uv; in float lum, dep, flatness, hot, real; flat in float tile; flat in vec2 cell; out vec4 o;
uniform sampler2D atlas, me; uniform vec3 c0, c1, c2; uniform vec2 fog, open;
${GROUND}
void main(){
  vec2 g = vec2(mod(tile, 8.), floor(tile / 8.)), u = vec2(uv.x, 1. - uv.y) * .94 + .03;
  float a = texture(atlas, (g + u) / vec2(8., 6.)).r, v = min(lum, 1.);
  a = mix(a, 1.2 - a, pale);
  float l = clamp(v * (.5 + .8 * a), 0., 1.);
  vec3 c = l < .5 ? mix(c0, c1, l * 2.) : mix(c1, c2, l * 2. - 1.), back = ground();
  if (lum > 1.) c = mix(c, cAcc * (.55 + .7 * a), clamp((lum - 1.) * 1.1, 0., 1.));
  // the landscape stays faint behind the text, and is stronger beside it
  float x = gl_FragCoord.x / res.x, beside = smoothstep(open.x, open.x - .05, x) + smoothstep(open.y, open.y + .05, x);
  vec3 turf = mix(back, mix(c1, cAcc, hot), (${FAINT.toFixed(2)} + .26 * beside) * v + hot * (.18 + .3 * beside));
  c = mix(c, turf, flatness);
  c = mix(c, back, smoothstep(fog.x, fog.y, dep));
  if (real > 0.) c = mix(c, texture(me, (cell + vec2(uv.x, 1. - uv.y)) / vec2(${PHOTO_COLS}., ${PHOTO_ROWS}.)).rgb, real);
  o = vec4(c, 1.);
}`;
const VSB = `#version 300 es
in vec2 q; void main(){ gl_Position = vec4(q * 2., .9999, 1.); }`;
const FSB = `#version 300 es
precision highp float; out vec4 o; ${GROUND} void main(){ o = vec4(ground(), 1.); }`;

export interface Frame {
  a: number; b: number; t: number;      // `t` of the way from chapter a to chapter b
  steps: number[];                      // step inside each chapter
  colours: Shades; pale: number;        // 0 = dark side of the theme, 1 = light side
  pointer: [number, number]; reach: number; // where the pointer is, and how strongly tiles react to it
  stir: number; clock: number;          // rings around the pointer: how strong, and the time in seconds
  tilt: number[];
  chaos: number;                        // 0 = tiles move straight, 1 = they scatter on the way
  born: number;                         // 0 = scattered, 1 = assembled
  travel: number; forms: number[];      // landscape: how far along, and how much of each kind of ground
  open: [number, number];               // the text column, as shares of the window's width
  spot: Spot; pics: number;             // the photo: where it is on the page, and how much of it shows on the tiles
}

const image = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(`Could not load ${src}`)); i.src = src; });

export async function createScene(canvas: HTMLCanvasElement, atlasSrc: string, light: boolean) {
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

  /* ---------- tile photos, and the one big photo at the end (loaded later) ---------- */
  const texture = (unit: number, picture: HTMLImageElement, levels: number) => {
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, levels); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  };
  texture(0, photos, 4);
  gl.useProgram(P); gl.uniform1i(U(P, 'atlas'), 0); gl.uniform1i(U(P, 'me'), 1);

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
    if (aspect < 0.85 !== narrow) { narrow = aspect < 0.85; rebuild(); }
  };
  const rebuild = () => { shapes = createShapes(narrow!, light); pairs.forEach(v => gl.deleteVertexArray(v)); buffers.forEach(b => gl.deleteBuffer(b)); pairs = new Map(); buffers = []; };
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
    /** The portrait is drawn differently on a pale page, so changing sides builds it again. */
    setSide(pale: boolean) { if (pale !== light) { light = pale; rebuild(); } },
    async loadPhoto(src: string) { texture(1, await image(src), 3); },
    draw({ a, b, t, steps, colours: col, pale, pointer, reach, stir, clock, tilt, chaos, born, travel, forms, open, spot, pics }: Frame) {
      const e = smooth(0.05, 0.95, t), A = shapes.camera(a, steps[a], aspect, spot), Z = shapes.camera(b, steps[b], aspect, spot);
      const c: View = { p: both(A.p, Z.p, e), yaw: both(A.yaw, Z.yaw, e), pitch: both(A.pitch, Z.pitch, e), shift: both(A.shift, Z.shift, e), fog: both(A.fog, Z.fog, e), glow: both(A.glow, Z.glow, e) };
      // the view leans a little with the pointer, most on the portrait
      const share = (ch: number) => (a === ch ? 1 - t : 0) + (b === ch ? t : 0), amount = (0.25 + 0.75 * share(INTRO)) * (1 - share(PHOTO)), // the photo has to stay on its spot
        rx = tilt[0] * 0.16 * amount, ry = tilt[1] * 0.08 * amount, far = 14;
      c.p = [c.p[0] - Math.cos(c.yaw) * rx * far * 0.9, c.p[1] + ry * far * 0.8, c.p[2] - Math.sin(c.yaw) * rx * far * 0.9]; c.yaw += rx * 0.9; c.pitch += ry * 0.8;
      VP = look(c); offset = c.shift;

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.clear(gl.DEPTH_BUFFER_BIT);
      const colour = (p: WebGLProgram, name: string, v: RGB) => gl.uniform3fv(U(p, name), v);
      const ground = (p: WebGLProgram) => { gl.useProgram(p); colour(p, 'cBg', col.ground); colour(p, 'cAcc', col.glow); gl.uniform2f(U(p, 'res'), canvas.width, canvas.height); gl.uniform1f(U(p, 'glow'), c.glow); gl.uniform1f(U(p, 'pale'), pale); };
      ground(B); gl.bindVertexArray(backdrop); gl.depthMask(false); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.depthMask(true);

      const vao = pair(a, b);
      ground(P); colour(P, 'c0', col.shade); colour(P, 'c1', col.bright); colour(P, 'c2', col.highlight);
      gl.uniformMatrix4fv(U(P, 'VP'), false, VP);
      gl.uniform2fv(U(P, 'shift'), offset); gl.uniform2fv(U(P, 'ptr'), pointer); gl.uniform2fv(U(P, 'fog'), c.fog);
      gl.uniform1f(U(P, 'T'), t); gl.uniform1f(U(P, 'chaos'), chaos); gl.uniform1f(U(P, 'aspect'), aspect); gl.uniform1f(U(P, 'ptrAmt'), reach); gl.uniform1f(U(P, 'born'), born);
      const start = shapes.camera(INTRO, 0, aspect, spot), high = start.p[2] * TAN, wide = high * aspect; // the edges of the window around the portrait: tiles fly in from beyond them
      gl.uniform4f(U(P, 'rim'), (-1 - start.shift[0]) * wide, (1 - start.shift[0]) * wide, (-1 - start.shift[1]) * high, (1 - start.shift[1]) * high);
      gl.uniform2f(U(P, 'land'), +(a === LAND), +(b === LAND)); gl.uniform2f(U(P, 'pic'), +(a === PHOTO), +(b === PHOTO)); gl.uniform4f(U(P, 'site'), shapes.exit.x, shapes.exit.z, Math.cos(shapes.exit.h), Math.sin(shapes.exit.h));
      gl.uniform1f(U(P, 'travel'), travel); gl.uniform1f(U(P, 'clock'), clock); gl.uniform1f(U(P, 'stir'), stir); gl.uniform1f(U(P, 'pics'), pics); gl.uniform1fv(U(P, 'form'), forms); gl.uniform2fv(U(P, 'open'), open);
      gl.bindVertexArray(vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, N);
    },

    /** Turns a point in the scene into page pixels, for the labels. */
    project([x, y, z]: Vec3) {
      const m = VP, w = m[3] * x + m[7] * y + m[11] * z + m[15];
      return { x: ((m[0] * x + m[4] * y + m[8] * z + m[12]) / w + offset[0] + 1) / 2 * width, y: (1 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w - offset[1]) / 2 * height, front: w > 0 };
    },
    gateTop: (i: number) => shapes.gateTop(i),
    gateWall: (i: number) => shapes.gateWall(i),
  };
}
export type Scene = NonNullable<Awaited<ReturnType<typeof createScene>>>;
