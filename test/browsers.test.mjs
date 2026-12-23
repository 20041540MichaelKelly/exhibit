// The same measurements in each browser engine that is installed. The rest are skipped.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { ENGINES, openBrowser, page } from '../src/page.mjs';

for (const engine of Object.keys(ENGINES)) test(`measuring and pressing work in ${engine}`, async (t) => {
  const browser = await openBrowser([process.cwd()], engine).catch(() => null); if (!browser) return t.skip('not installed here');
  const s = createServer((q, r) => { r.setHeader('content-type', 'text/html'); r.end('<!DOCTYPE html><html lang="en"><title>x</title><body style="margin:0;background:#fff"><button id="a" style="position:absolute;left:10px;top:10px;width:100px;height:40px;color:#fff;background:#125a9c" onclick="this.textContent=\'Done\'">Go</button><button id="b" style="position:absolute;left:10px;top:80px;width:100px;height:40px">Under</button><div style="position:fixed;left:0;right:0;top:70px;height:60px;background:#000"></div>'); }).listen(0, '127.0.0.1'); await new Promise((r) => s.on('listening', r));
  t.after(async () => { await browser.close(); s.close(); });
  const r = await page({ path: '/', viewport: [320, 568], steps: [{ click: '#a' }], expect: [{ that: 'text', of: '#a', is: 'Done' }, { that: 'covered', of: '#a', is: false }, { that: 'covered', of: '#b', is: true }, { that: 'width', of: '#a', is: 100 }, { that: 'contrast', of: '#a', gt: 4.5 }, { that: 'consoleErrors', is: 0 }] }, { browser, url: `http://127.0.0.1:${s.address().port}/` });
  assert.equal(r.error, null); assert.deepEqual(r.expect.filter((e) => !e.ok), []); assert.ok(r.picture.length > 100);
});
