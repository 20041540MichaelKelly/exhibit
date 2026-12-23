import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { bikes, book, bookings, cancel, left } from './lib/shop.mjs';
import { receipt } from './lib/receipt.mjs';

const PAGES = { '/': 'index.html', '/book': 'book.html', '/bookings': 'bookings.html', '/help': 'help.html' };
const TYPES = { html: 'text/html; charset=utf-8', css: 'text/css', js: 'text/javascript' };
const json = (res, [status, body]) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
const read = async (req) => { let s = ''; for await (const d of req) s += d; try { return JSON.parse(s); } catch { return {}; } };

createServer(async (req, res) => {
  const { pathname: path } = new URL(req.url, 'http://x'), one = /^\/api\/bookings\/(\d+)\/(receipt|cancel)$/.exec(path);
  if (path === '/api/bikes') return json(res, [200, bikes.map((b) => ({ ...b, left: left(b) }))]);
  if (path === '/api/bookings' && req.method === 'POST') return json(res, await book(await read(req)));
  if (path === '/api/bookings') return json(res, [200, bookings]);
  if (one?.[2] === 'cancel' && req.method === 'POST') return json(res, cancel(one[1]));
  if (one?.[2] === 'receipt') {
    const b = bookings.find((x) => x.id === Number(one[1]));
    if (!b) return json(res, [404, { error: 'No such booking.' }]);
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' }); return res.end(receipt(b, bikes.find((x) => x.id === b.bike)));
  }
  const file = PAGES[path] ?? (/^\/[\w-]+\.(css|js)$/.test(path) ? path.slice(1) : null);
  try { const body = readFileSync(new URL(`public/${file}`, import.meta.url)); res.writeHead(200, { 'content-type': TYPES[file.split('.').pop()] }); res.end(body); } catch { res.writeHead(404, { 'content-type': TYPES.html }); res.end('<!DOCTYPE html><html lang="en"><title>Not found</title><p>There is no page here.</p></html>'); }
}).listen(process.env.PORT ?? 3000);
