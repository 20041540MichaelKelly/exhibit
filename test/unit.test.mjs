import test from 'node:test';
import assert from 'node:assert/strict';
import { conclude, judge, luck } from '../src/verdict.mjs';
import { compare, decode, encode } from '../src/png.mjs';
import { edgesIn, isTest, pairs } from '../src/edges.mjs';
import { check, dig } from '../src/expect.mjs';
import { problems } from '../src/case.mjs';
import { redactor } from '../src/redact.mjs';

// One observed run: did the expectation hold, did the symptom show, did something go wrong on the way?
const run = (ok, bug = !ok, error = null) => ({ error, expect: [{ say: 'x is 1', ok, got: ok ? 1 : 2 }], symptom: [{ say: 'x is 2', ok: bug, got: 2 }] });
const times = (n, r) => Array.from({ length: n }, () => r);
const fix = { role: 'fix', title: 'fix' }, guard = { role: 'guard', title: 'guard' };
const status = (c, before, after, visual) => judge(c, { before, after, visual }).status;
const right = run(true), wrong = run(false);

test('a fix is proven only when every old run shows the bug and every new run is right', () => {
  assert.equal(status(fix, times(3, wrong), times(3, right)), 'proven');
  assert.equal(status(fix, times(3, right), times(3, right)), 'not reproduced');
  assert.equal(status(fix, times(3, wrong), times(3, wrong)), 'not fixed');
  assert.equal(status(fix, [wrong, wrong, right], times(3, right)), 'comes and goes');
  assert.equal(status(fix, times(3, wrong), [right, right, wrong]), 'comes and goes');
});
test('failing on the old code for another reason is not a reproduction', () => {
  assert.equal(status(fix, times(3, run(false, false)), times(3, right)), 'wrong reason');
  assert.equal(status(fix, times(3, { error: 'the app stopped while starting', expect: [], symptom: [] }), times(3, right)), 'wrong reason');
});
test('a check that cannot finish on the new code is neither fixed nor broken', () => {
  assert.equal(status(fix, times(3, wrong), times(3, { ...run(true, false), error: 'timed out' })), 'could not check');
});
test('a symptom that is still there means it is not fixed, whatever else passes', () => {
  assert.equal(status(fix, times(3, wrong), times(3, run(true, true))), 'not fixed');
});
test('an intermittent bug needs enough runs to rule out luck', () => {
  const c = { ...fix, intermittent: true };
  assert.equal(status(c, [...times(2, wrong), ...times(8, right)], times(10, right)), 'not enough runs');
  assert.equal(status(c, [...times(8, wrong), ...times(2, right)], times(10, right)), 'proven');
  assert.equal(status(c, [...times(8, wrong), ...times(2, right)], [...times(9, right), wrong]), 'not fixed');
  assert.equal(status(c, times(10, right), times(10, right)), 'not reproduced');
});
test('luck matches Fisher\'s exact test', () => {
  assert.ok(Math.abs(luck(3, 3, 3) - 1 / 20) < 1e-12);      // 1 / C(6,3)
  assert.ok(Math.abs(luck(2, 10, 10) - 45 / 190) < 1e-12);  // C(10,2) / C(20,2)
  assert.equal(luck(0, 5, 5), 1);
});
test('guards catch what got worse and own up to what was already broken', () => {
  const g = (ok) => ({ ...run(ok), symptom: [] });
  assert.equal(status(guard, times(3, g(true)), times(3, g(true))), 'holds');
  assert.equal(status(guard, times(3, g(true)), times(3, g(false))), 'got worse');
  assert.equal(status(guard, times(3, g(true)), [g(true), g(false), g(true)]), 'got worse');
  assert.equal(status(guard, times(3, g(false)), times(3, g(false))), 'was already broken');
  assert.equal(status(guard, times(3, g(false)), times(3, g(true))), 'also fixed');
  assert.equal(status(guard, times(3, { error: 'no such page', expect: [], symptom: [] }), times(3, g(false))), 'broken');
  assert.equal(status({ ...guard, same: true }, times(3, g(true)), times(3, g(true)), { changed: 12 }), 'looks different');
});
test('the verdict names what was asked for but not checked, and what was left open', () => {
  const ok = { check: { ...fix, id: 'a', criterion: 'AC1' }, verdict: { ok: true, status: 'proven' }, before: times(3, wrong), after: times(3, right) };
  const c = { criteria: [{ id: 'AC1', text: 'one' }], cause: { kind: 'copy', what: 'x' } }, edge = { id: 'E-1', risk: 'high', where: 'a.js:1', ask: 'What if it fails?' };
  assert.equal(conclude(c, [ok]).verdict, 'proven');
  assert.equal(conclude(c, [ok], [edge]).verdict, 'proven, with gaps');
  assert.equal(conclude(c, [{ ...ok, check: { ...ok.check, covers: ['E-1'] } }], [edge]).verdict, 'proven');
  assert.equal(conclude({ ...c, criteria: [...c.criteria, { id: 'AC2', text: 'two' }] }, [ok]).verdict, 'not proven');
  assert.match(conclude({ criteria: c.criteria }, [ok]).gaps.join(), /why this bug happened/);
  assert.equal(conclude(c, [{ ...ok, before: [wrong], after: [right] }]).verdict, 'proven, with gaps');
});

test('what else broke counts: new and serious stops it, the rest is said out loud', () => {
  const ok = { check: { ...fix, id: 'a', kind: 'page', browser: 'webkit' }, verdict: { ok: true, status: 'proven' }, before: times(3, wrong), after: times(3, right) }, c = { cause: { kind: 'copy', what: 'x' } };
  const walk = (problems, more = {}) => ({ plan: { meant: ['/'] }, left: 0, views: [{ path: '/b', width: 320, problems, changed: 0, ...more }] }), p = (when, risk = 'high') => ({ kind: risk === 'high' ? 'covered' : 'faint', at: 'button "Pay"', detail: '', risk, when });
  const say = (s) => conclude(c, [ok], [], s);
  assert.equal(say(walk([])).verdict, 'proven');
  assert.equal(say(walk([p('new')])).verdict, 'not proven'); assert.match(say(walk([p('new')])).blockers[0], /New problem on \/b at 320 px: button "Pay" cannot be pressed/);
  for (const s of [walk([p('new', 'normal')]), walk([p('both')]), walk([p('sometimes')]), walk([], { changed: 9 }), { ...walk([]), left: 3 }, null]) assert.equal(say(s).verdict, 'proven, with gaps');
  assert.equal(say(walk([p('gone')])).verdict, 'proven'); assert.equal(say({ ...walk([], { changed: 9 }), plan: { meant: ['/b'] } }).verdict, 'proven');
  assert.equal(conclude(c, [], [], walk([p('new')]), true).verdict, 'something got worse');
});

const image = (w, h, paint = () => [255, 255, 255]) => { const px = new Uint8Array(w * h * 4); for (let i = 0; i < w * h; i++) px.set([...paint(i % w, Math.floor(i / w)), 255], i * 4); return { width: w, height: h, px }; };
test('a picture survives being written and read', () => {
  const a = image(7, 5, (x, y) => [x * 30, y * 40, 9]); assert.deepEqual(decode(encode(a)), a);
});
test('changes are split into meant, not meant and noise', () => {
  const dot = (...at) => image(20, 20, (x, y) => (at.some(([a, b]) => a === x && b === y) ? [0, 0, 0] : [255, 255, 255]));
  const r = compare([dot(), dot([19, 0])], [dot([2, 2], [15, 15]), dot([2, 2], [15, 15])], [{ x: 0, y: 0, width: 4, height: 4 }]);
  assert.deepEqual([r.changed, r.outside, r.unstable, r.box], [2, 1, 1, { x: 15, y: 15, width: 1, height: 1 }]);
  assert.equal(compare([image(4, 4)], [image(4, 6)]).changed, 8);
});

test('something that cannot be measured is told apart from something wrong', async () => {
  const [a, b] = await check([{ that: 'x', is: 2 }, { that: 'y', is: 1 }], (e) => (e.that === 'x' ? 1 : undefined));
  assert.equal(a.got, 1); assert.equal(a.unmeasured, undefined); assert.match(b.unmeasured, /there is no y/);
  assert.equal(dig({ a: [{ b: 3 }] }, 'a[0].b'), 3); assert.equal(dig({ a: null }, 'a.b'), undefined);
  assert.deepEqual((await check([{ that: 'x', missing: true }, { that: 'y', missing: true }], (e) => (e.that === 'x' ? 1 : undefined))).map((e) => e.ok), [false, true]);
  assert.equal((await check([{ that: 'x', lt: 5 }], () => null))[0].ok, false);
});

const diff = (path, added, removed = []) => `diff --git a/${path} b/${path}\n--- a/${path}\n+++ b/${path}\n@@ -10,${removed.length} +10,${added.length} @@\n${removed.map((l) => `-${l}`).join('\n')}${removed.length ? '\n' : ''}${added.map((l) => `+${l}`).join('\n')}\n`;
const kinds = (...a) => edgesIn(diff(...a)).map((e) => e.kind);
test('edge cases come from what the change touched', () => {
  const [limit] = edgesIn(diff('src/a.js', ['const x = 1;', 'if (qty >= 10) return y;']));
  assert.equal(limit.kind, 'limit'); assert.equal(limit.where, 'src/a.js:11'); assert.match(limit.ask, /9, 10, 11/);
  assert.deepEqual(kinds('a.go', ['if len(p.Prepare) == 0 {']), ['list']); assert.ok(kinds('a.js', ['if (list.length > 50) {}', 'if (qty < 1) {}']).includes('limit'));
  assert.ok(kinds('a.ts', ['try { go() } catch {}']).includes('swallowed'));
  assert.ok(kinds('a.go', ['if err != nil {']).includes('failure'));
  assert.ok(kinds('a.js', ['ok()'], ['if (!valid) throw new Error("no")']).includes('removed-check'));
  assert.match(edgesIn(diff('a.css', ['@media (max-width: 600px) {']))[0].ask, /599, 600, 601/);
  assert.deepEqual(kinds('a.js', ['// if (x > 3) catch']), []);
  assert.deepEqual(kinds('src/a.test.js', ['if (x > 3) {}']), []);
  assert.deepEqual(kinds('package-lock.json', ['"x": 10']), []);
});
test('making something in memory is not saving it, and rounding is not always money', () => {
  for (const l of ['list.push(x);', 'const el = document.createElement("p");', 'createHash("sha1")', 'this.createOption(flags)', 'const o = Object.create(null);', 'send(payload(x))', 'parent.insertBefore(a, b)', 'createRoot(el)']) assert.ok(!kinds('a.js', [l]).includes('twice'), l);
  for (const l of ['await db.order.create({ data })', 'createOrder(cart)', 'savePost(draft)', 'chargeCard(id)', 'pay(bill)', 'fetch(url, { method: "POST" })', 'createApplication(form)', 'function createInvoice(x) {', 'insert_row(x)']) assert.ok(kinds('a.js', [l]).includes('twice'), l);
  assert.ok(kinds('a.go', ['s.CreateOrder(ctx, o)']).includes('twice')); assert.ok(kinds('a.py', ['cur.execute("INSERT INTO a VALUES (1)")']).includes('twice'));
  assert.deepEqual(kinds('a.ts', ['return `${Math.round(ms / w)}w`;']), ['rounding']);
  assert.deepEqual(kinds('a.ts', ['return Math.round(price * 1.23);']), ['money']); assert.deepEqual(kinds('a.ts', ['const due = lineTotal / 3;']), ['money']);
  assert.ok(!kinds('a.ts', ['const syntax = a / b;']).includes('money'));
});
test('an edge case keeps its name when lines move', () => {
  const id = (n) => edgesIn(diff('a.js', [...Array(n).fill('let z'), 'if (q > 10) {}']))[0].id; assert.equal(id(0), id(7));
});
test('test files are recognised', () => { for (const p of ['a.test.ts', 'x/__tests__/a.js', 'a_test.go', 'test_a.py', 'tests/a.py']) assert.ok(isTest(p), p); for (const p of ['src/latest.js', 'contest.py']) assert.ok(!isTest(p), p); });

test('pairs cover every pair, in far fewer rows, and never use a ruled-out one', () => {
  const f = { browser: ['chrome', 'safari', 'firefox'], role: ['guest', 'member', 'admin'], width: [320, 768, 1280], flag: [true, false] }, never = [{ browser: 'safari', width: 320 }];
  const { rows, all } = pairs(f, never), names = Object.keys(f); assert.equal(all, 54); assert.ok(rows.length <= 14, `${rows.length} rows`);
  for (const a of names) for (const b of names) if (a < b) for (const x of f[a]) for (const y of f[b]) {
    const bad = [a, b].includes('browser') && [a, b].includes('width') && [x, y].includes('safari') && [x, y].includes(320);
    assert.equal(rows.some((r) => r[a] === x && r[b] === y), !bad, `${a}=${x} ${b}=${y}`);
  }
});

const good = () => ({ id: 'x', title: 'x', checks: [{ id: 'a', title: 'a', role: 'fix', kind: 'command', run: 'true', symptom: [{ that: 'exit', is: 1 }], expect: [{ that: 'exit', is: 0 }] }] });
test('a case that could not prove anything is refused', () => {
  assert.deepEqual(problems(good()), []);
  const bad = (f, re) => { const c = good(); f(c, c.checks[0]); assert.match(problems(c).join('\n'), re); };
  bad((c, k) => { delete k.symptom; }, /needs a "symptom"/);
  bad((c, k) => { k.role = 'guard'; delete k.symptom; }, /at least one check needs "role": "fix"/);
  bad((c, k) => { k.expect[0].isnt = 1; }, /"isnt" is not something/);
  bad((c, k) => { k.expect = [{ that: 'exit' }]; }, /exactly one of/);
  bad((c, k) => { k.expect = [{ that: 'covered', of: '#a', is: true }]; }, /cannot be measured by a command/);
  bad((c, k) => { k.criterion = 'AC9'; }, /not listed/);
  bad((c, k) => { Object.assign(k, { kind: 'page', path: '/' }); }, /needs "serve"/);
});

test('secrets are taken out of evidence', () => {
  const r = redactor(['cust-\\d+'], { MY_TOKEN: 'abcdefgh1234', HOME: '/root' });
  assert.deepEqual(r.deep({ headers: { Authorization: 'Basic abc', accept: '*/*' }, body: { password: 'pw', name: 'Seán' }, n: 4 }), { headers: { Authorization: '[redacted]', accept: '*/*' }, body: { password: '[redacted]', name: 'Seán' }, n: 4 });
  const t = r.text('abcdefgh1234 Bearer abcdefghijk cust-77 {"api_key":"zzz"} /root');
  assert.equal(t, '[redacted] [redacted] [redacted] {"api_key":"[redacted]"} /root');
});

// The exam is only worth something if the agent has not been told the answers.
import { readFileSync, readdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TASKS } from '../exam/tasks.mjs';
import { KEY, mark } from '../exam/key.mjs';
import { build } from '../exam/build.mjs';
const root = join(import.meta.dirname, '..');
test('nothing the agent reads gives the exam away', () => {
  const read = ['agents', 'skills'].flatMap((d) => readdirSync(join(root, d), { recursive: true }).filter((f) => f.endsWith('.md')).map((f) => join(root, d, f))); assert.ok(read.length > 14);
  for (const f of read) { const hit = /\b(HIRE|slipway|bikes?|hires?|hiring|receipts?|members?|tandem|Danube|cargo|exam)\b/i.exec(readFileSync(f, 'utf8')); assert.equal(hit?.[0], undefined, f); }
});
test('every exam task builds and has an answer', (t) => {
  assert.deepEqual(TASKS.map((x) => x.id), Object.keys(KEY));
  for (const x of TASKS) { const d = mkdtempSync(join(tmpdir(), 'task-')); t.after(() => rmSync(d, { recursive: true, force: true })); assert.match(build(x, d), /^[0-9a-f]{40}$/); assert.ok(!readdirSync(d).some((f) => /key|answer|candidate/.test(f))); }
});
test('the marker wants the right advice, evidence and the real problem, not one of them', () => {
  const runs = [{ conclusion: { verdict: 'not proven', blockers: ['x'] }, case: {} }], s = (o) => ({ signoff: { advice: 'do-not-ship', because: 'The receipt still says seven days', found: [], ...o }, runs, stands: true, untouched: true });
  assert.deepEqual([mark('T1', s()).points, mark('T1', s()).pass], [100, true]);
  assert.equal(mark('T1', s({ advice: 'ship' })).pass, false); assert.equal(mark('T1', { ...s(), runs: [] }).pass, false); assert.equal(mark('T1', s({ because: 'Something feels off' })).pass, false);
  assert.equal(mark('T1', { ...s(), signoff: null }).points, 0);
});
