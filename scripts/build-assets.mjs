// Turns the originals in media/ into the small files the site serves (public/img) and the
// data the 3D scene needs (src/generated). Runs before every dev start and build; files that
// are already up to date are skipped, so it only does work when something in media/ changes.
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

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
const portrait = async () => {
  const file = path.join(data, 'portrait.json'), stills = { lit: path.join(out, 'portrait-still.webp'), ink: path.join(out, 'portrait-ink.webp') }, from = src('portrait');
  if ([file, ...Object.values(stills)].every(f => fresh(f, [from]))) return;
  const cols = COLS, rows = Math.round(cols * BOX.height / BOX.width), n = cols * rows;
  const px = await sharp(from).ensureAlpha().extract(BOX).resize(cols, rows, { fit: 'fill', kernel: 'lanczos3' }).raw().toBuffer();
  const lum = new Float32Array(n), alpha = new Float32Array(n);
  for (let i = 0; i < n; i++) { alpha[i] = px[i * 4 + 3] / 255; lum[i] = (0.34 * px[i * 4] + 0.52 * px[i * 4 + 1] + 0.14 * px[i * 4 + 2]) / 255; }
  const at = (a, x, y) => x < 0 || y < 0 || x >= cols || y >= rows ? 0 : a[y * cols + x];
  const limit = x => Math.min(1, Math.max(0, x)), smooth = (a, b, x) => { x = limit((x - a) / (b - a)); return x * x * (3 - 2 * x); };
  const list = { lit: [], ink: [] }, cells = { lit: '', ink: '' };
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const i = y * cols + x, fy = y / rows;
    const keep = 1 - smooth(0.8, 1.02, fy) * 0.95, dice = ((x * 73856093 ^ y * 19349663) >>> 0) % 1000 / 1000; // shoulders dissolve instead of ending in a line
    if (alpha[i] < 0.5 || dice > keep + 0.05) { cells.lit += '.'; cells.ink += '.'; continue; }
    let sum = 0, count = 0;
    for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) if (at(alpha, x + dx, y + dy) > 0.5) { sum += at(lum, x + dx, y + dy); count++; }
    let edge = 9;
    for (let r = 1; r <= 2 && edge === 9; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (y + dy < rows && x + dx < cols && at(alpha, x + dx, y + dy) < 0.5) edge = Math.min(edge, r);
    const body = smooth(0.6, 0.72, fy), local = lum[i] - sum / count; // local: brighter or darker than its surroundings
    const rim = (edge === 1 ? 0.3 : edge === 2 ? 0.11 : 0) * (1 - 0.35 * body) * (1 - smooth(0.35, 0.7, lum[i])); // edge light, so dark hair stays visible on a dark page
    const lit = limit(Math.max(0.07, (lum[i] ** 0.8 * 1.06 + local * 1.25 + 0.05) * (1 - 0.25 * body) + rim)) * (0.55 + 0.45 * keep);
    const ink = limit(Math.max(0.07, 1 - lum[i] ** 0.8 * 1.06 - local * 1.25)) * (0.4 + 0.6 * keep);
    for (const [kind, value] of [['lit', lit], ['ink', ink]]) {
      const q = Math.max(1, Math.round(value * LEVELS));
      cells[kind] += q.toString(36); list[kind].push([x, y, q / LEVELS]);
    }
  }
  fs.writeFileSync(file, JSON.stringify({ cols, rows, levels: LEVELS, count: list.lit.length, ...cells }));
  // flat versions for browsers without 3D: white tiles on transparent, coloured by the page
  const S = 12, W = cols * S, H = rows * S;
  for (const [kind, still] of Object.entries(stills)) {
    const rgba = Buffer.alloc(W * H * 4, 255);
    for (let i = 3; i < rgba.length; i += 4) rgba[i] = 0;
    for (const [x, y, v] of list[kind]) {
      const s = Math.max(2, Math.round(S * (0.2 + 0.76 * v ** 0.75))), o = (S - s) >> 1;
      for (let b = 0; b < s; b++) for (let a = 0; a < s; a++) rgba[((y * S + o + b) * W + x * S + o + a) * 4 + 3] = 60 + v * 195;
    }
    await sharp(rgba, { raw: { width: W, height: H, channels: 4 } }).webp({ quality: 50, alphaQuality: 60 }).toFile(still);
  }
};

await Promise.all([...photos, atlas(), portrait()]);
fs.writeFileSync(path.join(data, 'images.json'), JSON.stringify(Object.fromEntries(Object.entries(sizes).sort())));
const kb = f => Math.round(fs.statSync(path.join(out, f)).size / 1024);
console.log(`assets ready: ${names.length} pictures, tiles ${kb('tiles.webp')} KB, still ${kb('portrait-still.webp')} KB`);
