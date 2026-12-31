// Works out every colour the site uses from the palettes in theme.ts.
import { journey, palettes, type ChapterId, type Palette, type PaletteName, type Side } from './theme.ts';

export type RGB = [number, number, number];
export type Shades = Record<'ground' | 'shade' | 'panel' | 'stone' | 'bright' | 'highlight' | 'glow' | 'text' | 'heading' | 'muted', RGB>;

export const toRgb = (hex: string): RGB => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255) as RGB;
export const toHex = (c: RGB) => '#' + c.map(v => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('');
export const mix = (a: RGB, b: RGB, t: number): RGB => a.map((v, i) => v + (b[i] - v) * t) as RGB;

const luminance = (c: RGB) => c.map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
export const contrast = (a: RGB, b: RGB) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

// same hue, a little richer, at a chosen lightness
function tint(c: RGB, lightness: number, richer: number): RGB {
  const max = Math.max(...c), min = Math.min(...c), d = max - min, l = (max + min) / 2;
  if (!d) return [lightness, lightness, lightness];
  const s = Math.min(1, (d / (1 - Math.abs(2 * l - 1))) * richer), span = s * (1 - Math.abs(2 * lightness - 1));
  return c.map(v => lightness - span / 2 + ((v - min) / d) * span) as RGB;
}

export function shades(p: Palette): Shades {
  const ground = toRgb(p.ground), light = toRgb(p.light), pale = luminance(ground) > luminance(light), bright = toRgb(p.bright), panel = mix(ground, toRgb(p.shade), 0.38);
  let muted = bright; // small print: the bright tone, lifted until it reads easily on the panel too
  for (let t = 0; t < 1 && contrast(muted, panel) < 5.6; t += 0.04) muted = mix(bright, light, t);
  return { ground, panel, muted, bright, shade: toRgb(p.shade), stone: toRgb(p.stone), glow: toRgb(p.glow), text: light, heading: tint(light, pale ? 0.11 : 0.88, pale ? 1.2 : 1.7), highlight: tint(light, pale ? 0.13 : 0.9, pale ? 1.3 : 1.7) };
}

const all = Object.fromEntries(Object.entries(palettes).map(([k, v]) => [k, { dark: shades(v.dark), light: shades(v.light) }])) as Record<PaletteName, Record<Side, Shades>>;
/** The landscape behind the plain page is drawn this strongly where there is text over it. `npm run check` tests the text against it. */
export const FAINT = 0.15;
export const blend = (a: Shades, b: Shades, t: number): Shades => a === b || t <= 0 ? a : t >= 1 ? b : Object.fromEntries(Object.keys(a).map(k => [k, mix(a[k as keyof Shades], b[k as keyof Shades], t)])) as Shades;

/** Colours of one chapter, `t` being how far through it the visitor is (0 to 1). */
export function chapterShades(id: ChapterId, t: number, side: Side = 'dark'): Shades {
  const j = journey[id];
  return typeof j === 'string' ? all[j][side] : blend(all[j[0]][side], all[j[1]][side], t);
}
export const cssVars = (s: Shades) => Object.entries(s).map(([k, v]) => `--${k}:${toHex(v)}`).join(';');
