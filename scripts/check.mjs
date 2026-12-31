// Checks a finished build: colours are readable, nothing is missing, and the page is still small.
// Run `npm run build` first, then `npm run check`.
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { FAINT, chapterShades, contrast, mix } from '../src/colour.ts';
import { pieces } from '../src/scene/portrait.ts';
import { journey } from '../src/theme.ts';

const dist = path.resolve(import.meta.dirname, '../dist'), problems = [];
if (!fs.existsSync(path.join(dist, 'index.html'))) { console.error('No build found. Run `npm run build` first.'); process.exit(1); }
const html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');

/* colours: 4.5 to 1 is the accessibility minimum for normal text */
for (const side of ['dark', 'light']) for (const id of Object.keys(journey)) for (const t of [0, 0.25, 0.5, 0.75, 1]) {
  const c = chapterShades(id, t, side), chapter = `${id}, ${side} side`, tile = mix(c.ground, c.bright, FAINT);
  for (const [name, a, b] of [['body text', c.text, c.ground], ['headings', c.heading, c.ground], ['small print', c.muted, c.ground], ['body text over the landscape', c.text, tile], ['small print over the landscape', c.muted, tile], ['panel text', c.text, c.panel], ['panel small print', c.muted, c.panel], ['button text', c.ground, c.heading], ['button text on hover', c.ground, c.glow]]) {
    const ratio = contrast(a, b);
    if (ratio < 4.5) problems.push(`${chapter}: ${name} is hard to read (${ratio.toFixed(1)} to 1, needs 4.5). Make the palette's light and ground colours differ more.`);
  }
  if (contrast(c.bright, c.ground) < 3) problems.push(`${chapter}: the big years and the tiles are hard to see (${contrast(c.bright, c.ground).toFixed(1)} to 1, needs 3). Make the palette's bright and ground colours differ more.`);
}

/* every file and every place the page points to exists */
const ids = new Set([...html.matchAll(/ id="([^"]+)"/g)].map(m => m[1])), text = html.replace(/&amp;/g, '&');
const files = new Set([...text.matchAll(/(?:src|href|poster)="(\/[^"#]*)"/g)].map(m => m[1]).concat([...text.matchAll(/srcset="([^"]+)"/g)].flatMap(m => m[1].split(', ').map(s => s.split(' ')[0]))));
for (const f of files) if (!fs.existsSync(path.join(dist, decodeURI(f)))) problems.push(`Missing file: ${f}`);
for (const [, id] of html.matchAll(/href="#([^"]*)"/g)) if (!ids.has(id)) problems.push(`A link points to #${id}, which is not on the page`);
if (ids.size !== [...html.matchAll(/ id="/g)].length) problems.push('Two parts of the page share the same id');
for (const keep of ['CNAME', 'img/portrait-still.webp', 'img/portrait-ink.webp', 'robots.txt', 'sitemap.xml', '404.html', 'portfolio.html', 'more.html', 'contact.html', 'og.jpg', 'assets/files/Nishan_Chathuranga_Public.pdf']) if (!fs.existsSync(path.join(dist, keep))) problems.push(`Missing file: /${keep}`);
for (const taken of ['covid19-dashboard-lk', 'snake-game-js', 'hand-controlled-pdf-reader']) if (fs.existsSync(path.join(dist, taken))) problems.push(`/${taken} belongs to another project on nishanc.com`);

/* the corridor has one doorway per role */
const roles = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, '../src/content/experience.json'), 'utf8')).length, shapes = fs.readFileSync(path.resolve(import.meta.dirname, '../src/scene/shapes.ts'), 'utf8'), doors = Number(shapes.match(/ROLES = (\d+)/)[1]);
if (roles !== doors) problems.push(`experience.json has ${roles} roles but ROLES in src/scene/shapes.ts is ${doors}`);

/* the portrait has to fit into the tiles there are, together with the 119 that float around it */
const grid = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, '../src/generated/portrait.json'), 'utf8')), tilesThere = Number(shapes.match(/N = (\d+)/)[1]);
for (const kind of ['lit', 'ink']) { const n = pieces(grid[kind], grid).length + 119; console.log(`Portrait (${kind}): ${n} of ${tilesThere} tiles`); if (n > tilesThere) problems.push(`The portrait (${kind}) needs ${n} tiles but N in src/scene/shapes.ts is ${tilesThere}`); }

/* size, as sent over the network */
const size = f => (/\.(html|js|css|json)$/.test(f) ? gzipSync(fs.readFileSync(f)).length : fs.statSync(f).size) / 1024;
const assets = fs.readdirSync(path.join(dist, 'assets')).map(f => path.join(dist, 'assets', f));
const page = size(path.join(dist, 'index.html')), font = size(assets.find(f => f.endsWith('.woff2'))), code = assets.filter(f => f.endsWith('.js')).reduce((s, f) => s + size(f), 0), tiles = size(path.join(dist, 'img/tiles.webp'));
const first = page + font, live = first + code + tiles;
if (first > 75) problems.push(`Text and font are ${first.toFixed(0)} KB; the limit is 75`);
if (live > 130) problems.push(`Everything up to the live portrait is ${live.toFixed(0)} KB; the limit is 130`);
console.log(`Page ${page.toFixed(1)} KB + font ${font.toFixed(1)} KB + code ${code.toFixed(1)} KB + tile photos ${tiles.toFixed(1)} KB = ${live.toFixed(1)} KB for the first screen`);

if (problems.length) { console.error(`\n${problems.length} problem${problems.length > 1 ? 's' : ''}:\n- ${[...new Set(problems)].join('\n- ')}`); process.exit(1); }
console.log('All checks passed');
