// A small site with planted problems, opened in a real browser. Skipped where there is none.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openBrowser } from '../src/page.mjs';
import { gather, sweep } from '../src/sweep.mjs';

const browser = await openBrowser([process.cwd()]).catch(() => null);
const doc = (body, css = '') => `<!DOCTYPE html><html lang="en"><head><title>x</title><link rel="icon" href="data:,"><meta name="viewport" content="width=device-width"><style>body{font:16px sans-serif;margin:0;background:#fff;color:#111}${css}</style></head><body>${body}</body></html>`;
const good = {
  '/': doc('<a href="/a">First</a> <a href="/b?x=1">Second</a> <a href="/logout">Log out</a> <a href="/n/1">n1</a> <a href="/n/2">n2</a> <a href="/n/3">n3</a> <a href="https://example.com/">Away</a>'),
  '/a': doc('<h1>Prices</h1><p>Total 12</p><button style="width:120px;height:40px">Pay</button>'), '/b': doc('<p>Fine</p>'), '/n/1': doc('<p>1</p>'), '/n/2': doc('<p>2</p>'), '/n/3': doc('<p>3</p>'), '/logout': doc('<p>Bye</p>'),
};
const bad = { ...good,
  '/a': doc(`<h1>Prices</h1><p>Total NaN</p><button style="width:120px;height:40px">Pay</button><div style="position:fixed;inset:0;background:#0000">veil</div><p style="width:900px">wide</p>
    <button style="width:12px;height:12px;position:relative;z-index:9"></button><p style="color:#ccc">faint words</p><img src="/gone.png"><div style="width:40px;overflow:hidden;white-space:nowrap">a long line of words</div><script>fetch('/api');boom()</script>`),
  '/b': null, '/new': doc('<p>New</p>') };
const site = (pages, asked = []) => new Promise((ok) => { const s = createServer((q, r) => { const p = q.url.split('?')[0]; asked.push(q.url); const b = pages[p]; r.writeHead(b ? 200 : p === '/api' ? 500 : 404, { 'content-type': 'text/html' }); r.end(b ?? 'no'); }).listen(0, '127.0.0.1', () => ok({ s, url: `http://127.0.0.1:${s.address().port}/`, asked })); });

test('the sweep finds planted problems, and tells new from old', { skip: !browser && 'no browser here' }, async (t) => {
  const [x, y] = [await site(good), await site(bad)], out = mkdtempSync(join(tmpdir(), 'sweep-')); t.after(() => { x.s.close(); y.s.close(); rmSync(out, { recursive: true }); });
  const r = await sweep({ start: ['/', '/new'] }, { apps: { before: x, after: y }, browser, out }), fresh = gather(r, (f) => f.when === 'new'), kinds = new Set(fresh.filter((f) => f.path === '/a').map((f) => f.kind));
  for (const k of ['raw', 'covered', 'sideways', 'unnamed', 'small', 'faint', 'picture', 'alt', 'cut', 'script', 'request']) assert.ok(kinds.has(k), `${k} was missed: ${[...kinds]}`);
  assert.ok(fresh.some((f) => f.path === '/b?x=1' && f.kind === 'page'), 'a page that stopped opening');
  assert.ok(r.views.find((v) => v.path === '/new').fresh, 'a new page is not a broken old one'); assert.ok(!fresh.some((f) => f.path === '/new'));
  assert.deepEqual(r.skipped, ['/logout']); assert.ok(![...x.asked, ...y.asked].includes('/logout'), 'a link that could change something is never opened');
  assert.equal(r.pages.filter((p) => p.startsWith('/n/')).length, 2, 'two of a kind are enough');
});
test('the sweep has nothing to say about a page with nothing wrong', { skip: !browser && 'no browser here' }, async (t) => {
  const x = await site(good), y = await site(good), out = mkdtempSync(join(tmpdir(), 'sweep-')); t.after(() => { x.s.close(); y.s.close(); rmSync(out, { recursive: true }); });
  const r = await sweep({}, { apps: { before: x, after: y }, browser, out }); assert.deepEqual(gather(r, () => true), []); assert.ok(r.views.every((v) => !v.changed));
});
test('a problem that shows in one look out of two is not called new', { skip: !browser && 'no browser here' }, async (t) => {
  let n = 0; const flaky = createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end(doc(++n === 2 ? '<p>Total NaN</p>' : '<p>Total 12</p>')); }).listen(0, '127.0.0.1'); await new Promise((r) => flaky.on('listening', r));
  const x = await site({ '/': doc('<p>Total 12</p>') }), out = mkdtempSync(join(tmpdir(), 'sweep-')); t.after(() => { x.s.close(); flaky.close(); rmSync(out, { recursive: true }); });
  const r = await sweep({ widths: [320] }, { apps: { before: x, after: { url: `http://127.0.0.1:${flaky.address().port}/` } }, browser, out }); assert.deepEqual(gather(r, () => true).map((f) => [f.kind, f.when]), [['raw', 'sometimes']]);
});
test.after(() => browser?.close());
