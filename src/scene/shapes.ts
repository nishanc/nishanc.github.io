// Where every tile stands in each 3D chapter, and where the camera stands to look at it.
// One tile = 7 numbers: x y z | yaw pitch | size, brightness. A brightness above 1 glows in the accent colour.
import portrait from '../generated/portrait.json';

export const N = 5700, STRIDE = 7;
export const INTRO = 0, ABOUT = 1, EXPERIENCE = 2, LAND = 3, PHOTO = 4;
export const ROLES = 5; // doorways in the corridor, one per role in experience.json

export type Vec3 = [number, number, number];
/** The landscape is a sheet of tiles that repeats: LAND_COLS wide, LAND_ROWS deep, GRID apart. */
export const LAND_COLS = 86, LAND_ROWS = 66, GRID = 0.62;
/** The photo is cut into this many tiles, close to the shape of media/nishan.jpeg. */
export const PHOTO_COLS = 64, PHOTO_ROWS = 83;
/** Where the photo is on the screen: its centre (-1 to 1 each way) and its height as a share of the screen's. */
export interface Spot { x: number; y: number; h: number }
export interface View { p: Vec3; yaw: number; pitch: number; shift: [number, number]; fog: [number, number]; glow: number }

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a: number, b: number, x: number) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const hash = (i: number) => { const s = Math.sin(i * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
const rad = (d: number) => d * Math.PI / 180, QUARTER = Math.PI / 2;
export const TAN = Math.tan(rad(20)); // half the field of view
const TEXT_LEFT = 1 - 2 * 0.21; // style.css puts the role text and the years 21% in from the left

type Put = (x: number, y: number, z: number, yaw: number, pitch: number, size: number, light: number) => void;
const make = (fn: (put: Put, left: () => number) => void) => {
  const a = new Float32Array(N * STRIDE);
  let n = 0;
  fn((...tile) => { if (n < N) { a.set(tile, n * STRIDE); n++; } }, () => N - n);
  return a;
};

export function createShapes(narrow: boolean, pale: boolean) {
  /* ---------- intro: the portrait ---------- */
  const face = () => make((put, left) => {
    const C = 9.25 / portrait.cols, DUST = 119, map = pale ? portrait.ink : portrait.lit, cells: [number, number, number][] = [];
    for (let y = 0; y < portrait.rows; y++) for (let x = 0; x < portrait.cols; x++) { const ch = map[y * portrait.cols + x]; if (ch !== '.') cells.push([x, y, parseInt(ch, 36) / portrait.levels]); }
    cells.sort((a, b) => hash(a[0] * 91 + a[1]) - hash(b[0] * 91 + b[1]));
    for (const [x, y, v] of cells) { const u = x / portrait.cols - 0.56;
      put((x - portrait.cols / 2) * C, (portrait.rows / 2 - y) * C, (1 - (u / 0.62) ** 2) * 1.5 + v * 0.4, 0, 0, C * (0.2 + 0.76 * v ** 0.75), v); }
    for (let i = 0; i < DUST; i++) { const x = (hash(i) - 0.5) * 20; let y = (hash(i + 50) - 0.5) * 11, z = (hash(i + 90) - 0.6) * 8;
      if (x > 1 && Math.abs(y) < 4.3) { y = Math.sign(y || 1) * (4.4 + hash(i + 3) * 1.6); z = Math.min(z, 0); } // keep clear of the text
      put(x, y, z, 0, 0, 0.03 + hash(i + 7) * 0.05, 0.5); }
    for (let i = 0; left() > 0; i++) { const [x, y] = cells[i % cells.length]; put((x - portrait.cols / 2) * C, (portrait.rows / 2 - y) * C, 0, 0, 0, 0, 0.5); } // the rest wait inside, unseen
  });

  /* ---------- about: a loose globe of photos, each tile facing outwards ---------- */
  const BALL = 3000;
  const globe = () => make((put, left) => {
    for (let i = 0; i < BALL; i++) {
      const y = 1 - 2 * (i + 0.5) / BALL, a = i * 2.399963, r = Math.sqrt(1 - y * y), R = 3.7 * (hash(i + 40) > 0.86 ? 1 + hash(i + 41) * 0.5 : 0.95 + hash(i + 42) * 0.08), stray = R > 3.9;
      const x = Math.sin(a) * r, z = Math.cos(a) * r, j = hash(i + 43);
      put(x * R, y * R, z * R, Math.atan2(x, z), -Math.asin(y), stray ? 0.05 + j * 0.07 : 0.1 + j * 0.13, j > 0.965 ? 1.7 : 0.25 + hash(i + 44) * 0.7);
    }
    for (let i = 0; left() > 0; i++) put((hash(i) - 0.5) * 5, (hash(i + 9) - 0.5) * 5, (hash(i + 5) - 0.5) * 5, 0, 0, 0, 0.3); // the rest wait inside
  });

  /* ---------- experience: doorways on a gentle right-hand curve ---------- */
  const GAP = narrow ? 30 : 18, turn = rad(narrow ? 13 : 25), dir = (h: number) => [Math.sin(h), -Math.cos(h)];
  const gates: { x: number; z: number; h: number }[] = [];
  for (let i = 0, x = 0, z = -15; i < ROLES; i++) { const h = i * turn, d = dir(h + turn / 2); gates.push({ x, z, h }); x += d[0] * GAP; z += d[1] * GAP; }
  const W = narrow ? 5.6 : 9.2, H = narrow ? 5.2 : 6, S = narrow ? 0.37 : 0.42;
  const corridor = () => make((put, left) => {
    gates.forEach((G, gi) => {
      const c = Math.cos(G.h), s = Math.sin(G.h), stop = N - Math.floor(N / ROLES) * (gi + 1), loose = 48;
      const at: Put = (x, y, z, yaw, pitch, size, light) => { if (left() > stop) put(G.x + x * c - z * s, y, G.z + x * s + z * c, -G.h + yaw, pitch, size, light); };
      const nx = Math.round(W / S), ny = Math.round(H / S), sx = W / nx, sy = H / ny, q = S * 0.93;
      for (let k = 0; k < 4; k++) { // inside of the doorway
        const z = -k * S - S / 2, l = 0.62 - k * 0.1;
        for (let i = 0; i < ny; i++) { const y = -H / 2 + (i + 0.5) * sy; at(-W / 2, y, z, QUARTER, 0, q, l); at(W / 2, y, z, -QUARTER, 0, q, l); }
        for (let i = 0; i < nx; i++) { const x = -W / 2 + (i + 0.5) * sx; at(x, H / 2, z, 0, QUARTER, q, l * 0.7); at(x, -H / 2, z, 0, -QUARTER, q, l * 1.1); }
      }
      for (let r = 0; r < 2; r++) { // face of the frame, inner edge lit
        const o = (r + 0.5) * S, light = (j: number) => r ? 0.3 + j * 0.5 : j > 0.8 ? 1.75 : 0.66 + j * 0.3;
        for (let i = -r - 1; i <= nx + r; i++) { const x = -W / 2 + (i + 0.5) * sx, l = light(hash(i * 7 + r * 31 + gi * 77)); at(x, H / 2 + o, 0, 0, 0, q, l); at(x, -H / 2 - o, 0, 0, 0, q, l * 0.8); }
        for (let i = 0; i < ny; i++) { const y = -H / 2 + (i + 0.5) * sy, l = light(hash(i * 13 + r * 17 + gi * 55)); at(-W / 2 - o, y, 0, 0, 0, q, l); at(W / 2 + o, y, 0, 0, 0, q, l); }
      }
      for (let i = 0; left() > stop; i++) { const k = gi * 1000 + i, side = hash(k) > 0.5 ? 1 : -1; at(side * (W / 2 + 1.4 + hash(k + 3) * 6), (hash(k + 5) - 0.5) * 8, -hash(k + 9) * GAP * 0.8, hash(k) * Math.PI * 2, hash(k + 2), i < loose ? 0.05 + hash(k + 4) * 0.12 : 0, 0.2 + hash(k + 6) * 0.4); }
    });
  });

  /* ---------- after the last doorway: an open landscape, then the photo standing in it ---------- */
  // both are laid out as seen from `exit`, looking the way the corridor points
  const last = gates[ROLES - 1], out = dir(last.h), exit = { x: last.x + out[0] * 4, z: last.z + out[1] * 4, h: last.h }, EYE = 7.4, FRONT = 14, P = 0.105;
  const land = () => make(put => { // the vertex shader wraps, raises and tilts these
    for (let r = 0; r < LAND_ROWS; r++) for (let c = 0; c < LAND_COLS; c++) put((c - (LAND_COLS - 1) / 2) * GRID, 0, -r * GRID, 0, -QUARTER, GRID * 0.86, 0.35 + hash(r * 71 + c) * 0.3);
  });
  const photo = () => make((put, left) => {
    const c = Math.cos(exit.h), s = Math.sin(exit.h);
    for (let y = 0; y < PHOTO_ROWS; y++) for (let x = 0; x < PHOTO_COLS; x++) { const u = (x - (PHOTO_COLS - 1) / 2) * P, v = ((PHOTO_ROWS - 1) / 2 - y) * P; put(exit.x + u * c + FRONT * s, EYE + v, exit.z + u * s - FRONT * c, -exit.h, 0, P * 0.97, 0.7); }
    while (left() > 0) put(exit.x + FRONT * s, EYE, exit.z - FRONT * c, -exit.h, 0, 0, 0.5);
  });

  /* ---------- camera: `s` is the step inside the chapter ---------- */
  function camera(ch: number, s: number, aspect: number, spot: Spot): View {
    const fit = (w: number, h: number) => Math.max(h / (2 * TAN), w / (2 * TAN * aspect));
    if (ch === INTRO) return { p: [0, 0, narrow ? fit(8.2, 15.6) : fit(0, 10.4)], yaw: 0, pitch: 0, shift: narrow ? [0.04, 0.36] : [-0.39, 0.03], fog: [40, 60], glow: 1 };
    if (ch === ABOUT) {
      const d = narrow ? fit(9, 16.4) : fit(0, 10.6), yaw = 0.25 - s * 0.55, y = 0.6 - s * 0.5;
      return { p: [-Math.sin(yaw) * d, y, Math.cos(yaw) * d], yaw, pitch: Math.atan2(y, d), shift: narrow ? [0, 0.4] : [-0.42, 0.01], fog: [d - 1, d + 5.5], glow: 0.95 };
    }
    if (ch === LAND) return { p: [exit.x, EYE, exit.z], yaw: exit.h, pitch: narrow ? 0.36 : 0.31, shift: [0, 0], fog: [17, 40], glow: 0.55 };
    if (ch === PHOTO) { const d = PHOTO_ROWS * P / (2 * TAN * spot.h) - FRONT; return { p: [exit.x - out[0] * d, EYE, exit.z - out[1] * d], yaw: exit.h, pitch: 0, shift: [spot.x, spot.y], fog: [90, 120], glow: 0.55 }; } // lines the tiles up with the picture on the page
    const i = clamp(Math.floor(s), 0, ROLES - 2), t = s - i, a = gates[i], b = gates[i + 1];
    // stop where the far edge of the doorway's left side is left of the text (which starts at 21% of the window), however wide the window is
    const back = narrow ? fit(7.6, 13) : clamp(W / 2 / (TAN * aspect * (TEXT_LEFT + 0.03 + 0.05)) - 4 * S, 5.5, 10.6);
    const before = (g: typeof a) => { const d = dir(g.h); return [g.x - d[0] * back, g.z - d[1] * back]; }, A = before(a), B = before(b);
    return { p: [lerp(A[0], B[0], t), 0, lerp(A[1], B[1], t)], yaw: lerp(a.h, b.h, smooth(0.1, 1, t)), pitch: 0, shift: narrow ? [-0.03, 0.33] : [0.03, 0.02], fog: narrow ? [24, 92] : [13, 50], glow: 0.8 };
  }

  return { build: [face, globe, corridor, land, photo], camera, exit, gateTop: (i: number): Vec3 => [gates[i].x, H / 2 + S * 2.4, gates[i].z],
    /** The far edge of a doorway's left side: the text has to start to the right of it. */
    gateWall: (i: number): Vec3 => { const g = gates[i], c = Math.cos(g.h), s = Math.sin(g.h); return [g.x - W / 2 * c + 4 * S * s, 0, g.z - W / 2 * s - 4 * S * c]; } };
}
export type Shapes = ReturnType<typeof createShapes>;
