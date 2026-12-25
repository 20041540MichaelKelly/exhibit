// Whole runs against small git repositories. No browser is needed here; demo/run.sh covers that.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CLI = join(import.meta.dirname, '..', 'src', 'cli.mjs');
const git = (dir, ...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...a], { cwd: dir, encoding: 'utf8' }).trim();
const ex = (dir, ...a) => { const r = spawnSync('node', [CLI, ...a], { cwd: dir, encoding: 'utf8' }); return { code: r.status, out: r.stdout + r.stderr }; };
function repo(t) {
  const dir = mkdtempSync(join(tmpdir(), 'exhibit-test-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  git(dir, 'init', '-q', '-b', 'main'); writeFileSync(join(dir, 'add.mjs'), 'export const add = (a, b) => a - b;\n'); writeFileSync(join(dir, '.gitignore'), '.exhibit/runs/\nout*/\n');
  git(dir, 'add', '-A'); git(dir, 'commit', '-qm', 'first'); return dir;
}
const run = "node -e \"import('./add.mjs').then(m => console.log(m.add(2, 1)))\"";
const theCase = (more = {}) => ({ id: 'add', title: 'It takes away', before: { ref: 'main' }, after: { ref: 'WORKTREE' }, checks: [{ id: 'sum', title: 'Two and one is three', role: 'fix', kind: 'command', run, symptom: [{ that: 'stdout', is: '1' }], expect: [{ that: 'stdout', is: '3' }] }], ...more });
const save = (dir, c) => writeFileSync(join(dir, 'case.json'), JSON.stringify(c));

test('stopped half way, it leaves nothing running and nothing behind', async (t) => {
  const dir = repo(t), own = mkdtempSync(join(tmpdir(), 'exhibit-own-')), pid = join(own, 'pid'); t.after(() => rmSync(own, { recursive: true, force: true }));
  const c = theCase(); c.checks[0].run = `node -e "require('fs').writeFileSync('${pid}', String(process.pid)); setInterval(() => {}, 1e6)"`; save(dir, c);
  const p = spawn('node', [CLI, 'prove', 'case.json', '--out', 'out'], { cwd: dir, env: { ...process.env, TMPDIR: own }, stdio: 'ignore' });
  for (let i = 0; !existsSync(pid) && i < 200; i++) await new Promise((r) => setTimeout(r, 100));
  const child = readFileSync(pid, 'utf8'), ended = new Promise((r) => p.on('exit', r)); p.kill('SIGTERM');
  assert.equal(await ended, 143); await new Promise((r) => setTimeout(r, 200));
  assert.match(spawnSync('ps', ['-o', 'stat=', '-p', child], { encoding: 'utf8' }).stdout.trim(), /^(Z.*)?$/); assert.deepEqual(readdirSync(own).filter((f) => f.startsWith('exhibit-')), []);
});

test('uncommitted work can be proven without touching the repository', (t) => {
  const dir = repo(t); writeFileSync(join(dir, 'sum.mjs'), 'export const add = (a, b) => a + b;\n'); writeFileSync(join(dir, 'add.mjs'), "export { add } from './sum.mjs';\n"); save(dir, theCase());
  const before = [git(dir, 'status', '--porcelain'), git(dir, 'rev-parse', 'HEAD'), git(dir, 'branch', '-a')];
  const r = ex(dir, 'prove', 'case.json', '--out', 'out'); assert.equal(r.code, 0, r.out); assert.match(r.out, /PROVEN/);
  assert.deepEqual([git(dir, 'status', '--porcelain'), git(dir, 'rev-parse', 'HEAD'), git(dir, 'branch', '-a')], before);
  assert.equal(git(dir, 'worktree', 'list').split('\n').length, 1);
  for (const f of ['report.html', 'report.md', 'results.json', 'manifest.json', 'evidence/sum/before-1.json']) assert.ok(existsSync(join(dir, 'out', f)), f);
  assert.equal(ex(dir, 'prove', 'case.json', '--out', 'out').code, 2, 'evidence is never overwritten');
});

test('an edit made in the same second, to the same size, is not missed', async (t) => {
  const { commitOf } = await import('../src/git.mjs');
  for (let i = 0; i < 12; i++) {
    const dir = repo(t); writeFileSync(join(dir, 'add.mjs'), 'export const add = (a, b) => a + b;\n'); await new Promise((r) => setTimeout(r, i * 90));
    assert.match(git(dir, 'show', `${commitOf(dir, 'WORKTREE').commit}:add.mjs`), /a \+ b/);
  }
});

test('edited evidence is caught, and so is an edited verdict with a fresh seal', async (t) => {
  const dir = repo(t); writeFileSync(join(dir, 'add.mjs'), 'export const add = (a, b) => a * b;\n'); save(dir, theCase());
  assert.equal(ex(dir, 'prove', 'case.json', '--out', 'out').code, 1); assert.equal(ex(dir, 'verify', 'out').code, 0);
  const p = join(dir, 'out', 'results.json'), j = JSON.parse(readFileSync(p)); j.conclusion.verdict = 'proven'; j.results[0].verdict = { status: 'proven', ok: true, why: '' }; writeFileSync(p, JSON.stringify(j));
  assert.match(ex(dir, 'verify', 'out').out, /results.json was changed/);
  (await import('../src/seal.mjs')).seal(join(dir, 'out'));
  const r = ex(dir, 'verify', 'out'); assert.equal(r.code, 1); assert.match(r.out, /observations say not fixed/);
});

test('a new test file can be carried back to the old code', (t) => {
  const dir = repo(t); writeFileSync(join(dir, 'add.mjs'), 'export const add = (a, b) => a + b;\n');
  writeFileSync(join(dir, 'add.test.mjs'), "import test from 'node:test'; import assert from 'node:assert'; import { add } from './add.mjs'; test('adds', () => assert.equal(add(2, 1), 3));\n");
  const check = { id: 'own', title: 'The new test', role: 'fix', kind: 'command', run: 'env -u NODE_TEST_CONTEXT node --test --test-reporter=tap add.test.mjs', symptom: [{ that: 'stdout', contains: 'not ok 1 - adds' }], expect: [{ that: 'exit', is: 0 }] };
  save(dir, theCase({ checks: [check] })); const missing = ex(dir, 'prove', 'case.json', '--out', 'out1'); assert.equal(missing.code, 1); assert.match(missing.out, /wrong reason/);
  save(dir, theCase({ carry: ['add.test.mjs'], checks: [check] })); const r = ex(dir, 'prove', 'case.json', '--out', 'out2'); assert.equal(r.code, 0, r.out);
});

test('an app that will not start is reported, and nothing is left running', (t) => {
  const dir = repo(t); writeFileSync(join(dir, 'add.mjs'), '//\n');
  save(dir, theCase({ serve: { command: 'echo no database >&2; exit 3' }, checks: [{ id: 'a', title: 'a', role: 'fix', kind: 'http', steps: [{ path: '/' }], symptom: [{ that: 'status', is: 500 }], expect: [{ that: 'status', is: 200 }] }] }));
  const r = ex(dir, 'prove', 'case.json', '--out', 'out'); assert.equal(r.code, 1); assert.match(r.out, /stopped while starting \(exit 3\): no database/);
  assert.equal(git(dir, 'worktree', 'list').split('\n').length, 1);
});

test('mistakes in a case are explained, not run', (t) => {
  const dir = repo(t); save(dir, { ...theCase(), after: { ref: 'nope' } }); let r = ex(dir, 'prove', 'case.json'); assert.equal(r.code, 2); assert.match(r.out, /"nope" is not a commit/);
  save(dir, theCase({ check: [] })); r = ex(dir, 'prove', 'case.json'); assert.equal(r.code, 2); assert.match(r.out, /"check" is not something a case can have/);
  save(dir, theCase({ after: { ref: 'main' } })); r = ex(dir, 'prove', 'case.json'); assert.match(r.out, /same commit/); assert.ok(!existsSync(join(dir, '.exhibit', 'runs')) || !readdirSync(join(dir, '.exhibit', 'runs')).length, 'no half-finished run is left');
});

// --- Looking after the whole app -------------------------------------------------------------------
const put = (dir, path, text) => { mkdirSync(join(dir, path, '..'), { recursive: true }); writeFileSync(join(dir, path), text); };
const commit = (dir, m) => { git(dir, 'add', '-A'); git(dir, 'commit', '-qm', m); return git(dir, 'rev-parse', '--short', 'HEAD'); };
const cause = { kind: 'copy', what: 'The sign was wrong', where: 'src/add.mjs:1', earliest: 'unit', prevent: 'One shared function' };

test('an old bug that comes back is caught, and traced to the commit that brought it', (t) => {
  const dir = repo(t); put(dir, 'add.mjs', 'export const add = (a, b) => a + b;\n'); const fixed = commit(dir, 'Fix adding');
  put(dir, '.exhibit/cases/add.json', JSON.stringify({ ...theCase({ cause }), after: { ref: 'HEAD' } })); commit(dir, 'Keep the case');
  let r = ex(dir, 'regress'); assert.equal(r.code, 0, r.out); assert.match(r.out, /All 1 old bugs are still fixed/);
  put(dir, 'notes.txt', '1'); commit(dir, 'Notes'); put(dir, 'add.mjs', '// quicker\nexport const add = (a, b) => a - b;\n'); const back = commit(dir, 'Make adding quicker'); for (const n of [2, 3, 4]) { put(dir, 'notes.txt', String(n)); commit(dir, `Notes ${n}`); }
  r = ex(dir, 'regress'); assert.equal(r.code, 1); assert.match(r.out, /STOP {2}add: It takes away/); assert.match(r.out, /wrong in 3 of 3 runs/);
  r = ex(dir, 'origin', '.exhibit/cases/add.json', '--good', fixed, '--bad', 'HEAD'); assert.equal(r.code, 0, r.out); assert.match(r.out, new RegExp(`came in with ${back}.*Make adding quicker`));
  r = ex(dir, 'origin', '.exhibit/cases/add.json', '--bad', 'HEAD'); assert.match(r.out, /Every version looked at.*were not looked at/s, 'it does not claim more than it checked');
  r = ex(dir, 'origin', '.exhibit/cases/add.json', '--bad', `${fixed}~1`); assert.match(r.out, /It has been there since the first commit/);
  assert.equal(git(dir, 'worktree', 'list').split('\n').length, 1);
});

test('versions that cannot be checked are named, not guessed about', (t) => {
  const dir = repo(t); put(dir, 'add.mjs', 'export const add = (a, b) => a + b;\n'); const ok = commit(dir, 'Fix'); put(dir, 'add.mjs', 'export const = broken\n'); const broken = commit(dir, 'Oops'); put(dir, 'add.mjs', 'export const add = (a, b) => a - b;\n'); commit(dir, 'Repair');
  save(dir, theCase({ checks: [{ ...theCase().checks[0], symptom: [{ that: 'json', is: 1 }] }] }));
  const r = ex(dir, 'origin', 'case.json', '--good', ok, '--bad', 'HEAD'); assert.match(r.out, new RegExp(`one of the 1 before it, which could not be checked: ${broken}`), r.out);
});

test('a half-finished fix is noticed from the code and from the history', (t) => {
  const dir = repo(t); put(dir, 'src/price.js', 'export const off = (n) => (n > 10 ? 0.9 : 1);\n'); put(dir, 'web/total.js', 'const cut = n > 10 ? 0.9 : 1;\nfor (let i = 0; i < n; i++) go(i);\n'); commit(dir, 'Prices');
  for (let i = 0; i < 5; i++) { put(dir, 'src/rate.js', `export const rate = ${i + 20};\n`); put(dir, 'web/rate.js', `const shown = ${i + 20};\n`); commit(dir, `Rate ${i}`); }
  git(dir, 'switch', '-qc', 'fix'); put(dir, 'src/price.js', 'export const off = (n) => (n >= 10 ? 0.9 : 1);\n'); put(dir, 'src/rate.js', 'export const rate = 99;\n'); commit(dir, 'Fix ten');
  const found = JSON.parse(ex(dir, 'edges', '--json').out), copy = found.filter((e) => e.kind === 'copy'), company = found.filter((e) => e.kind === 'company');
  assert.deepEqual(copy.map((e) => e.where), ['web/total.js:1']); assert.match(copy[0].ask, /"n > 10" was changed in src\/price.js:1/);
  assert.deepEqual(company.map((e) => e.where), ['web/rate.js']); assert.match(company[0].ask, /last 5 changes to src\/rate.js/);
  put(dir, 'web/total.js', 'const cut = n >= 10 ? 0.9 : 1;\n'); put(dir, 'web/rate.js', 'const shown = 99;\n'); commit(dir, 'And the page');
  assert.deepEqual(JSON.parse(ex(dir, 'edges', '--json').out).filter((e) => ['copy', 'company'].includes(e.kind)), []);
});

test('the map puts the file that keeps being fixed first', (t) => {
  const dir = repo(t); for (let i = 0; i < 3; i++) { put(dir, 'calm.js', `let a = ${i}`); commit(dir, `Add part ${i}`); put(dir, 'trouble.js', `let b = ${i}`); if (i) put(dir, 'trouble.test.js', `${i}`); commit(dir, i === 2 ? 'Fix typo' : `Fix crash ${i}`); }
  const m = JSON.parse(ex(dir, 'map', '--json').out); assert.equal(m.files[0].path, 'trouble.js'); assert.deepEqual([m.files[0].changes, m.files[0].fixes, m.files[0].withTest], [3, 2, 2]);
  assert.ok(!m.files.some((f) => f.path.includes('.test.'))); assert.match(ex(dir, 'map').out, /short history/);
});

test('lessons add up what the bugs have in common', (t) => {
  const dir = repo(t), put1 = (id, c) => put(dir, `.exhibit/cases/${id}.json`, JSON.stringify({ ...theCase(), id, ...(c && { cause: c }) }));
  put1('a', cause); put1('b', { ...cause, where: 'src/sub.mjs:4' }); put1('c', { kind: 'race', what: 'x' }); put1('d');
  const r = ex(dir, 'lessons'); assert.match(r.out, /4 bugs on file, 3 with a cause/); assert.match(r.out, /2 {2}a second copy of the same rule \(a, b\)/); assert.match(r.out, /2 {2}src\//); assert.match(r.out, /No cause written down: d/);
});

test('advice to ship has to agree with its evidence', (t) => {
  const dir = repo(t); put(dir, 'add.mjs', 'export const add = (a, b) => a * b;\n'); commit(dir, 'Bad fix'); const keep = (c) => put(dir, '.exhibit/cases/add.json', JSON.stringify(c)), prove = (o) => ex(dir, 'prove', '.exhibit/cases/add.json', '--out', o);
  keep({ ...theCase({ cause }), after: { ref: 'HEAD' }, before: { ref: 'HEAD~1' } }); prove('out1');
  const so = (o) => { put(dir, 'out-so/s.json', JSON.stringify({ what: 'Adding', because: 'It adds', runs: ['out1'], ...o })); return ex(dir, 'signoff', 'out-so/s.json'); };
  let r = so({ advice: 'ship' }); assert.equal(r.code, 1); assert.match(r.out, /The advice is to ship, but out1 says "not proven"/);
  r = so({ advice: 'do-not-ship' }); assert.equal(r.code, 0, r.out); assert.match(r.out, /# Do not ship/);
  r = so({ advice: 'ship', runs: [] }); assert.match(r.out, /needs at least one run/);
  put(dir, 'add.mjs', 'export const add = (a, b) => a + b;\n'); commit(dir, 'Good fix'); keep({ ...theCase({ cause, notTested: [{ what: 'Fractions', why: 'No time.' }] }), before: { ref: 'HEAD~2' }, after: { ref: 'HEAD' } }); assert.equal(prove('out2').code, 0);
  r = so({ advice: 'ship', runs: ['out2'] }); assert.equal(r.code, 0, r.out); assert.match(r.out, /Not tested: Fractions/, 'gaps come from the run, not from the writer');
  r = so({ advice: 'ship', runs: ['out2'], found: [{ title: 'New', where: 'x', before: false }] }); assert.match(r.out, /not honest/);
  put(dir, 'add.mjs', 'export const add = (a, b) => a + b + 0;\n'); commit(dir, 'One more thing'); r = so({ advice: 'ship', runs: ['out2'] }); assert.equal(r.code, 1); assert.match(r.out, /code has changed since/);
});

test('app.json saves saying how to start the app in every case', (t) => {
  const dir = repo(t); put(dir, 'add.mjs', 'export const add = (a, b) => a + b;\n'); put(dir, '.exhibit/app.json', JSON.stringify({ setup: 'touch ready' }));
  put(dir, '.exhibit/cases/add.json', JSON.stringify(theCase({ cause, checks: [{ ...theCase().checks[0], run: `test -f ready && ${run}` }] })));
  const r = ex(dir, 'prove', '.exhibit/cases/add.json', '--out', 'out'); assert.equal(r.code, 0, r.out);
  put(dir, '.exhibit/app.json', JSON.stringify({ checks: [] })); assert.match(ex(dir, 'prove', '.exhibit/cases/add.json', '--out', 'out2').out, /"checks" is not something app.json can have/);
});

test('what Exhibit writes for itself stays out of commits, and does not make its own evidence look old', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'exhibit-tidy-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  git(dir, 'init', '-q', '-b', 'main'); writeFileSync(join(dir, 'add.mjs'), 'export const add = (a, b) => a - b;\n'); git(dir, 'add', '-A'); git(dir, 'commit', '-qm', 'first'); writeFileSync(join(dir, 'add.mjs'), 'export const add = (a, b) => a + b;\n');
  mkdirSync(join(dir, 'sub')); const w = spawnSync('node', [CLI, 'work', 'WEB-1'], { cwd: join(dir, 'sub'), encoding: 'utf8' }); assert.equal(w.stdout.trim(), join('..', '.exhibit', 'work', 'WEB-1')); assert.equal(ex(dir, 'work', '../out').code, 2);
  writeFileSync(join(dir, '.exhibit', 'work', 'WEB-1', 'picture.md'), 'x'); mkdirSync(join(dir, '.exhibit', 'browser')); writeFileSync(join(dir, '.exhibit', 'browser', 'a.png'), 'x'); mkdirSync(join(dir, '.exhibit', 'cases')); writeFileSync(join(dir, '.exhibit', 'cases', 'add.json'), JSON.stringify(theCase()));
  const r = ex(dir, 'prove', '.exhibit/cases/add.json'); assert.equal(r.code, 0, r.out);
  assert.deepEqual(git(dir, 'status', '--porcelain', '-uall').split('\n').map((l) => l.replace(/^.. ?/, '')).sort(), ['.exhibit/.gitignore', '.exhibit/cases/add.json', 'add.mjs']);
  writeFileSync(join(dir, '.exhibit', 'work', 'WEB-1', 'more.md'), 'y'); const run = join('.exhibit', 'runs', readdirSync(join(dir, '.exhibit', 'runs'))[0]);
  writeFileSync(join(dir, '.exhibit', 'signoff.json'), JSON.stringify({ title: 'Adding', advice: 'ship', because: 'Two and one is three on the new code, and was one on the old.', runs: [run] }));
  const s = ex(dir, 'signoff', '.exhibit/signoff.json'); assert.doesNotMatch(s.out, /older|has changed/i, s.out); writeFileSync(join(dir, 'add.mjs'), 'export const add = () => 3;\n'); assert.match(ex(dir, 'signoff', '.exhibit/signoff.json').out, /older|has changed|other code|different/i);
});
