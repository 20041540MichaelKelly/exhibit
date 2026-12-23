// Opens a page of one version in a real browser, follows the steps, measures it and takes its picture.
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { check, CannotMeasure } from './expect.mjs';

export async function findPlaywright(dirs) {
  const roots = [...dirs, import.meta.dirname];
  try { roots.push(join(execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim(), '..')); } catch { /* npm is optional */ }
  for (const root of roots) for (const name of ['playwright', 'playwright-core', '@playwright/test']) {
    for (const base of [join(root, 'x.js'), join(root, 'node_modules', 'x.js')]) try { const m = createRequire(base)(name); if (m.chromium) return m; } catch { /* look in the next place */ }
  }
  throw new Error('Page checks need Playwright. Run: npm i -D playwright && npx playwright install chromium');
}
export const ENGINES = { chromium: 'Chromium', firefox: 'Firefox', webkit: 'WebKit (Safari\'s engine)' };
export async function openBrowser(dirs, engine = 'chromium') {
  const playwright = await findPlaywright(dirs), executablePath = (engine === 'chromium' && process.env.EXHIBIT_BROWSER) || undefined;
  try { return await playwright[engine].launch({ executablePath }); } catch (first) {
    if (engine === 'chromium') try { return await playwright.chromium.launch({ channel: 'chrome' }); } catch { /* say how to get one */ }
    throw new Error(`${ENGINES[engine]} could not be started. Run: npx playwright install ${engine}\n${first.message.split('\n')[0]}`);
  }
}

const STEP_WAIT = 5_000;
export async function act(page, s, url) {
  const [verb] = Object.keys(s).filter((k) => k in VERBS), v = s[verb];
  for (let i = 0; i < (s.times ?? 1); i++) await VERBS[verb](page, v, url);
}
const loc = (page, sel) => page.locator(sel).first();
const VERBS = {
  goto: (p, v, url) => p.goto(new URL(v, url).href, { waitUntil: 'load' }),
  click: (p, v) => loc(p, v).click({ timeout: STEP_WAIT }),
  dblclick: (p, v) => loc(p, v).dblclick({ timeout: STEP_WAIT }),
  hover: (p, v) => loc(p, v).hover({ timeout: STEP_WAIT }),
  fill: (p, [sel, text]) => {
    if (text?.env && !process.env[text.env]) throw new Error(`$${text.env} is not set`); // a test password belongs in the environment, not in a case file
    return loc(p, sel).fill(text?.env ? process.env[text.env] : text, { timeout: STEP_WAIT });
  },
  select: (p, [sel, option]) => loc(p, sel).selectOption(option, { timeout: STEP_WAIT }),
  press: (p, v) => p.keyboard.press(v),
  waitFor: (p, v) => loc(p, v).waitFor({ timeout: STEP_WAIT }),
  wait: (p, v) => p.waitForTimeout(v),
  scrollTo: (p, v) => (typeof v === 'number' ? p.evaluate((y) => window.scrollTo(0, y), v) : loc(p, v).scrollIntoViewIfNeeded({ timeout: STEP_WAIT })),
  back: (p) => p.goBack(),
  reload: (p) => p.reload(),
  offline: (p, v) => p.context().setOffline(v),
};
export const STEPS = Object.keys(VERBS);

// Runs inside the page. Text against what is behind it, as WCAG works it out, or why it cannot be told.
const CONTRAST = (el) => {
  const rgb = (c) => { const m = /^rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?\)$/.exec(c); return m && { c: [+m[1], +m[2], +m[3]], a: m[4] === undefined ? 1 : +m[4] }; };
  const fg = rgb(getComputedStyle(el).color); let bg = null;
  for (let n = el; n; n = n.parentElement) { const s = getComputedStyle(n); if (s.backgroundImage !== 'none') return { why: 'there is a picture or gradient behind it' }; const b = rgb(s.backgroundColor); if (!b || (b.a > 0 && b.a < 1) || s.opacity !== '1') return { why: 'something behind it is see-through' }; if (b.a === 1) { bg = b; break; } }
  if (!fg || fg.a !== 1) return { why: 'its colour is see-through' };
  const lum = ({ c }) => { const [R, G, B] = c.map((x) => { x /= 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * R + 0.7152 * G + 0.0722 * B; };
  const [hi, lo] = [lum(fg), lum(bg ?? { c: [255, 255, 255] })].sort((a, b) => b - a);
  return { v: Math.floor(((hi + 0.05) / (lo + 0.05)) * 100) / 100 };
};
export const SHARED = `window.__exhibitContrast = ${CONTRAST}`;

// Runs inside the page, on one element.
const PROBE = (el, { that, prop, name }) => {
  const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
  const onScreen = r.width > 0 && r.height > 0 && r.left < innerWidth && r.right > 0 && r.top < innerHeight && r.bottom > 0;
  const round = (n) => Math.round(n * 10) / 10;
  if (that === 'attr') return { v: el.getAttribute(name) };
  if (that === 'style') return { v: cs.getPropertyValue(prop) };
  if (that === 'focused') return { v: document.activeElement === el };
  if (['x', 'y', 'width', 'height', 'right', 'bottom'].includes(that)) return { v: round(r[that]) };
  if (that === 'clipped') return { v: el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1 };
  if (that === 'inViewport') return { v: onScreen && r.left >= -0.5 && r.top >= -0.5 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5 };
  if (that === 'lines') {
    const range = document.createRange(); range.selectNodeContents(el);
    const tops = []; for (const q of range.getClientRects()) if (q.width && !tops.some((t) => Math.abs(t - q.bottom) < q.height / 2)) tops.push(q.bottom);
    return { v: tops.length };
  }
  if (that === 'covered') { // can someone reach it? Asks the browser what is on top at five points
    if (!onScreen) return { why: 'it is outside the visible part of the page; scroll to it first' };
    const pts = [[0.5, 0.5], [0.15, 0.2], [0.85, 0.2], [0.15, 0.8], [0.85, 0.8]].map(([a, b]) => [r.left + r.width * a, r.top + r.height * b]).filter(([x, y]) => x >= 0 && y >= 0 && x < innerWidth && y < innerHeight);
    const hidden = pts.filter(([x, y]) => { const t = document.elementFromPoint(x, y); return !(t && (t === el || el.contains(t) || t.contains(el) && getComputedStyle(el).pointerEvents === 'none')); });
    return { v: hidden.length > 0 };
  }
  if (that === 'contrast') return window.__exhibitContrast(el);
  return { why: `an element has no "${that}"` };
};
export const THAT = /^(error|text|count|visible|value|attr|style|x|y|width|height|right|bottom|lines|clipped|covered|inViewport|overlaps|contrast|focused|title|url|overflowX|consoleErrors|failedRequests|requests)$/;
const NEEDS_NO_ELEMENT = ['error', 'title', 'url', 'overflowX', 'consoleErrors', 'failedRequests', 'requests'];

export async function page(c, ctx) {
  const [width, height] = c.viewport ?? [1280, 800];
  const context = await ctx.browser.newContext({
    viewport: { width, height }, deviceScaleFactor: c.scale ?? 1, locale: c.locale ?? 'en-IE', timezoneId: c.timezone ?? 'Europe/Dublin',
    colorScheme: c.colorScheme ?? 'light', reducedMotion: 'reduce', hasTouch: !!c.touch, extraHTTPHeaders: c.headers, storageState: c.storageState,
  });
  await context.addInitScript(SHARED);
  const p = await context.newPage(), consoleErrors = [], requests = []; let open = 0, quietSince = Date.now(), error = null;
  p.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  p.on('pageerror', (e) => consoleErrors.push(String(e.message)));
  p.on('dialog', (d) => d.accept().catch(() => {}));
  p.on('request', () => { open++; });
  const settle = (r, status) => { open--; quietSince = Date.now(); requests.push({ method: r.method(), url: r.url().replace(ctx.url, ''), status }); };
  p.on('requestfinished', async (r) => settle(r, (await r.response().catch(() => null))?.status() ?? 0));
  p.on('requestfailed', (r) => settle(r, r.failure()?.errorText ?? 'failed'));
  try {
    if (c.clock) await p.clock.setFixedTime(new Date(c.clock));
    for (const m of c.mock ?? []) await p.route(m.url, async (route) => {
      if (m.delay) await new Promise((r) => setTimeout(r, m.delay));
      if (m.abort) return route.abort(m.abort === true ? 'failed' : m.abort);
      if (m.status || m.json !== undefined || m.body !== undefined) return route.fulfill({ status: m.status ?? 200, ...(m.json !== undefined ? { json: m.json } : { body: m.body ?? '' }) });
      return route.continue();
    });
    for (const s of [{ goto: c.path }, ...(c.steps ?? [])]) try { await act(p, s, ctx.url); } catch (e) {
      const reason = /intercepts pointer events/.test(e.message) ? `something else on the page is on top of it: ${/<[^>]+>[^\n]*intercepts pointer events/.exec(e.message)?.[0] ?? ''}` : e.message.split('\n')[0];
      error = `could not do ${JSON.stringify(s)}: ${reason}`; break;
    }
    // Wait until the network has been quiet for a moment, then let the page draw.
    for (const end = Date.now() + (c.settle ?? 5_000); Date.now() < end && (open > 0 || Date.now() - quietSince < 150);) await p.waitForTimeout(25);
    await p.evaluate(async () => { await document.fonts.ready; await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); });

    const measure = async (e) => {
      if (e.that === 'error') return error ?? '';
      if (e.that === 'title') return p.title();
      if (e.that === 'url') return p.url().replace(ctx.url, '/');
      if (e.that === 'overflowX') return p.evaluate(() => Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth));
      if (e.that === 'consoleErrors') return consoleErrors.length;
      if (e.that === 'failedRequests') return requests.filter((r) => typeof r.status === 'string' || r.status >= 400).length;
      if (e.that === 'requests') return requests.filter((r) => `${r.method} ${r.url}`.includes(e.to)).length;
      const all = p.locator(e.of), n = await all.count();
      if (e.that === 'count') return n;
      if (e.that === 'visible') return n > 0 && all.first().isVisible();
      if (!n) throw new CannotMeasure(`nothing on the page matches ${e.of}`);
      const el = all.first();
      if (e.that === 'text') return (await el.innerText()).trim();
      if (e.that === 'value') return el.inputValue({ timeout: 500 });
      if (e.that === 'overlaps') {
        const [a, b] = [await el.boundingBox(), await p.locator(e.with).first().boundingBox({ timeout: 500 })];
        if (!a || !b) throw new CannotMeasure('one of the two is not displayed');
        return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
      }
      const r = await el.evaluate(PROBE, { that: e.that, prop: e.prop, name: e.name });
      if (r.why) throw new CannotMeasure(r.why);
      return r.v;
    };
    const expect = await check(c.expect, measure), symptom = await check(c.symptom, measure);
    const picture = await p.screenshot({ fullPage: !!c.fullPage, animations: 'disabled', caret: 'hide', mask: (c.mask ?? []).map((m) => p.locator(m)), maskColor: '#8a97a3' });
    const regions = [];
    for (const sel of [c.region ?? []].flat()) for (const el of await p.locator(sel).all()) { const b = await el.boundingBox(), s = c.scale ?? 1, down = c.fullPage ? await p.evaluate(() => scrollY) : 0; if (b) regions.push({ x: b.x * s, y: (b.y + down) * s, width: b.width * s, height: b.height * s }); }
    return { error, expect, symptom, picture, regions, record: { path: c.path, viewport: [width, height], consoleErrors, requests } };
  } finally { await context.close(); }
}
export const needsElement = (that) => !NEEDS_NO_ELEMENT.includes(that);
