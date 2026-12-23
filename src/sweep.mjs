// Walks the whole app, old version and new, and reports what nobody asked about: pages that broke,
// buttons that got covered, "NaN" on the screen. Problems on both versions are kept apart from new ones.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, SHARED } from './page.mjs';
import { compare, decode, encode } from './png.mjs';

export const KINDS = {
  page: { risk: 'high', say: 'the page does not open' },
  script: { risk: 'high', say: 'a script failed' },
  request: { risk: 'high', say: 'a request failed' },
  covered: { risk: 'high', say: 'cannot be pressed' },
  sideways: { risk: 'high', say: 'the page scrolls sideways' },
  raw: { risk: 'high', say: 'raw data shows on the page' },
  picture: { risk: 'high', say: 'a picture did not load' },
  cut: { risk: 'normal', say: 'text is cut off' },
  unnamed: { risk: 'normal', say: 'has no name for a screen reader' },
  alt: { risk: 'normal', say: 'a picture has no description' },
  faint: { risk: 'normal', say: 'text is hard to read' },
  small: { risk: 'normal', say: 'is too small to press reliably' },
  language: { risk: 'normal', say: 'the page does not say its language' },
};
export const DEFAULTS = { start: ['/'], follow: true, limit: 10, widths: [320, 1280], meant: [], steps: [] };
const LEAVE_ALONE = /log-?out|sign-?out|delete|remove|unsubscribe|cancel|destroy|\.(pdf|zip|csv|xlsx?|docx?|png|jpe?g|svg|mp4|ics|dmg|exe)$/i;

// Runs inside the page and looks at everything on it.
const LOOK = () => {
  const found = [], add = (kind, at, detail = '') => { if (found.filter((f) => f.kind === kind).length < 20) found.push({ kind, at, detail }); };
  const short = (s, n = 40) => { s = (s ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n)}…` : s; };
  const label = (el) => el.getAttribute('aria-label') || (el.getAttribute('aria-labelledby') ?? '').split(/\s+/).map((i) => i && document.getElementById(i)?.textContent).filter(Boolean).join(' ') || [...(el.labels ?? [])].map((l) => l.textContent).join(' ') || el.innerText || (['submit', 'button', 'reset'].includes(el.type) && el.value) || el.querySelector?.('img[alt]')?.alt || el.querySelector?.('svg title')?.textContent || el.title || el.placeholder || '';
  const word = (el) => ({ A: 'link', BUTTON: 'button', INPUT: ['submit', 'button'].includes(el.type) ? 'button' : 'field', TEXTAREA: 'field', SELECT: 'list', IMG: 'picture' })[el.tagName] ?? el.tagName.toLowerCase();
  const name = (el) => { const l = short(el.tagName === 'IMG' ? el.alt || el.getAttribute('src')?.split(/[/?]/).filter(Boolean).pop() : label(el)); return l ? `${word(el)} "${l}"` : `${word(el)} ${el.id ? `#${el.id}` : el.className && typeof el.className === 'string' ? `.${el.className.trim().split(/\s+/)[0]}` : `inside ${el.parentElement?.tagName.toLowerCase()}`}`; };
  const shown = (el) => { const r = el.getBoundingClientRect(); return r.width > 1 && r.height > 1 && (el.checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true }) ?? true) && !el.closest('[aria-hidden=true],[inert]'); };
  const all = [...document.body.querySelectorAll('*')].filter(shown).slice(0, 5000), controls = all.filter((e) => e.matches('a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button]') && !e.disabled);

  if (!document.documentElement.lang) add('language', 'the page');
  const over = document.documentElement.scrollWidth - document.documentElement.clientWidth;
  if (over > 1) { const wide = all.filter((e) => e.getBoundingClientRect().right > document.documentElement.clientWidth + 1).sort((a, b) => a.getBoundingClientRect().width - b.getBoundingClientRect().width)[0]; add('sideways', 'the page', `by ${over} px${wide ? `, because of ${name(wide)}` : ''}`); }

  for (const el of all) {
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' ').trim(), cs = getComputedStyle(el);
    if (!own || el.closest('script,style,noscript')) continue;
    const raw = /\[object \w+\]|\bInvalid Date\b|\bNaN\b|\bundefined\b|\{\{\s*[\w.]+\s*\}\}|\$\{\w+[\w.]*\}/.exec(own);
    if (raw && !el.closest('code,pre,kbd,samp')) add('raw', name(el), `"${raw[0]}"`);
    if (/hidden|clip/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 1 && cs.textOverflow !== 'ellipsis') add('cut', name(el));
    else if (/hidden|clip/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 2 && cs.webkitLineClamp === 'none') add('cut', name(el));
    const px = parseFloat(cs.fontSize), need = px >= 24 || (px >= 18.66 && Number(cs.fontWeight) >= 700) ? 3 : 4.5, c = window.__exhibitContrast(el);
    if (c.v !== undefined && c.v < need && !el.closest(':disabled,[aria-disabled=true]')) add('faint', name(el), `${c.v} to 1, and ${need} is the least it should be`);
  }
  for (const img of document.images) {
    if (img.complete && !img.naturalWidth && img.getAttribute('src')) add('picture', name(img));
    if (!img.hasAttribute('alt') && shown(img) && !/none|presentation/.test(img.getAttribute('role') ?? '')) add('alt', name(img));
  }
  for (const el of controls) {
    if (!label(el).trim()) add('unnamed', name(el));
    const r = el.getBoundingClientRect(), inline = getComputedStyle(el).display === 'inline';
    if (!inline && !['checkbox', 'radio', 'range'].includes(el.type) && (r.width < 24 || r.height < 24)) add('small', name(el), `${Math.round(r.width)} x ${Math.round(r.height)} px, and 24 is the least it should be`);
  }
  // Bring each control into view and ask the browser what is really under a finger there.
  for (const el of controls) {
    if (getComputedStyle(el).pointerEvents === 'none') continue;
    el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    const r = el.getClientRects()[0]; if (!r) continue;
    const x = r.left + r.width / 2, y = r.top + r.height / 2; if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
    const top = document.elementFromPoint(x, y);
    if (!top || top === el || el.contains(top) || top.contains(el) || top.closest('label')?.control === el || top.closest('dialog,[role=dialog],[aria-modal=true]')) continue;
    add('covered', name(el), `${name(top)} is on top of it`);
  }
  scrollTo(0, 0);
  const links = [...document.querySelectorAll('a[href]:not([download])')].map((a) => a.href);
  return { found, links };
};

export async function visit(context, url, path) {
  const p = await context.newPage(), found = [], add = (kind, at, detail) => found.push({ kind, at, detail }), own = new URL(url).origin;
  const where = (u) => u.startsWith(own) ? u.slice(own.length) : u;
  p.on('pageerror', (e) => add('script', 'the page', e.message.split('\n')[0].slice(0, 160)));
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  let open = 0, quiet = Date.now(); const done = () => { open--; quiet = Date.now(); };
  p.on('request', () => { open++; });
  p.on('requestfailed', (r) => { done(); if (r.url().startsWith(own) && r.failure()?.errorText !== 'net::ERR_ABORTED') add('request', `${r.method()} ${where(r.url())}`, r.failure()?.errorText); });
  p.on('requestfinished', async (r) => { const s = (await r.response().catch(() => null))?.status() ?? 0; done(); if (s >= 400 && r.url().startsWith(own) && !r.isNavigationRequest()) add('request', `${r.method()} ${where(r.url())}`, `answered ${s}`); });
  try {
    const res = await p.goto(new URL(path, url).href, { waitUntil: 'load', timeout: 20_000 }), status = res?.status() ?? 0;
    if (status >= 400) add('page', 'the page', `answered ${status}`);
    for (const end = Date.now() + 5_000; Date.now() < end && (open > 0 || Date.now() - quiet < 150);) await p.waitForTimeout(25);
    await p.evaluate(async () => { await document.fonts.ready; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); });
    const picture = await p.screenshot({ fullPage: true, animations: 'disabled', caret: 'hide' }).catch(() => null);
    const seen = status >= 400 ? { found: [], links: [] } : await p.evaluate(`(${LOOK})()`);
    return { status, found: [...found, ...seen.found], links: new URL(p.url()).origin === own ? seen.links : [], picture };
  } catch (e) {
    return { status: 0, found: [{ kind: 'page', at: 'the page', detail: e.message.split('\n')[0].slice(0, 160) }], links: [], picture: null };
  } finally { await p.close(); }
}

// /film/12 and /film/13 are the same kind of page, so two of a kind are enough.
const kindOf = (path) => path.replace(/\?.*/, '?').replace(/\d+|[0-9a-f]{8,}/gi, '#');
async function discover(contexts, plan) {
  const queue = [...plan.start], listed = new Set(queue), kinds = new Map(), pages = [], skipped = []; let left = 0;
  while (queue.length) {
    const path = queue.shift(), n = kinds.get(kindOf(path)) ?? 0;
    if (n >= 2 && !plan.start.includes(path)) continue;
    if (pages.length >= plan.limit) { left++; continue; }
    kinds.set(kindOf(path), n + 1); pages.push(path);
    if (!plan.follow) continue;
    for (const { context, url } of contexts) for (const href of (await visit(context, url, path)).links) {
      const u = new URL(href), next = u.pathname + u.search;
      if (u.origin !== new URL(url).origin || listed.has(next)) continue;
      listed.add(next); (LEAVE_ALONE.test(next) ? skipped : queue).push(next);
    }
  }
  return { pages, skipped, left };
}

const key = (f) => `${f.kind}\0${f.at}`;
// `apps` is { after } or { before, after }, each with a url. Every page is opened twice on each version,
// so that something that only happens sometimes is not mistaken for something new.
export async function sweep(plan, { apps, browser, out, red = (x) => x, storageState }) {
  plan = { ...DEFAULTS, ...plan }; const sides = Object.keys(apps), width = Math.max(...plan.widths), open = {};
  const context = async (side, w) => {
    const c = await browser.newContext({ viewport: { width: w, height: w < 600 ? 568 : 800 }, locale: 'en-IE', timezoneId: 'Europe/Dublin', reducedMotion: 'reduce', storageState });
    await c.addInitScript(SHARED);
    if (plan.steps.length) { const p = await c.newPage(); try { for (const s of [{ goto: plan.start[0] }, ...plan.steps]) await act(p, s, apps[side].url); await p.waitForTimeout(200); } catch (e) { throw new Error(`The sweep could not get started: ${e.message.split('\n')[0]}`); } finally { await p.close(); } }
    return c;
  };
  try {
    for (const side of sides) for (const w of plan.widths) open[`${side} ${w}`] = await context(side, w);
    const { pages, skipped, left } = await discover(sides.map((s) => ({ context: open[`${s} ${width}`], url: apps[s].url })), plan), views = [];
    mkdirSync(join(out, 'evidence', 'sweep'), { recursive: true });
    for (const [i, path] of pages.entries()) for (const w of plan.widths) {
      const seen = { before: [], after: [] };
      for (let n = 0; n < 2; n++) for (const s of sides) seen[s].push(await visit(open[`${s} ${w}`], apps[s].url, path));
      const fresh = seen.before[0]?.status >= 400 && seen.after[0].status < 400, problems = new Map();
      for (const [side, list] of Object.entries(seen)) list.forEach((v) => { for (const k of new Map(v.found.map((f) => [key(f), f])).values()) { const p = problems.get(key(k)) ?? { ...k, before: 0, after: 0 }; p[side]++; problems.set(key(k), p); } });
      const list = [...problems.values()].map(({ before, after, ...f }) => ({ ...f, risk: KINDS[f.kind].risk, when: sides.length === 1 ? (after === 2 ? 'now' : 'sometimes') : before && after ? 'both' : before ? 'gone' : after === 2 ? 'new' : 'sometimes' })).filter((f) => !(fresh && f.kind === 'page'));
      const view = { path, width: w, fresh, problems: list, changed: 0, total: 0 }, file = (s) => `evidence/sweep/${String(i + 1).padStart(2, '0')}-${w}-${s}.png`;
      const shots = (s) => seen[s].map((v) => v.picture).filter(Boolean);
      if (sides.length === 2 && !fresh && shots('before').length === 2 && shots('after').length === 2) {
        if (![...shots('before'), ...shots('after')].every((b, _, a) => b.equals(a[0]))) { const { picture, changed, total, box } = compare(shots('before').map(decode), shots('after').map(decode)); Object.assign(view, { changed, total, box }); if (changed) { view.pictures = { before: file('before'), after: file('after'), difference: file('difference') }; writeFileSync(join(out, view.pictures.before), shots('before')[0]); writeFileSync(join(out, view.pictures.after), shots('after')[0]); writeFileSync(join(out, view.pictures.difference), encode(picture)); } }
      }
      if (!view.pictures && shots('after')[0] && (sides.length === 1 || list.some((f) => f.when !== 'both'))) { view.pictures = { after: file('after') }; writeFileSync(join(out, view.pictures.after), shots('after')[0]); }
      views.push(view);
    }
    return red({ plan: { ...plan, steps: plan.steps.length }, pages, skipped, left, views });
  } finally { for (const c of Object.values(open)) await c.close(); }
}

// One line for each problem, however many widths it shows at.
export function gather(sweep, pick) {
  const by = new Map();
  for (const v of sweep.views) for (const f of v.problems) if (pick(f)) { const k = `${v.path}\0${key(f)}`, g = by.get(k) ?? { ...f, path: v.path, widths: [] }; g.widths.push(v.width); by.set(k, g); }
  return [...by.values()].map((g) => ({ ...g, say: `${g.path} at ${g.widths.join(' and ')} px: ${g.at === 'the page' ? '' : `${g.at} `}${KINDS[g.kind].say}${g.detail ? ` (${g.detail})` : ''}` }));
}
