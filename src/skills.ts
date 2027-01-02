// The list of skills. Click one to see its work, or scroll: the list holds still while the page
// goes through the skills one by one. Clicking moves the scroll position along, so the two always
// agree. Without this script, and in windows too small for the tallest skill, clicking still works.
// On phones each skill unfolds below its name instead, and the first one does so by itself.
import { clamp } from './scene/shapes.ts';

const EDGE = 24; // the least space above and below the list while it holds still

export function setupSkills(calm: MediaQueryList) {
  const track = document.querySelector<HTMLElement>('.track')!, pick = track.querySelector<HTMLElement>('.pick')!;
  const radios = [...pick.querySelectorAll<HTMLInputElement>('input')], labels = [...pick.querySelectorAll('label')], work = [...pick.querySelectorAll('.proofs')], last = radios.length - 1;
  const folds = matchMedia('(max-width: 759px)'); // phones, as in style.css
  let at = -1, step = 0, top = 0, goal = -1; // the skill shown; scroll distance per skill (0: does not follow the scroll); where the list holds; where a click is taking us

  const load = (i: number) => work[i]?.querySelectorAll('img').forEach(img => { img.loading = 'eager'; });
  const show = (i: number) => {
    if (i === at) return;
    const focused = radios.includes(document.activeElement as HTMLInputElement);
    at = i; radios[i].checked = true;
    if (focused) radios[i].focus({ preventScroll: true }); // the arrow keys go on from here
    for (const n of [i, i + 1, i + 2, i - 1]) load(n); // have the neighbours' pictures ready
  };
  const start = () => track.getBoundingClientRect().top + scrollY - top;

  const measure = () => {
    let tallest = 0;
    if (!folds.matches) { pick.style.minHeight = ''; pick.classList.add('all'); tallest = pick.offsetHeight; pick.classList.remove('all'); }
    step = tallest && tallest + EDGE * 2 <= innerHeight ? Math.round(clamp(innerHeight * 0.3, 200, 320)) : 0;
    top = Math.round((innerHeight - tallest) / 2);
    track.classList.toggle('holds', !!step);
    track.style.height = step ? `${tallest + step * last}px` : '';
    pick.style.top = `${top}px`; pick.style.minHeight = tallest ? `${tallest}px` : ''; // one height for all, so nothing below jumps
    if (folds.matches) { if (at < 0) radios.forEach(r => { r.checked = false; }); } // phones start with the eight names
    else if (!step) show(Math.max(0, radios.findIndex(r => r.checked)));
    follow();
  };
  const follow = () => {
    if (!step) return;
    if (goal >= 0) { if (Math.abs(scrollY - goal) > 2) return; goal = -1; }
    const y = scrollY - start();
    if (y > -innerHeight * 1.5) show(clamp(Math.round(y / step), 0, last)); // not before the visitor is near, to keep the first load small
  };

  radios.forEach((r, i) => { r.onchange = () => {
    show(i);
    if (!step) return;
    const y = scrollY - start(), holding = y >= 0 && y <= step * last;
    goal = Math.round(start() + step * i);
    if (Math.abs(scrollY - goal) <= 2) goal = -1;
    else scrollTo({ top: goal, behavior: holding || calm.matches ? 'instant' : 'smooth' });
  }; });
  labels.forEach((label, i) => { label.addEventListener('click', e => {
    hinted = true;
    if (!folds.matches) return;
    if (radios[i].checked) { e.preventDefault(); radios[i].checked = false; at = -1; return; } // a second tap closes it
    const before = label.getBoundingClientRect().top;
    if (before < 0 || before > innerHeight) return;
    // keep the tapped name where it is while the one above closes
    setTimeout(() => scrollBy({ top: label.getBoundingClientRect().top - before, behavior: 'instant' }));
  }); });

  // once the visitor stops at the list, the first skill unfolds: it shows what the rows do. Not on the way to
  // another chapter, which would then be somewhere else, and not on the way up, where it would push the text away
  let hinted = false, down = true, was = scrollY, resting = 0;
  const hint = () => {
    const y = labels[0].getBoundingClientRect().top;
    if (hinted || !folds.matches || at >= 0 || !down || y < 0 || y > innerHeight * 0.7) return;
    hinted = true; show(0);
  };
  const rest = () => { clearTimeout(resting); if (!hinted) resting = window.setTimeout(hint, 300); };

  addEventListener('scroll', () => { follow(); if (scrollY !== was) down = scrollY > was; was = scrollY; rest(); }, { passive: true });
  addEventListener('scrollend', () => { if (goal >= 0) { goal = -1; follow(); } });
  addEventListener('resize', measure);
  document.fonts.ready.then(measure);
  measure(); rest();
}
