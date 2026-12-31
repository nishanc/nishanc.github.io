/*
  COLOURS LIVE HERE, AND ONLY HERE.

  To change the look:
  1. Edit a palette below, or add a new one. Each is seven hex codes, darkest first,
     in the same order as a normal colour-palette picture.
  2. Say which chapter uses which palette in `journey`.
  3. Run `npm run check`. It warns if any text would be hard to read.

  Everything else (text shades, buttons, side nav, the 3D tiles, the browser bar) is
  worked out from these values.
*/
export interface Palette {
  ground: string; // page background, the darkest
  shade: string;  // lines, panels and the darkest tiles
  mid: string;    // spare middle tone
  bright: string; // bright tiles, dates and small print
  light: string;  // body text, the lightest
  stone: string;  // neutral grey for quiet borders
  glow: string;   // the one accent: current chapter, lit edges, background light
}

export const palettes = {
  espresso: { ground: '#1A120E', shade: '#3A2418', mid: '#6B4A2E', bright: '#A88462', light: '#D5C4AE', stone: '#4A4A46', glow: '#EE9A52' },
  forest: { ground: '#0F1F17', shade: '#1E3A2E', mid: '#3E5A3F', bright: '#6B7F67', light: '#C7CBB8', stone: '#3D4337', glow: '#D3DC58' },
} satisfies Record<string, Palette>;

export type PaletteName = keyof typeof palettes;
export type ChapterId = 'intro' | 'about' | 'experience' | 'work' | 'education' | 'recognition' | 'community' | 'words' | 'contact';

// One name keeps a chapter in one palette. Two names turn from the first to the second while scrolling it.
export const journey: Record<ChapterId, PaletteName | [PaletteName, PaletteName]> = {
  intro: 'espresso',
  about: 'espresso',
  experience: 'espresso',
  work: 'espresso',
  education: ['espresso', 'forest'],
  recognition: 'forest',
  community: 'forest',
  words: 'forest',
  contact: 'forest',
};
