// Turns the originals in media/ into the small files the site serves (public/img) and the
// data the 3D scene needs (src/generated). Runs before every dev start and build; files that
// are already up to date are skipped, so it only does work when something in media/ changes.
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
import { pieces } from '../src/scene/portrait.ts';

const root = path.resolve(import.meta.dirname, '..');
const media = path.join(root, 'media'), out = path.join(root, 'public/img'), data = path.join(root, 'src/generated');
fs.mkdirSync(out, { recursive: true });
fs.mkdirSync(data, { recursive: true });

const self = fs.statSync(import.meta.filename).mtimeMs;
// pictures in media/ can be .webp, .jpg, .jpeg or .png
const originals = Object.fromEntries(fs.readdirSync(media).filter(f => /\.(webp|jpe?g|png)$/i.test(f)).map(f => [path.parse(f).name, path.join(media, f)]));
const src = name => originals[name];
const fresh = (file, sources) => fs.existsSync(file) && fs.statSync(file).mtimeMs > Math.max(self, ...sources.map(s => fs.statSync(s).mtimeMs));

/* ---------- photos and screenshots, in two sizes ---------- */
const names = Object.keys(originals).filter(n => n !== 'portrait');
const sizes = {};
const photos = names.map(async name => {
  const file = path.join(out, `${name}.webp`), width = name.startsWith('person-') ? 160 : 1240;
  if (!fresh(file, [src(name)])) await sharp(src(name)).rotate().resize({ width, withoutEnlargement: true }).webp({ quality: 72 }).toFile(file);
  const m = await sharp(file).metadata(), small = path.join(out, `${name}-640.webp`);
  sizes[name] = [m.width, m.height];
  if (m.width > 640 && !fresh(small, [src(name)])) await sharp(src(name)).rotate().resize({ width: 640 }).webp({ quality: 70 }).toFile(small); // for grids and phones
});

/* ---------- the 48 small photos on the tiles, in grey so the theme can colour them ---------- */
const TILES = ['4ir-hackathon', '99x-compello', '99x-remote', '99x-team', 'adra-1', 'adra-2', 'adra-3', 'anuradhapura-1', 'anuradhapura-2', 'assignment-system', 'asyncwave', 'best-volunteer',
  'blog-cqrs', 'blog-linq', 'blog-redis', 'constructionlk', 'banner-awards', 'banner-community', 'digigirlz', 'eppawala', 'esoft-medals', 'esoft-staff', 'gothami', 'hackstat',
  'hanwella', 'iesl-hackathon', 'microbit-hackathon', 'mora-ventures', 'morasquad', 'navigator-1', 'navigator-2', 'outstanding-intern', 'packsend-1', 'packsend-2', 'paper-icitr', 'paper-icter',
  'pinned', 'stemup', 'strainer', 'tcms-team', 'uom-session', 'valiant', 'wrapme-1', 'wrapme-2', 'wrapme-3', 'xeynergy-team', 'yardmaster-1', 'yardmaster-2'];
const atlas = async () => {
  const file = path.join(out, 'tiles.webp'), T = 64, C = 8;
  if (fresh(file, TILES.map(src))) return;
  const cells = await Promise.all(TILES.map(n => sharp(src(n)).resize(T, T, { fit: 'cover', position: 'attention' }).greyscale().normalise().linear(0.72, 62).toColourspace('b-w').png().toBuffer()));
  await sharp({ create: { width: T * C, height: T * 6, channels: 3, background: '#000' } }).composite(cells.map((input, i) => ({ input, left: (i % C) * T, top: Math.floor(i / C) * T }))).greyscale().webp({ quality: 62 }).toFile(file);
};

/* ---------- the portrait as a grid of tiles: `lit` for dark colours, `ink` for light ones ---------- */
// media/portrait.webp is a photo with its background removed. BOX is the part of it to show, in pixels.
const BOX = { left: 150, top: 22, width: 917, height: 850 }, COLS = 74, LEVELS = 35;
// Two outlines, in cells of the grid. FACE gets more contrast and a clean edge; on the glasses, nose and mouth (FRONT) every cell is split into 2 x 2 smaller ones.
const FACE = [[36.5, 9], [50, 8.5], [57, 17], [64, 20], [64, 31], [61.5, 45], [50, 46], [38, 40], [36.5, 26]];
const FRONT = [[35, 23], [47, 16.2], [53, 15.8], [57.5, 18.5], [63.5, 20], [63.5, 30], [61.5, 37.5], [52, 37.5], [51.5, 29.5], [47, 28], [44.5, 23], [36, 25.7]];
const within = (shape, x, y) => shape.reduce((yes, [a, b], i) => { const [c, d] = shape.at(i - 1); return (b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a ? !yes : yes; }, false);
const portrait = async () => {
  const file = path.join(data, 'portrait.json'), stills = { lit: path.join(out, 'portrait-still.webp'), ink: path.join(out, 'portrait-ink.webp') }, from = src('portrait');
  if ([file, ...Object.values(stills)].every(f => fresh(f, [from, path.join(root, 'src/scene/portrait.ts')]))) return;
  const cols = COLS, rows = Math.round(cols * BOX.height / BOX.width);
  const limit = x => Math.min(1, Math.max(0, x)), smooth = (a, b, x) => { x = limit((x - a) / (b - a)); return x * x * (3 - 2 * x); };
  const read = async k => { // the photo with k x k points per cell
    const w = cols * k, h = rows * k, px = await sharp(from).ensureAlpha().extract(BOX).resize(w, h, { fit: 'fill', kernel: 'lanczos3' }).raw().toBuffer(), lum = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) { const [r, g, b] = [0, 1, 2].map(c => px[i * 4 + c] / 255), l = 0.34 * r + 0.52 * g + 0.14 * b; lum[i] = k > 1 ? l + Math.max(0, b - l) * 1.5 : l; } // blue counts for more in the close-up: the glasses are dark blue
    const there = (x, y) => x >= 0 && y >= 0 && x < w && y < h && px[(y * w + x) * 4 + 3] > 127;
    const local = (x, y, r) => { let sum = 0, n = 0; for (let b = y - r; b <= y + r; b++) for (let a = x - r; a <= x + r; a++) if (there(a, b)) { sum += lum[b * w + a]; n++; } return lum[y * w + x] - sum / n; }; // brighter or darker than its surroundings
    return { there, local, at: (x, y) => lum[y * w + x] };
  };
  const [whole, half] = await Promise.all([read(1), read(2)]), cells = { lit: '', ink: '' };
  const level = v => Math.round(limit(v) * LEVELS).toString(36);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const fy = y / rows, keep = 1 - smooth(0.8, 1.02, fy) * 0.95, dice = ((x * 73856093 ^ y * 19349663) >>> 0) % 1000 / 1000; // shoulders dissolve instead of ending in a line
    const plain = { lit: '.', ink: '.' };
    let dim = false;
    if (whole.there(x, y) && dice <= keep + 0.05) {
      const l = whole.at(x, y) ** 0.8 * 1.06, local = whole.local(x, y, 5) * 1.25, lit = Math.max(0.07, (l + local + 0.05) * (1 - 0.25 * smooth(0.6, 0.72, fy)));
      plain.lit = level(Math.max(1 / LEVELS, limit(lit) * (0.55 + 0.45 * keep))); plain.ink = level(Math.max(1 / LEVELS, limit(Math.max(0.07, 1 - l - local)) * (0.4 + 0.6 * keep)));
      dim = lit < 0.24 && [-2, 0, 2].every(b => [-2, 0, 2].every(a => whole.there(x + a, y + b))); // dark, and not at the edge
    }
    const onFace = within(FACE, x + 0.5, y + 0.5), front = within(FRONT, x + 0.5, y + 0.5), rim = [-1, 0, 1].some(b => [-1, 0, 1].some(a => !whole.there(x + a, y + b)));
    const k = front || rim ? 2 : 1, near = k === 2 ? half : whole;
    let small = { lit: '', ink: '' };
    for (let j = 0; j < k * k; j++) { // more contrast than the rest, so that thin lines show
      const a = x * k + j % k, b = y * k + Math.floor(j / k);
      if (!near.there(a, b)) { small.lit += '.'; small.ink += '.'; continue; }
      const v = near.at(a, b) * 1.06 + near.local(a, b, 5 * k) * 0.95 + near.local(a, b, Math.round(1.3 * k)) * 1.5, shown = n => n < 0.085 ? '0' : level(n);
      small.lit += shown(v); small.ink += shown(1.08 - v);
    }
    const face = (onFace || front) && !/^\.*$/.test(small.lit), beard = dim && !front; // hair and beard are as bright as on the rest of the head
    for (const kind of ['lit', 'ink']) cells[kind] += !face ? plain[kind] : beard ? '!' + plain[kind] : (k === 2 ? ':' : '!') + small[kind];
  }
  const grid = { cols, rows, levels: LEVELS };
  fs.writeFileSync(file, JSON.stringify({ ...grid, ...cells }));
  // flat versions for browsers without 3D: white tiles on transparent, coloured by the page
  const S = 12, W = cols * S, H = rows * S;
  for (const [kind, still] of Object.entries(stills)) {
    const rgba = Buffer.alloc(W * H * 4, 255);
    for (let i = 3; i < rgba.length; i += 4) rgba[i] = 0;
    for (const [x, y, size, light] of pieces(cells[kind], grid)) {
      const s = Math.max(2, Math.round(S * size)), left = Math.round((x + 0.5) * S - s / 2), top = Math.round((y + 0.5) * S - s / 2);
      for (let b = top; b < top + s; b++) for (let a = left; a < left + s; a++) if (a >= 0 && b >= 0 && a < W && b < H) rgba[(b * W + a) * 4 + 3] = 60 + light * 195;
    }
    await sharp(rgba, { raw: { width: W, height: H, channels: 4 } }).webp({ quality: 50, alphaQuality: 60 }).toFile(still);
  }
};

await Promise.all([...photos, atlas(), portrait()]);
fs.writeFileSync(path.join(data, 'images.json'), JSON.stringify(Object.fromEntries(Object.entries(sizes).sort())));
const kb = f => Math.round(fs.statSync(path.join(out, f)).size / 1024);
console.log(`assets ready: ${names.length} pictures, tiles ${kb('tiles.webp')} KB, still ${kb('portrait-still.webp')} KB`);
