// Brings in what lives on other sites, so that visitors never have to contact them:
//   src/content/stats.json     public GitHub and Stack Overflow numbers
//   src/content/articles.json  the newest articles from the blog and Medium, with pictures in media/article-*.webp
// The profiles are the ones linked in src/content/site.json. The deploy workflow runs this once a
// month; if a site doesn't answer, what is already saved is kept.
// GitHub is read through its command line tool: run `gh auth login` once to use this on your own computer.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const content = path.resolve(import.meta.dirname, '../src/content'), media = path.resolve(import.meta.dirname, '../media');
const read = name => { const f = path.join(content, `${name}.json`); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {}; };
const write = (name, data) => fs.writeFileSync(path.join(content, `${name}.json`), JSON.stringify(data, null, 2) + '\n');
const stats = read('stats'), articles = read('articles');
const profile = name => { const url = new URL(read('site').social.find(l => l.label === name).url); return { url: url.href, parts: url.pathname.split('/').filter(Boolean) }; };
const today = new Date().toISOString().slice(0, 10), sum = (list, f) => list.reduce((s, x) => s + f(x), 0);

const github = async () => {
  const { url, parts: [login] } = profile('GitHub');
  const ask = query => JSON.parse(execFileSync('gh', ['api', 'graphql', '-f', `query={user(login:"${login}"){${query}}}`], { encoding: 'utf8', timeout: 30000, stdio: ['ignore', 'pipe', 'pipe'] })).data.user;
  const u = ask(`followers{totalCount} all:repositories(privacy:PUBLIC,ownerAffiliations:OWNER){totalCount}
    own:repositories(first:100,privacy:PUBLIC,ownerAffiliations:OWNER,isFork:false,orderBy:{field:STARGAZERS,direction:DESC}){nodes{name url stargazerCount primaryLanguage{name}}}
    contributionsCollection{contributionYears}`);
  const years = [...u.contributionsCollection.contributionYears].sort();
  const per = ask(years.map(y => `y${y}:contributionsCollection(from:"${y}-01-01T00:00:00Z",to:"${y}-12-31T23:59:59Z"){contributionCalendar{totalContributions}}`).join(' '));
  return {
    updated: today, url, repositories: u.all.totalCount, followers: u.followers.totalCount, stars: sum(u.own.nodes, r => r.stargazerCount),
    years: years.map(y => [y, per[`y${y}`].contributionCalendar.totalContributions]),
    top: u.own.nodes.slice(0, 3).map(r => ({ name: r.name, url: r.url, stars: r.stargazerCount, language: r.primaryLanguage?.name ?? '' })),
  };
};

const stackoverflow = async () => {
  const { url, parts: [, id] } = profile('Stack Overflow');
  const ask = async what => {
    const r = await fetch(`https://api.stackexchange.com/2.3/${what}${what.includes('?') ? '&' : '?'}site=stackoverflow`, { signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error(`answered ${r.status}`);
    return r.json();
  };
  const plain = s => s.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  const [{ items: [user] }, { total }, { items: tags }, { items: best }] = await Promise.all([ask(`users/${id}`), ask(`users/${id}/answers?filter=total`), ask(`users/${id}/top-tags?pagesize=30`), ask(`users/${id}/answers?order=desc&sort=votes&pagesize=3`)]);
  const { items: questions } = await ask(`questions/${best.map(a => a.question_id).join(';')}`);
  const { gold, silver, bronze } = user.badge_counts;
  return {
    updated: today, url, reputation: user.reputation, answers: total, badges: { gold, silver, bronze },
    tags: tags.sort((a, b) => b.answer_count - a.answer_count).slice(0, 5).map(t => [t.tag_name, t.answer_count]),
    top: best.map(a => ({ title: plain(questions.find(q => q.question_id === a.question_id).title), url: `https://stackoverflow.com/a/${a.answer_id}`, votes: a.score })),
  };
};

/* ---------- articles ---------- */
const get = async url => { const r = await fetch(url, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error(`answered ${r.status}`); return r; };
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—', hellip: '…' };
const decode = t => t.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) => hex || dec ? String.fromCodePoint(hex ? parseInt(hex, 16) : Number(dec)) : NAMED[name] ?? all);
const plain = text => decode(text).replace(/\p{Extended_Pictographic}\uFE0F?/gu, '').replace(/\s+/g, ' ').replace(/ ([.,;:!?])(?= |$)/g, '$1').trim();
const words = html => plain(html.replace(/<[^>]+>/g, ' '));
/** The first real paragraph; a long one ends at a full sentence, or else at a word. */
const opening = html => {
  const text = [...html.matchAll(/<p[\s>][\s\S]*?<\/p>/g)].map(m => words(m[0])).find(t => t.length > 70) ?? '';
  const short = text.slice(0, 230), end = Math.max(...['. ', '? ', '! '].map(e => short.lastIndexOf(e)));
  return text.length <= 230 ? text : end > 70 ? short.slice(0, end + 1) : `${text.slice(0, 220).replace(/[\s,;:.]+\S*$/, '')}…`;
};
const safe = url => { const u = new URL(url); if (u.protocol !== 'https:') throw new Error(`not a web address: ${url}`); u.search = ''; return u.href; };
const picture = html => { const m = html.match(/<img[^>]+src="(https:[^"]+)"/); return m ? decode(m[1]) : ''; };

const blog = async () => {
  const { feed } = await (await get(new URL('/feeds/posts/default?alt=json&max-results=3', profile('Blog').url))).json();
  return feed.entry.map(e => ({
    title: plain(e.title.$t), url: safe(e.link.find(l => l.rel === 'alternate').href), date: e.published.$t.slice(0, 10), text: opening(e.content.$t),
    picture: picture(e.content.$t).replace(/\/(?:s\d+|w\d+-h\d+)[^/]*\/(?=[^/]*$)/, '/s1240/'), // the blog serves any size asked for
  }));
};
const medium = async () => {
  const xml = await (await get(new URL('/feed', profile('Medium').url))).text();
  const list = xml.split('<item>').slice(1).map(item => {
    const tag = name => item.match(new RegExp(`<${name}[^>]*>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${name}>`))?.[1] ?? '', html = tag('content:encoded');
    return { title: plain(tag('title')), url: safe(tag('link')), date: new Date(tag('pubDate')).toISOString().slice(0, 10), text: opening(html), picture: picture(html) };
  });
  if (!list.length) throw new Error('sent an empty list');
  return list;
};

/** Three from the blog, then the next three on Medium that aren't there yet; the same post on both sites counts once. */
const choose = ({ blog, medium }) => {
  const key = t => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(), same = (a, b) => { const [x, y] = [key(a.title), key(b.title)]; return x.startsWith(y) || y.startsWith(x); };
  const ours = blog.slice(0, 3);
  return [...ours.map(a => ({ from: 'blog', ...a, also: medium.find(m => same(a, m))?.url })), ...medium.filter(m => !ours.some(a => same(a, m))).slice(0, 3).map(a => ({ from: 'medium', ...a }))];
};
const slug = url => `article-${new URL(url).pathname.split('/').pop().replace(/\.html$|-[0-9a-f]{8,12}$/g, '').replace(/[^a-z0-9]+/gi, '-').slice(0, 48).replace(/-$/, '')}`;
/** Saves the pictures in media/ and removes those of articles that are no longer shown. */
const illustrate = async list => {
  const shown = await Promise.all(list.map(async ({ picture, ...a }) => {
    const name = slug(a.url), file = path.join(media, `${name}.webp`);
    if (picture && !fs.existsSync(file)) try { await sharp(Buffer.from(await (await get(picture)).arrayBuffer())).resize({ width: 1240, withoutEnlargement: true }).webp({ quality: 80 }).toFile(file); } catch (error) { warn(`no picture for “${a.title}” (${error.message})`); }
    return { ...a, image: fs.existsSync(file) ? name : '' };
  }));
  for (const f of fs.readdirSync(media)) if (f.startsWith('article-') && !shown.some(a => `${a.image}.webp` === f)) fs.rmSync(path.join(media, f));
  return shown;
};

/* ---------- fetch everything; keep what is saved when a site doesn't answer ---------- */
const warn = text => console.warn(process.env.GITHUB_ACTIONS ? `::warning::${text}` : text); // shows up on the workflow's page
const feeds = articles.feeds ?? {};
await Promise.all([[stats, { github, stackoverflow }], [feeds, { blog, medium }]].flatMap(([saved, sources]) => Object.entries(sources).map(async ([name, load]) => {
  try { saved[name] = await load(); console.log(`${name}: updated`); }
  catch (error) { if (!saved[name]) throw error; warn(`${name} could not be read, so the saved copy is used (${String(error.message).split('\n')[0]})`); }
})));
write('stats', { github: stats.github, stackoverflow: stats.stackoverflow });
write('articles', { latest: await illustrate(choose(feeds)), feeds: { blog: feeds.blog, medium: feeds.medium } });
