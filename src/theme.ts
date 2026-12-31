/*
  COLOURS LIVE HERE, AND ONLY HERE.

  To change the look:
  1. Edit a palette below, or add a new one. Each has a dark and a light side, and each
     side is seven hex codes. On the light side the page is pale and the text is dark.
  2. Say which chapter uses which palette in `journey`.
  3. Run `npm run build` and `npm run check`. The check warns if any text would be hard to read.

  Everything else (text shades, buttons, side nav, the 3D tiles, the browser bar) is
  worked out from these values.
*/
export interface Palette {
  ground: string; // page background
  shade: string;  // lines, panels and the faintest tiles
  mid: string;    // spare middle tone
  bright: string; // tiles, dates and small print
  light: string;  // body text
  stone: string;  // neutral grey for quiet borders
  glow: string;   // the one accent: current chapter, lit edges, background light
}

export const palettes = {
  espresso: {
    dark: { ground: '#1A120E', shade: '#3A2418', mid: '#6B4A2E', bright: '#A88462', light: '#D5C4AE', stone: '#4A4A46', glow: '#EE9A52' },
    light: { ground: '#F6EEE3', shade: '#DDCCB7', mid: '#B98F66', bright: '#96663B', light: '#3B271B', stone: '#8C8278', glow: '#A94A17' },
  },
  forest: {
    dark: { ground: '#0F1F17', shade: '#1E3A2E', mid: '#3E5A3F', bright: '#6B7F67', light: '#C7CBB8', stone: '#3D4337', glow: '#D3DC58' },
    light: { ground: '#EDF1E6', shade: '#CAD5BF', mid: '#7F9A78', bright: '#557052', light: '#1F3227', stone: '#7C8577', glow: '#56720F' },
  },
} satisfies Record<string, Record<Side, Palette>>;

export type Side = 'dark' | 'light';
/** What a first-time visitor sees: 'dark', 'light', or 'system' to follow their device. The switch in the side nav is remembered. */
export const startWith: Side | 'system' = 'dark';

export type PaletteName = keyof typeof palettes;
export type ChapterId = 'intro' | 'about' | 'experience' | 'work' | 'skills' | 'education' | 'recognition' | 'community' | 'words' | 'contact';

// One name keeps a chapter in one palette. Two names turn from the first to the second while scrolling it.
export const journey: Record<ChapterId, PaletteName | [PaletteName, PaletteName]> = {
  intro: 'espresso',
  about: 'espresso',
  experience: 'espresso',
  work: 'espresso',
  skills: 'espresso',
  education: ['espresso', 'forest'],
  recognition: 'forest',
  community: 'forest',
  words: 'forest',
  contact: 'forest',
};
