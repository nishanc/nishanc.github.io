// Scrolling, navigation, colours and the hand-over between the 3D chapters and the plain page.
// The page scrolls natively; this file only reads the position.
import { CHAPTERS } from './chapters.ts';
import { blend, chapterShades, cssVars, toHex, type Shades } from './colour.ts';
import { setupPanels } from './panels.ts';
import { createScene, type Scene } from './scene/scene.ts';
import { EXPERIENCE, ROLES, clamp, smooth } from './scene/shapes.ts';

const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
const all = <T extends HTMLElement>(s: string, from: ParentNode = document) => [...from.querySelectorAll<T>(s)];
const root = document.documentElement, calm = matchMedia('(prefers-reduced-motion: reduce)');

for (const el of all('[data-since]')) { // years of experience, counted on the day of the visit
  const from = new Date(el.dataset.since!), now = new Date();
  el.textContent = String(now.getFullYear() - from.getFullYear() - (now < new Date(now.getFullYear(), from.getMonth(), from.getDate()) ? 1 : 0));
}
for (const b of all<HTMLButtonElement>('[data-copy]')) b.onclick = async () => {
  try { await navigator.clipboard.writeText(b.dataset.copy!); b.textContent = 'Copied'; } catch { b.textContent = 'Select the address above'; }
  setTimeout(() => { b.textContent = 'Copy email'; }, 1800);
};
setupPanels();

/* ---------- where each chapter is on the page ---------- */
const sections = CHAPTERS.map(([id]) => ({ id, el: document.getElementById(id)!, top: 0, height: 1 }));
const page = $('.page');
let screen = innerHeight, pageTop = 0;
const measure = () => {
  screen = root.classList.contains('scenic') ? $('.stage').clientHeight : innerHeight;
  for (const s of sections) { const box = s.el.getBoundingClientRect(); s.top = box.top + scrollY; s.height = box.height; }
  pageTop = page.getBoundingClientRect().top + scrollY;
};

/* ---------- colours: follow the middle of the screen through `journey` in theme.ts ---------- */
const themeColor = $<HTMLMetaElement>('meta[name=theme-color]');
let shades!: Shades;
function paint() {
  const middle = scrollY + screen / 2, i = Math.max(0, sections.findLastIndex(s => s.top <= middle)), s = sections[i], soft = screen * 0.35;
  let now = chapterShades(s.id, clamp((middle - s.top) / s.height));
  const next = sections[i + 1], before = sections[i - 1]; // chapters with different palettes meet softly
  if (next && next.top - middle < soft) now = blend(now, chapterShades(next.id, 0), smooth(-soft, soft, middle - next.top));
  else if (before && middle - s.top < soft) now = blend(chapterShades(before.id, 1), now, smooth(-soft, soft, middle - s.top));
  if (now === shades) return;
  shades = now; root.style.cssText = cssVars(now); themeColor.content = toHex(now.ground);
}

/* ---------- side nav (a bar with a menu on phones) ---------- */
const nav = $('#nav'), menu = $<HTMLButtonElement>('#menu'), links = all<HTMLAnchorElement>('#nav ol a'), dots = all('#menu u');
const openMenu = (open: boolean) => { nav.classList.toggle('open', open); menu.setAttribute('aria-expanded', String(open)); };
menu.onclick = () => openMenu(!nav.classList.contains('open'));
addEventListener('keydown', e => { if (e.key === 'Escape' && nav.classList.contains('open')) { openMenu(false); menu.focus(); } });
document.addEventListener('click', e => { if (!(e.target as Element).closest('#nav')) openMenu(false); });
let current = -1;
const address = (i: number) => i ? `#${CHAPTERS[i][0]}` : location.pathname;
function mark() { // each nav tile grows with the share of the screen its chapter fills
  const y = scrollY, end = y + screen >= root.scrollHeight - 2, at = end ? sections.length - 1 : Math.max(0, sections.findLastIndex(s => s.top <= y + screen / 2));
  sections.forEach((s, i) => { const n = clamp((Math.min(y + screen, s.top + s.height) - Math.max(y, s.top)) / Math.min(screen, s.height)).toFixed(2); links[i].style.setProperty('--n', n); dots[i].style.setProperty('--n', n); });
  if (at === current) return;
  const first = current < 0;
  current = at;
  links.forEach((a, i) => { if (i === at) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); dots[i].classList.toggle('on', i === at); });
  menu.firstElementChild!.textContent = CHAPTERS[at][1];
  if (!first && !document.querySelector('dialog[open]')) try { history.replaceState(history.state, '', address(at)); } catch { /* some browsers limit how often this may be called */ }
}
function go(i: number) {
  // neighbouring chapters and anything on the plain page scroll; a jump in or out of the 3D part goes straight there
  const near = Math.abs(i - current) < 2 || (i > EXPERIENCE && current > EXPERIENCE);
  scrollTo({ top: i ? sections[i].top + 1 : 0, behavior: near && !calm.matches ? 'smooth' : 'instant' });
}
document.addEventListener('click', e => {
  if (e.metaKey || e.ctrlKey || e.shiftKey) return;
  const a = (e.target as Element).closest<HTMLAnchorElement>('a[href^="#"]:not([data-open],[data-close])'), i = a ? CHAPTERS.findIndex(c => `#${c[0]}` === a.hash) : -1;
  if (i < 0) return;
  e.preventDefault(); openMenu(false);
  if (i !== current) history.pushState(null, '', address(i));
  go(i);
});

/* ---------- follow the scroll ---------- */
let queued = 0, scene: ReturnType<typeof stage> | null = null;
const follow = () => { queued = 0; paint(); mark(); };
const scrolled = () => { queued ||= requestAnimationFrame(follow); scene?.scrolled(); };
addEventListener('scroll', scrolled, { passive: true });
new ResizeObserver(() => { measure(); scene?.resized(); scrolled(); }).observe(document.body);
addEventListener('resize', () => { measure(); scene?.resized(); scrolled(); });
measure(); follow();
if (root.classList.contains('scenic')) scene = stage();

/* ---------- the 3D chapters ---------- */
function stage() {
  const chapters = sections.slice(0, EXPERIENCE + 1).map(s => ({ at: s, steps: all('article', s.el), shown: [] as number[] }));
  const room = (c: typeof chapters[number]) => Math.max(1, c.at.height - screen * 1.2); // the last step holds for a moment before the next chapter comes
  // where the visitor is: `at` 1.4 means 40% of the way from chapter 1 to 2; `steps` is the step inside each chapter
  interface Spot { at: number; steps: number[] }
  const read = (): Spot => {
    const y = scrollY; let at = 0;
    const steps = chapters.map((c, i) => {
      if (i) at += clamp((y - c.at.top + screen) / screen);
      const last = c.steps.length - 1, q = clamp((y - c.at.top) / room(c)) * last, whole = Math.floor(q);
      return Math.min(last, whole + smooth(0.22, 0.78, q - whole));
    });
    if (calm.matches) return { at: Math.round(at), steps: steps.map(Math.round) }; // reduced motion: cut, don't fly
    steps[EXPERIENCE] += clamp((y - pageTop + screen) / screen) * 0.75; // walk out through the last doorway while the plain page slides up
    return { at, steps };
  };
  const toStep = (i: number, j: number, behavior: ScrollBehavior) => { const c = chapters[i], n = c.steps.length - 1; scrollTo({ top: i ? c.at.top + 1 + (n ? room(c) * j / n : 0) : 0, behavior }); };
  const covered = () => scrollY >= pageTop;

  const canvas = $<HTMLCanvasElement>('#scene'), tag = $('#tag');
  let scene: Scene | null = null, now = read(), goal = now, frameId = 0, last = 0, born = 0, hidden = false;
  let flight: { from: number; to: number; t: number } | null = null;
  let pointer: [number, number] = [9, 9], tilt = [0, 0], tiltGoal = [0, 0], reach = 0, reachGoal = 0;

  // on wide screens the last role fades as the camera passes through its doorway; on phones the text has its own background
  const upright = matchMedia('(max-width: 759px), (max-aspect-ratio: 17/20)');
  const leaving = () => upright.matches ? 1 : clamp(1.5 - (now.steps[EXPERIENCE] - ROLES + 1) * 4);
  const articles = (presence: (i: number) => number) => chapters.forEach((c, i) => c.steps.forEach((el, j) => {
    const off = Math.min(now.steps[i], c.steps.length - 1) - j, o = clamp(1.5 - Math.abs(off) * 3.4) * clamp(1.35 - (1 - presence(i)) * 2.2) * (i === EXPERIENCE ? leaving() : 1), v = o < 0.02 ? 0 : Math.round(o * 100) / 100;
    if (v || c.shown[j] !== v) { el.style.opacity = String(v); el.style.pointerEvents = v > 0.5 ? '' : 'none'; el.style.transform = calm.matches ? '' : `translateY(${(-off * 46).toFixed(1)}px)`; }
    c.shown[j] = v;
  }));
  const years = $('.years'), yearList = all<HTMLButtonElement>('button', years);
  yearList.forEach((b, j) => { b.onclick = () => toStep(EXPERIENCE, j, calm.matches ? 'instant' : 'smooth'); });
  const timeline = (presence: number) => { // the row of years: where you are among the roles
    const o = clamp((presence - 0.6) * 3) * leaving(), at = Math.min(ROLES - 1, Math.round(now.steps[EXPERIENCE]));
    years.style.opacity = o.toFixed(2); years.style.visibility = o ? 'visible' : 'hidden';
    yearList.forEach((b, j) => { if (j === at) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
  };
  const label = (presence: number) => { // name on the next doorway
    const steps = chapters[EXPERIENCE].steps, s = now.steps[EXPERIENCE], i = Math.round(s), next = steps[i + 1];
    const p = presence > 0.75 && i < ROLES - 1 && next ? scene!.project(scene!.gateTop(i + 1)) : null;
    if (!p?.front) { tag.style.opacity = '0'; return; }
    const html = `<b>${next.dataset.name}</b>${next.dataset.door}`;
    if (tag.innerHTML !== html) tag.innerHTML = html;
    const half = tag.offsetWidth / 2 + (upright.matches ? innerWidth * 0.2 : 14); // on phones, keep it inside the doorway in front
    tag.style.transform = `translate(${clamp(p.x, half, innerWidth - half).toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-100%)`;
    tag.style.opacity = (clamp((presence - 0.75) * 4) * clamp(1.4 - Math.abs(s - i) * 5)).toFixed(2);
  };

  function frame(time: number) { // one frame; stops by itself when nothing moves
    const dt = clamp((time - last) / 1000, 0.001, 0.05); last = time; // the first frame's clock can lie a little before the event that woke it
    const k = calm.matches ? 1 : 1 - Math.exp(-dt * 8);
    let moving = false;
    const ease = (a: number, b: number, q = k) => { const n = Math.abs(b - a) < 0.0004 ? b : a + (b - a) * q; if (n !== a) moving = true; return n; };

    if (!flight && !calm.matches && Math.abs(goal.at - now.at) > 1.2) flight = { from: Math.round(now.at), to: Math.round(goal.at), t: 0 }; // straight from one shape to the other
    let a: number, b: number, t: number;
    if (flight) {
      moving = true; flight.t = Math.min(1, flight.t + dt / 1.3);
      ({ from: a, to: b } = flight); t = flight.t;
      now = { at: now.at, steps: now.steps.map((v, i) => i === a ? v : goal.steps[i]) };
      if (t === 1) { now.at = b; flight = null; }
    } else {
      now = { at: ease(now.at, goal.at), steps: now.steps.map((v, i) => ease(v, goal.steps[i])) };
      a = Math.min(chapters.length - 2, Math.floor(now.at)); b = a + 1; t = now.at - a;
    }
    tilt = tilt.map((v, i) => ease(v, tiltGoal[i], k * 0.5)); reach = ease(reach, reachGoal);
    if (scene && born < 1) { born = calm.matches ? 1 : Math.min(1, born + dt / 2.6); moving = true; }

    const presence = (i: number) => i === a ? 1 - t : i === b ? t : 0;
    articles(presence); timeline(presence(EXPERIENCE));
    if (scene) { scene.draw({ a, b, t, steps: now.steps, colours: shades, pointer, reach, tilt, chaos: calm.matches ? 0 : 1, born }); label(presence(EXPERIENCE)); }
    frameId = moving ? requestAnimationFrame(frame) : 0;
  }
  const wake = () => {
    if (!root.classList.contains('scenic')) return;
    if (covered() !== hidden) { hidden = !hidden; canvas.style.visibility = tag.style.visibility = hidden ? 'hidden' : ''; if (!hidden) { now = goal; flight = null; } }
    if (hidden) { cancelAnimationFrame(frameId); frameId = 0; } // the plain page is on top: draw nothing
    else if (!frameId) { last = performance.now(); frameId = requestAnimationFrame(frame); }
  };

  if (matchMedia('(hover: hover)').matches) {
    addEventListener('pointermove', e => { if (calm.matches) return; pointer = [e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2]; reachGoal = 1; tiltGoal = [...pointer]; wake(); }, { passive: true });
    root.addEventListener('pointerleave', () => { reachGoal = 0; tiltGoal = [0, 0]; wake(); });
  }
  document.addEventListener('focusin', e => { // tabbing into a step that isn't showing brings it into view
    const step = (e.target as Element).closest<HTMLElement>('.fly article'), c = chapters.find(x => x.steps.includes(step!));
    if (!step || !c) return;
    const i = chapters.indexOf(c), j = c.steps.indexOf(step);
    if (Math.round(goal.at) !== i || Math.round(goal.steps[i]) !== j) toStep(i, j, 'instant');
  });

  wake();
  createScene(canvas, '/img/tiles.webp').then(s => {
    if (!s) throw new Error('WebGL is not available');
    scene = s; now = goal = read(); wake();
    if (location.search === '?test') Object.assign(window, { __scene: s });
  }).catch(error => { // no usable graphics: show the ordinary layout instead
    console.warn(error);
    cancelAnimationFrame(frameId); root.classList.remove('scenic');
    all('.fly article').forEach(el => el.removeAttribute('style'));
    measure(); scrolled();
  });
  if (location.search === '?test') Object.assign(window, { __idle: () => !frameId && !queued && born === 1 || hidden });

  return { scrolled() { goal = read(); wake(); }, resized() { scene?.resize(); goal = read(); wake(); } };
}
