// Turns the files in src/content into the page's HTML while the site is being built, so the
// text is there before any script runs, for search engines and for visitors without JavaScript.
import { readFileSync } from 'node:fs';
import { marked, type Token } from 'marked';
import { CHAPTERS } from './chapters.ts';
import { chapterShades, cssVars, toHex } from './colour.ts';
import { startWith, type ChapterId } from './theme.ts';

const read = (file: string) => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'));
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

type Pic = { src: string; alt: string };
type Link = { label: string; url: string; icon?: string };
type Video = { id: string; title: string; seconds: number; label?: string };
type Any = any; // the content files are plain JSON; `npm run check` looks for missing pieces

export function render() {
  const [site, about, roles, work, education, recognition, community, people, stats, island, articles, talks, skills, icons, logo] =
    ['site', 'about', 'experience', 'projects', 'education', 'recognition', 'community', 'recommendations', 'stats', 'island', 'articles', 'talks', 'skills', 'icons', 'logo'].map(n => read(`./content/${n}.json`));
  const sizes: Record<string, [number, number]> = read('./generated/images.json');

  /* ---------- small pieces ---------- */
  const start = new Date(site.careerStart), now = new Date();
  const years = now.getFullYear() - start.getFullYear() - (now < new Date(now.getFullYear(), start.getMonth(), start.getDate()) ? 1 : 0);
  const text = (s: string) => esc(s).replace('{years}', `<span data-since="${site.careerStart}">${years}</span>`);
  const p = (s: string, cls = '') => `<p${cls && ` class="${cls}"`}>${text(s)}</p>`;
  const icon = (name?: string) => { if (!name) return ''; if (!icons[name]) throw new Error(`icons.json has no icon called ${name}`); return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="${icons[name]}"/></svg>`; };
  const link = (l: Link, cls = '') => `<a${cls && ` class="${cls}"`} href="${esc(l.url)}">${icon(l.icon)}${esc(l.label)}</a>`;
  const links = (l?: Link[]) => l ? `<p class="row">${l.map(x => link(x)).join('')}</p>` : '';
  const open = (id: string, label: string, cls = 'btn ghost') => `<a${cls && ` class="${cls}"`} href="#d-${id}" data-open>${label}</a>`;
  /** `wide` is how much of the window the picture fills on large screens, so the browser can pick the smaller file. */
  const img = (i: Pic, wide = '600px', cls = '') => {
    const s = sizes[i.src]; if (!s) throw new Error(`No picture called ${i.src} in media/`);
    const set = s[0] > 640 ? ` srcset="/img/${i.src}-640.webp 640w, /img/${i.src}.webp ${s[0]}w" sizes="(max-width: 759px) 100vw, ${wide}"` : '';
    return `<img${cls && ` class="${cls}"`} src="/img/${i.src}.webp"${set} width="${s[0]}" height="${s[1]}" alt="${esc(i.alt)}" loading="lazy" decoding="async">`;
  };
  const figure = (i: Pic, wide?: string) => `<figure>${img(i, wide)}<figcaption>${esc(i.alt)}</figcaption></figure>`;
  const clip = (v: Pic) => `<figure><video src="/video/${v.src}.mp4" poster="/video/${v.src}.webp" aria-label="${esc(v.alt)}" muted loop playsinline controls preload="none" data-clip></video><figcaption>${esc(v.alt)}</figcaption></figure>`;
  const length = (s: number) => { const m = Math.round(s / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`; };
  const youtube = (v: Video) => `<div class="yt"><a href="https://www.youtube.com/watch?v=${v.id}" data-youtube="${v.id}">${img({ src: `video-${v.id}`, alt: '' }, '30vw')}<span>Play: ${esc(v.title)} <span class="when">${length(v.seconds)}</span></span></a></div>`;
  /** Opens a panel and starts its first video. */
  const watch = (id: string, label: string, v: Video[], about: string) => `<a href="#d-${id}" data-open data-play>${label}<span class="sr">: ${esc(about)}</span></a> <span class="when">${length(v.reduce((s, x) => s + x.seconds, 0))}</span>`;

  const panels: string[] = [];
  const panel = (id: string, back: ChapterId, title: string, body: string, opts: { when?: string; org?: string; top?: string } = {}) => {
    panels.push(`<dialog id="d-${id}" aria-labelledby="t-${id}"><a class="btn close" href="#${back}" data-close>Close</a>${opts.top ?? ''}<div class="in">${opts.when ? p(opts.when, 'when') : ''}<h2 id="t-${id}">${esc(title)}</h2>${opts.org ? p(opts.org, 'org') : ''}${body}</div></dialog>`);
  };

  /** Paragraphs, and lists where the content file has a list inside the list. */
  const prose = (body: (string | string[])[]) => body.map(b => typeof b === 'string' ? p(b) : `<ul class="points">${b.map(i => `<li>${esc(i)}</li>`).join('')}</ul>`).join('');
  /** A Markdown file as a panel: the title and opening words, then every "## " part, folded until the visitor opens it. */
  const caseStudies = (file: string, back: ChapterId) => {
    const parts: Token[][] = [[]];
    for (const t of marked.lexer(readFileSync(new URL(`./content/${file}.md`, import.meta.url), 'utf8'))) {
      if (t.type === 'hr' || t.type === 'space') continue;
      if (t.type === 'heading' && t.depth === 2) parts.push([]);
      if (t.type === 'heading') t.depth++; // the panel's title is the h2
      parts.at(-1)!.push(t);
    }
    const inline = (t: Any) => marked.Parser.parseInline(t.tokens), only = (t: Any, kind: string) => t?.type === 'paragraph' && t.tokens.length === 1 && t.tokens[0].type === kind;
    const [[title, ...opening], ...studies] = parts, by = only(opening[0], 'strong') ? (opening.shift() as Any).tokens[0].text : '';
    const list = studies.filter(s => (s[0] as Any).text !== 'Contents').map(([name, ...rest]) => { // the folded list is the table of contents
      const dates = only(rest[0], 'em') ? `<p class="when">${inline((rest.shift() as Any).tokens[0])}</p>` : '', short = rest[0]?.type === 'blockquote' ? `<span>${inline((rest.shift() as Any).tokens[0])}</span>` : '';
      return `<li><details><summary><h3>${inline(name)}</h3>${short}</summary><div class="prose">${dates}${marked.parser(rest)}</div></details></li>`;
    });
    panel(file, back, (title as Any).text, `<div class="prose">${marked.parser(opening)}</div><ul class="cases">${list.join('')}</ul>`, { org: by });
  };
  /** The story and photos of a session. The first photo goes on top when it is wide. */
  const session = (id: string, title: string, s: Any, pages: Link[] = []) => {
    const photos: Pic[] = s.photos ?? [], wide = photos[0] && sizes[photos[0].src]?.[0] > sizes[photos[0].src]?.[1];
    panel(id, 'community', title, prose(s.body ?? []) + (s.videos ?? []).map(youtube).join('') + links(pages.length ? pages : undefined) + photos.slice(wide ? 1 : 0).map(i => figure(i)).join(''), { when: s.when, org: s.where ?? s.org, top: wide ? img(photos[0], '640px') : '' });
  };

  /* ---------- the 3D chapters: a stage that stays put while its steps change ---------- */
  const step = (body: string, attrs = '') => `<article${attrs}>${body}</article>`;
  const stage = (id: ChapterId, steps: string[], heading = '', extra = '') =>
    `<section id="${id}" class="fly" style="--n:${steps.filter(s => s.startsWith('<article')).length}"${heading ? ` aria-labelledby="h-${id}"` : ''}><div class="stage">${heading ? `<h2 class="sr" id="h-${id}">${heading}</h2>` : ''}${steps.join('')}${extra}</div></section>`;

  const intro = stage('intro', [step(`<h1 class="name"><span class="n1">${site.name[0]}</span> <span class="n2">${site.name[1]}</span></h1>
    <p class="role">${site.role.map(esc).join('<br>')}</p>${p(site.intro)}
    <div class="row"><a class="btn" href="#experience">See my experience</a><a class="btn ghost" href="${site.cv}">Download CV</a></div>`), '<div class="still" aria-hidden="true"></div>']);

  panel(about.panel.id, 'about', about.panel.title, about.panel.body.map((s: string) => p(s)).join('') + about.panel.videos.map(youtube).join(''), { top: img(site.photo, '640px', 'person') });
  const aboutHtml = stage('about', [
    step(`<p class="say">${text(about.lead)}</p>${open(about.panel.id, 'More about me')}`),
    step(`<h3>Services</h3>${p(about.servicesLead)}<dl class="list">${about.services.map((s: Any) => `<div><dt>${esc(s.name)}</dt><dd>${esc(s.text)}</dd></div>`).join('')}</dl>`),
    step(`<h3 class="sr">Skills</h3><ul class="big">${about.skills.map((s: string) => `<li>${esc(s)}</li>`).join('')}</ul><a class="btn ghost" href="#skills">See where I use them</a>`),
  ], 'About');

  const experience = stage('experience', roles.map((r: Any) => {
    const cases = r.cases ? open(r.cases.file, esc(r.cases.label)) : '';
    panel(r.id, 'experience', r.title, r.body.map((s: string) => p(s)).join('') + (cases && `<p class="row">${cases}</p>`) + links(r.links) + r.images.slice(1).map((i: Pic) => figure(i)).join(''), { when: r.when, org: r.org, top: img(r.images[0], '640px') });
    if (cases) caseStudies(r.cases.file, 'experience');
    return step(`${p(r.when, 'when')}<h3>${esc(r.title)}</h3>${p(r.org, 'org')}${p(r.lead)}<div class="row">${open(r.id, `Read about this role<span class="sr">: ${esc(r.title)}, ${esc(r.org)}</span>`)}${cases}</div>`, ` data-door="${esc(r.door)}" data-name="${esc(r.title)}"`);
  }), 'Experience', `<ol class="years" aria-label="Roles by year">${roles.map((r: Any, i: number) => `<li><button type="button" data-step="${i}"><b>${esc(r.door)}</b><span>${esc(r.title)}</span></button></li>`).join('')}</ol>`);

  /* ---------- the plain chapters: an ordinary page to browse ---------- */
  const section = (id: ChapterId, heading: string, body: string) => `<section id="${id}" aria-labelledby="h-${id}"><h2 id="h-${id}">${heading}</h2>${body}</section>`;
  const part = (heading: string, body: string, lead = '') => `<div class="part"><div class="lead"><h3>${heading}</h3>${lead && p(lead)}</div>${body}</div>`;

  // date on the left, a line down the middle, the story on the right
  const timeline = (entries: { when: string; during?: string; body: string }[]) => `<ol class="timeline">${entries.map(e => `<li><div class="date"><b>${esc(e.when)}</b>${e.during ? p(e.during, 'when') : ''}</div>${e.body}</li>`).join('')}</ol>`;
  const banner = (i: Pic) => `<div class="banner">${img(i, '80vw')}</div>`;

  /** Rows of square tiles drawn as dashed lines, which keeps hundreds of tiles down to a few characters. */
  const tiles = (rows: [x: number, y: number, count: number][]) => `<path d="${rows.map(([x, y, n]) => `M${x} ${y + 0.5}h${n}`).join('')}"/>`;

  const project = (r: Any) => {
    const screens: Pic[] = Array.from({ length: r.screens ?? 0 }, (_, i) => ({ src: `${r.id}-${i + 1}`, alt: `${r.title}, screen ${i + 1}` })), visit = r.url && { label: `Visit ${r.visit}`, url: r.url };
    const client = r.client ? `<p class="org">Client: ${r.clientUrl ? link({ label: r.client, url: r.clientUrl }) : esc(r.client)}</p>` : '', stack = r.stack ? p(`Tech stack: ${r.stack}`, 'stack') : '', role = r.role ? p(r.role) : '';
    const media = screens.map(i => `<figure>${img(i)}</figure>`).join('') + (r.videos ?? []).map(clip).join('') + (r.images ?? []).map((i: Pic) => figure(i)).join('');
    panel(r.id, 'work', r.title, `${client}${stack}${p(r.text)}${role}${links(r.links ?? (visit && [visit]))}${media}`, { when: `${r.when}${r.during ? `. ${r.during}` : ''}` });
    const date = `<span class="dated"><b>${esc(r.when)}</b>${r.during ? ` <span class="when">${esc(r.during)}</span>` : ''}</span>`;
    if (!r.client) return `<li><a href="#d-${r.id}" data-open>${date}<span class="what"><b>${esc(r.title)}</b> <span>${esc(r.short)}</span></span>${img({ src: r.cover, alt: '' }, '180px')}<i></i></a></li>`;
    return `<li class="project"><a class="shot" href="#d-${r.id}" data-open tabindex="-1" aria-hidden="true">${img({ src: r.cover, alt: '' }, '64vw')}</a><div>${date}<h3>${esc(r.title)}</h3>${client}</div>
      <div>${p(r.text)}${role}${stack}<div class="row">${open(r.id, `See ${screens.length} screens<span class="sr">: ${esc(r.title)}</span>`)}${visit ? link(visit) : ''}</div></div></li>`;
  };
  // client projects: grouped by the year they ended, and the year stays in view while its projects scroll past
  const lastYear = (r: Any): string => r.when.match(/\d{4}/g).at(-1), clients = work.projects.filter((r: Any) => r.client);
  const byYear = [...new Set<string>(clients.map(lastYear))].map(y => `<li><div class="year"><b>${y}</b></div><ol>${clients.filter((r: Any) => lastYear(r) === y).map(project).join('')}</ol></li>`).join('');

  /* GitHub and Stack Overflow numbers: saved by scripts/refresh.mjs, so visitors never contact either service */
  const { github, stackoverflow } = stats, num = (n: number) => n.toLocaleString('en-US'), PER = 5, WIDE = 4;
  const day = (s: string) => new Date(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const figures = (list: [string, string][]) => `<dl class="figures">${list.map(([n, what]) => `<div><dt>${what}</dt><dd>${n}</dd></div>`).join('')}</dl>`;
  const column = ([year, n]: [number, number]) => { // tiles fill up from the bottom, four to a row
    const count = Math.max(1, Math.round(n / PER)), rows = Math.ceil(count / WIDE);
    return `<li><b>${num(n)}<span class="sr"> in</span></b> <svg viewBox="0 0 ${WIDE} ${rows}" aria-hidden="true"><path d="${[0, 1, 2, 3].slice(0, count).map(x => `M${x + 0.5} ${rows}v-${Math.ceil((count - x) / WIDE)}`).join('')}"/></svg><span class="yr"><span>${String(year).slice(0, 2)}</span>${String(year).slice(2)}</span></li>`;
  };
  const most = Math.max(...stackoverflow.tags.map((t: Any) => t[1])), bar = ([tag, n]: [string, number]) => `<li><span>${esc(tag)}</span><svg viewBox="0 0 ${most} 1" aria-hidden="true">${tiles([[0, 0, n]])}</svg><b>${num(n)}</b></li>`;
  const best = (list: Any[], name: string, count: string) => `<ul class="best">${list.map(x => `<li><b>${num(x[count])}<span class="sr"> ${count}</span></b><a href="${esc(x.url)}">${esc(x[name])}</a></li>`).join('')}</ul>`;
  const { gold, silver, bronze } = stackoverflow.badges;
  const numbers = `<div class="two"><div><h4>${link({ label: 'GitHub', url: github.url })}</h4>${figures([[num(github.stars), 'stars'], [num(github.repositories), 'public repositories'], [num(github.followers), 'followers']])}
    <p class="when">Contributions per year. One tile is ${PER}.</p><ol class="columns" aria-label="Contributions per year">${github.years.map(column).join('')}</ol><p class="when">Repositories with the most stars</p>${best(github.top, 'name', 'stars')}</div>
    <div><h4>${link({ label: 'Stack Overflow', url: stackoverflow.url })}</h4>${figures([[num(stackoverflow.reputation), 'reputation'], [num(stackoverflow.answers), 'answers'], [num(gold + silver + bronze), `badges: ${gold} gold, ${silver} silver, ${bronze} bronze`]])}
    <p class="when">Answers by topic. One tile is one answer.</p><ol class="bars" aria-label="Answers by topic">${stackoverflow.tags.map(bar).join('')}</ol><p class="when">Answers with the most votes</p>${best(stackoverflow.top, 'title', 'votes')}</div></div><p class="when">Updated ${day(github.updated < stackoverflow.updated ? github.updated : stackoverflow.updated)}</p>`;

  const workHtml = section('work', 'Work', `${p(work.lead, 'intro')}<ol class="byyear">${byYear}</ol>${part('More projects', `<ol class="rows">${work.projects.filter((r: Any) => !r.client).map(project).join('')}</ol>`)}`);

  /* talks: a line each; the ones with a recording or photos open a panel */
  const everyTalk: Any[] = talks.talks;
  const details = (id: string, about: string) => open(id, `Photos and details<span class="sr">: ${esc(about)}</span>`, '');
  const talkPicture = (t: Any) => t.videos ? `video-${t.videos[0].id}` : `talk-${t.id}`;
  const talk = (t: Any) => {
    const pages = [t.slides && { label: 'Slides', url: t.slides }, t.code && { label: 'Code', url: t.code }, t.blog && { label: 'Article', url: t.blog }].filter(Boolean) as Link[], id = `talk-${t.id}`;
    if (t.videos || t.photos) session(id, t.title, t, pages);
    const picture = img({ src: talkPicture(t), alt: '' }, '190px');
    return `<li><b class="dated">${esc(t.when)}</b><div class="what"><b>${esc(t.title)}</b>${t.where ? p(t.where) : ''}<p class="row">${t.videos ? `<span>${watch(id, 'Watch', t.videos, t.title)}</span>` : t.photos ? details(id, t.title) : ''}${pages.map(l => `<a href="${esc(l.url)}">${l.label}<span class="sr">: ${esc(t.title)}</span></a>`).join('')}</p></div>
      <a class="thumb" href="${t.videos ? `#d-${id}" data-open data-play` : t.photos ? `#d-${id}" data-open` : `${t.slides}"`} tabindex="-1" aria-hidden="true">${picture}</a></li>`;
  };
  const earlier = everyTalk.slice(talks.shown), yearOf = (t: Any) => t.when.match(/\d{4}/)[0];
  const talksHtml = `<ol class="talks">${everyTalk.slice(0, talks.shown).map(talk).join('')}</ol><details><summary class="btn ghost"><span>Show ${earlier.length} earlier talks, ${yearOf(earlier.at(-1))} to ${yearOf(earlier[0])}</span><span>Hide earlier talks</span></summary><ol class="talks">${earlier.map(talk).join('')}</ol></details>
    <p class="row">${link({ label: 'Visit my YouTube channel', url: community.channel })}${link({ label: 'All slides on Speaker Deck', url: site.social.find((l: Link) => l.label === 'Speaker Deck').url })}</p>`;

  /* skills: choosing one shows where to see it at work. The choices are radio buttons, so it works without JavaScript; skills.ts lets the scroll choose too */
  const find = (list: Any[], id: string, what: string) => list.find(x => x.id === id) ?? (() => { throw new Error(`skills.json mentions ${what} "${id}", which does not exist`); })();
  const thing = (picture: string, name: string) => `${img({ src: picture, alt: '' }, '220px')}<span>${name}</span>`;
  const used = (u: Any) => { if (typeof u === 'string') { const r = find(work.projects, u, 'project'); return open(u, thing(r.cover, esc(r.title)), ''); } const r = find(roles, u.role, 'role'); return open(r.id, thing(r.images[0].src, esc(u.label)), ''); };
  const taught = (id: string) => { const t = find(everyTalk, id, 'talk'), body = thing(talkPicture(t), esc(t.title.replace(/^"(.+?)".*/, '$1').replace(/:.*/, ''))); return t.videos || t.photos ? open(`talk-${id}`, body, '') : `<a href="${t.slides}">${body}</a>`; };
  const written = (l: Any) => `<a href="${esc(l.url)}">${thing(l.image, esc(l.label))}</a>`;
  const answers = (tag: string): Link[] => { const n = stackoverflow.tags.find((t: Any) => t[0] === tag)?.[1]; return n ? [{ label: `${n} answers about ${tag}`, url: `https://stackoverflow.com/search?q=${encodeURIComponent(`user:5260872 [${tag}]`)}`, icon: 'stackoverflow' }] : []; };
  const group = (name: string, cls: string, items: string[]) => items.length ? `<div><h4>${name}</h4><ul class="${cls}">${items.map(i => `<li>${i}</li>`).join('')}</ul></div>` : '';
  const skill = (k: Any, i: number) => {
    const talked = group('Taught', 'small', k.taught.map(taught)) + group('Written about', 'small', k.written.map(written)), code: Link[] = [...k.answers.flatMap(answers), ...k.code.map((l: Link) => ({ ...l, icon: 'github' }))];
    return `<input class="sr" type="radio" name="skill" id="skill-${i}"${i ? '' : ' checked'}><label for="skill-${i}"><i></i><span>${esc(k.name)}</span></label><div class="proofs">${group('Used in', k.used.length > 3 ? 'covers many' : 'covers', k.used.map(used))}${talked && `<div class="duo">${talked}</div>`}${group(k.answers.length ? 'Answers and code' : 'Code', 'code', code.map(l => link(l)))}</div>`;
  };
  const skillsHtml = section('skills', 'Skills', `${p(skills.lead, 'intro')}<div class="track"><div class="pick" role="radiogroup" aria-label="Choose a skill to see where I used it" style="grid-template-rows:repeat(${skills.skills.length},auto) 1fr">${skills.skills.map(skill).join('')}</div></div>${part('Code and answers', numbers)}`);

  /* education: one line drawn to scale, a tile for every year; schools take turns below and above it */
  const span = education.schools.map((e: Any) => { const y = e.when.match(/\d{4}/g).map(Number); return [y[0], y.at(-1)] as [number, number]; });
  const from = Math.min(...span.map((s: Any) => s[0])), to = Math.max(...span.map((s: Any) => s[1]));
  const educationHtml = section('education', 'Education', `${p(education.lead, 'intro')}<ol class="line" style="--years:${to - from}">${education.schools.map((e: Any, i: number) => {
    const [a, b] = span[i];
    return `<li class="${i % 2 ? 'up' : 'down'}" style="--a:${a - from + 1};--n:${b - a}"><div class="entry"><p class="when">${esc(e.when)}</p><h3>${esc(e.title)}<br>${esc(e.subject)}</h3>${p(e.org, 'org')}${p(e.note)}</div></li>`;
  }).join('')}</ol>`);

  const film = (id: string, back: ChapterId, v: Video) => { panel(id, back, v.title, youtube(v)); return watch(id, v.label!, [v], v.title); };
  const award = (a: Any) => `<li>${img({ src: a.image, alt: `${a.title}, ${a.event}` }, a.top ? '26vw' : '20vw')}<b>${esc(a.title)}</b><span class="when">${esc(a.event)}</span>${a.text ? p(a.text) : ''}${a.video ? `<p>${film(`award-${a.image}`, 'recognition', a.video)}</p>` : ''}</li>`;
  const withPicture = (picture: Pic, body: string) => `<div class="entry pic">${img(picture, '20vw')}<div>${body}</div></div>`;
  const recognitionHtml = section('recognition', 'Recognition',
    part('Publications', `<p class="row">${link(recognition.profile, 'btn ghost')}</p>` + timeline(recognition.papers.map((r: Any) => ({ when: r.when, body: withPicture({ src: r.image, alt: '' }, `<h4>${esc(r.title)}</h4>${p(r.text)}<p class="row">${link({ label: 'Read the paper', url: r.url })}${r.video ? `<span>${film(`paper-${r.when}`, 'recognition', r.video)}</span>` : ''}</p>`) }))))
    + part('Awards', `${banner(recognition.banner)}<ul class="grid three">${recognition.awards.filter((a: Any) => a.top).map(award).join('')}</ul><ul class="grid four">${recognition.awards.filter((a: Any) => !a.top).map(award).join('')}</ul>`, recognition.awardsLead));

  /* outreach: a flat map; choosing a place shows its photos. Works without JavaScript: the places are radio buttons */
  const SEA = 24, places = community.places.map((l: Any) => ({ ...l, x: (l.lon - island.west) * island.squash / island.tile, y: (island.north - l.lat) / island.tile })), labels: number[] = places.map((l: Any) => l.y);
  for (let k = 0; k < 200; k++) for (let i = 1; i < labels.length; i++) { const near = 8.4 - (labels[i] - labels[i - 1]); if (near > 0) { labels[i] += near / 2; labels[i - 1] -= near / 2; } } // spread the names so each is easy to tap
  const f1 = (n: number) => +n.toFixed(1);
  const map = `<div class="map"><svg viewBox="${-SEA} 0 ${SEA + island.cols} ${island.rows}" aria-hidden="true">${tiles(island.land.flatMap((runs: [number, number][], y: number) => runs.map(([x, n]) => [x, y, n])))}
    ${places.map((l: Any, i: number) => `<g class="p${i}"><polyline points="-1,${f1(labels[i])} ${f1(l.x - 1.5)},${f1(labels[i])} ${f1(l.x)},${f1(l.y)}"/><rect x="${f1(l.x - 0.9)}" y="${f1(l.y - 0.9)}" width="1.8" height="1.8"/></g>`).join('')}</svg>
    <fieldset><legend class="sr">Choose a place to see its photos</legend>${places.map((l: Any, i: number) => `<label style="top:${(labels[i] / island.rows * 100).toFixed(1)}%"><input type="radio" name="place" id="at-${i}"${i ? '' : ' checked'}><span>${esc(l.name)}</span></label>`).join('')}</fieldset></div>`;
  const outreach = `<div class="out">${map}<div class="album">${places.map((l: Any, i: number) => `<div class="shots p${i}">${l.photos.map((x: Pic) => figure(x, '40vw')).join('')}</div>`).join('')}<div class="also">${community.gallery.map((x: Pic) => figure(x, '24vw')).join('')}</div></div></div>`;
  const chosen = `${places.map((_: Any, i: number) => `.out:has(#at-${i}:checked) .p${i}`).join()}{--on:1;display:grid}`;

  /* writing: the newest articles, collected by scripts/refresh.mjs. An article that is also in community.json keeps the words and picture from there */
  const mark = (url: string) => url.match(/[0-9a-f]{8,12}$/)?.[0] ?? url, picks: Any[] = community.articles;
  const article = (a: Any) => `<li>${a.image ? img({ src: a.image, alt: '' }, '26vw', 'wide') : '<div class="wide"></div>'}<a class="title" href="${esc(a.url)}">${esc(a.title)}</a>${a.date ? p(day(a.date), 'when') : ''}${a.text ? p(a.text) : ''}${a.also ? `<p>${link({ label: 'Also on Medium', url: a.also })}</p>` : ''}</li>`;
  const newest = (from: string, name: string, profile: string) => `<h4>${link({ label: name, url: site.social.find((l: Link) => l.label === profile).url })}</h4><ul class="grid three">${articles.latest.filter((a: Any) => a.from === from).map((a: Any) => article({ ...a, ...picks.find(x => mark(x.url) === mark(a.url)) })).join('')}</ul>`;
  const others = picks.filter(x => !articles.latest.some((a: Any) => mark(a.url) === mark(x.url)));
  const writing = newest('blog', 'Latest on my blog', 'Blog') + newest('medium', 'Latest on Medium', 'Medium') + (others.length ? `<h4>More articles</h4><ul class="grid three">${others.map(article).join('')}</ul>` : '');

  for (const v of community.volunteering) if (v.photos) session(v.id, v.title, v);
  const communityHtml = section('community', 'Community',
    part('Volunteering', timeline(community.volunteering.map((v: Any) => ({ when: v.when, body: withPicture(v.photos?.[0] ?? { src: v.image, alt: v.alt }, `<h4>${esc(v.title)}</h4>${p(v.org, 'org')}${p(v.text)}<p>${v.photos ? details(v.id, v.title) : link({ label: `Read more at ${new URL(v.url).hostname.replace('www.', '')}`, url: v.url })}</p>`) }))), community.volunteeringLead)
    + part('Outreach', banner(community.banner) + outreach, community.outreachLead)
    + part('Talks', talksHtml, talks.lead)
    + part('Writing', writing, community.writingLead)
    + part('Quality time', `<dl class="grid three">${community.elsewhere.map((e: Any) => `<div><dt>${link({ label: e.name, url: e.url })}</dt><dd>${esc(e.text)}</dd></div>`).join('')}</dl>`));

  const words = section('words', 'Recommendations', `<div class="quotes">${people.map((r: Any) => {
    if (!r.full.includes(r.short)) throw new Error(`The highlighted sentence is not part of ${r.name}'s recommendation`);
    return `<figure><blockquote>${text(r.full).replace(text(r.short), s => `<strong>${s}</strong>`)}</blockquote><figcaption>${img({ src: `person-${r.id}`, alt: '' })}<p><a href="${r.url}">${esc(r.name)}</a><br><span class="when">${r.at ? esc(r.role).replace(esc(r.at.name), n => link({ label: r.at.name, url: r.at.url }) || n) : esc(r.role)}</span></p></figcaption></figure>`;
  }).join('')}</div>`);

  const contact = `<section id="contact" aria-labelledby="h-contact"><figure class="me">${img(site.photo, '460px')}</figure><div class="hi"><h2 id="h-contact">Say hi</h2>${p(site.contactLead)}<a class="mail" href="mailto:${site.email}">${site.email}</a>
    <div class="row"><button class="btn" type="button" data-copy="${site.email}">Copy email</button>${link(site.social[0], 'btn ghost')}${link({ label: 'Download CV', url: site.cv }, 'btn ghost')}</div>
    <ul class="links">${site.social.slice(1).map((l: Link) => `<li>${link(l)}</li>`).join('')}</ul><p>${link({ label: site.address, url: site.mapUrl })}</p><p class="when">© ${esc(site.copyright)}</p></div></section>`;

  const nav = `<nav id="nav" aria-label="Chapters"><ol>${CHAPTERS.map(([id, name]) => `<li><a href="#${id}"><i></i><span>${name}</span></a></li>`).join('')}</ol><button id="side" type="button" aria-pressed="false"><i></i><span>Light colours</span></button><button id="menu" type="button" aria-expanded="false"><span>Intro</span><em aria-hidden="true">${CHAPTERS.map(() => '<u></u>').join('')}</em></button></nav>`;
  const logoHtml = `<div id="logo" aria-hidden="true"><svg viewBox="0 0 ${logo.width} ${logo.height}">${logo.strokes.map((d: string, i: number) => `<path d="${d}" style="--i:${i}"/>`).join('')}</svg></div>`; // shown for a moment when the page opens
  const body = `${logoHtml}${nav}<main>${intro}${aboutHtml}${experience}<div class="page">${workHtml}${skillsHtml}${educationHtml}${recognitionHtml}${communityHtml}${words}${contact}</div></main>${panels.join('')}`;

  /* ---------- colours and head ---------- */
  const first = chapterShades('intro', 0);
  const css = `:root{${cssVars(first)}}html.light{${cssVars(chapterShades('intro', 0, 'light'))}}` + CHAPTERS.map(([id]) => `html:not(.js) #${id}{${cssVars(chapterShades(id, 1))}}`).join('') + chosen;
  const person = { '@context': 'https://schema.org', '@type': 'Person', name: site.name.join(' '), alternateName: 'Nishan Chathuranga', url: site.url, jobTitle: roles[0].title, worksFor: { '@type': 'Organization', name: 'Xeynergy' }, alumniOf: 'University of Moratuwa', sameAs: site.social.map((l: Link) => l.url) };
  const meta = (k: string, v: string) => `<meta ${k.startsWith('og:') ? 'property' : 'name'}="${k}" content="${esc(v)}">`;
  const head = `<title>${esc(site.title)}</title>
${meta('description', site.description)}${meta('keywords', site.keywords)}${meta('author', site.name.join(' '))}${meta('theme-color', toHex(first.ground))}
<link rel="canonical" href="${site.url}">
${meta('og:type', 'website')}${meta('og:url', site.url)}${meta('og:site_name', site.name.join(' '))}${meta('og:title', site.title)}${meta('og:description', site.socialDescription)}${meta('og:image', `${site.url}og.jpg`)}${meta('og:image:width', '1200')}${meta('og:image:height', '630')}
${meta('twitter:card', 'summary_large_image')}${meta('twitter:title', site.title)}${meta('twitter:description', site.socialDescription)}${meta('twitter:image', `${site.url}og.jpg`)}
<script type="application/ld+json">${JSON.stringify(person).replace(/</g, '\\u003c')}</script>
<style>${css}</style>
<script>{let s;try{s=localStorage.getItem('side')}catch{}s||='${startWith}';if(s==='light'||s==='system'&&matchMedia('(prefers-color-scheme:light)').matches)document.documentElement.classList.add('light')}</script>`;
  return { head, body, ground: toHex(first.ground), name: site.name.join(' ') };
}
