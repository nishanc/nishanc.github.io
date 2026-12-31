// Turns the grid of brightness levels (portrait.json) into the pieces that make up the opening portrait.
// Used by the 3D scene, and by scripts/build-assets.mjs for the flat picture shown without 3D.
//
// The grid is one text, row by row. A cell is one character: its level, or a dot for nothing there.
// On the face a cell starts with a sign: "!" is followed by one level, ":" by the levels of 2 x 2 smaller cells.
export interface Grid { cols: number; rows: number; levels: number }
/** x and y in cells from the top left corner, size in cells, brightness 0 to 1, and how far it stands out, 0 to 1. */
export type Piece = [x: number, y: number, size: number, light: number, lift: number];

const CRUMBS = 520, REACH = 5; // loose pieces outside the edge, and how many cells deep the edge is
const rnd = (i: number) => { const s = Math.sin(i * 91.7 + 4.3) * 43758.5453; return s - Math.floor(s); };
const ease = (a: number, b: number, x: number) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function pieces(code: string, { cols, rows, levels }: Grid): Piece[] {
  const cells: string[] = [], split: number[] = [], face: boolean[] = [];
  for (let i = 0; i < code.length;) { const k = code[i] === ':' ? 2 : 1, marked = '!:'.includes(code[i]), at = marked ? i + 1 : i; cells.push(code.slice(at, i = at + k * k)); split.push(k); face.push(marked); }
  const solid = (x: number, y: number) => { // is there anything at this point?
    if (y >= rows) return true; // the bottom isn't an edge: the shoulders dissolve there
    if (x < 0 || y < 0 || x >= cols) return false;
    const c = Math.floor(y), a = Math.floor(x), i = c * cols + a, k = split[i];
    return cells[i][Math.floor((y - c) * k) * k + Math.floor((x - a) * k)] !== '.';
  };
  const depth = (x: number, y: number, step: number, reach: number) => { // steps to the nearest empty point
    let d = reach + 1;
    for (let b = -reach; b <= reach; b++) for (let a = -reach; a <= reach; a++) { const far = Math.hypot(a, b); if (far < d && !solid(x + a * step, y + b * step)) d = far; }
    return d;
  };

  const list: Piece[] = [], rim: [number, number][] = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const i = y * cols + x, k = split[i], deep = solid(x + 0.5, y + 0.5) ? depth(x + 0.5, y + 0.5, 1, REACH) : 0;
    if (deep && deep < 1.1 && y < rows * 0.84) rim.push([x, y]);
    if (!face[i]) {
      if (!deep) continue;
      // towards the edge the pieces shrink to small dots, and the dots stay bright so the outline can be seen
      const v = parseInt(cells[i], 36) / levels, r = rnd(i), t = ease(0.6, REACH, deep), light = mix(Math.max(v, 0.3 + 0.7 * rnd(i + 0.5)), v, t);
      list.push([x, y, mix(0.12 + 0.2 * r * r + 0.26 * v, 0.2 + 0.76 * v ** 0.75, t), light, light]);
      continue;
    }
    for (let j = 0; j < k * k; j++) { // on the face the pieces keep their size up to the edge, so its outline stays clean
      if (cells[i][j] === '.') continue;
      const u = (j % k + 0.5) / k, w = (Math.floor(j / k) + 0.5) / k, v = parseInt(cells[i][j], 36) / levels, edge = ease(k + 0.4, 0.9, depth(x + u, y + w, 1 / k, k)), light = Math.max(v, edge * (0.55 + 0.4 * rnd(i * 4 + j))); // the far lens of the glasses is only an outline
      if (light) list.push([x + u - 0.5, y + w - 0.5, (0.22 + 0.74 * Math.max(v, edge * 0.34) ** 0.75) / k, light, 0.43 + 0.14 * light]); // nearly level, or the small pieces would hide each other
    }
  }
  for (let i = 0; i < CRUMBS; i++) { // most of them close to the edge, a few further out
    const [x, y] = rim[Math.floor(rnd(i + 7000) * rim.length)], turn = rnd(i + 8000) * Math.PI * 2, far = 0.7 + 5.5 * rnd(i + 9000) ** 2.4, px = x + Math.cos(turn) * far, py = y + Math.sin(turn) * far;
    const name = px > cols * 0.79 && py > rows * 0.22 && py < rows * 0.72, light = 0.3 + 0.7 * rnd(i + 11000); // the name starts just right of the face
    if (!name && !solid(px + 0.5, py + 0.5)) list.push([px, py, 0.14 + 0.34 * rnd(i + 10000) ** 2, light, light]);
  }
  return list;
}
