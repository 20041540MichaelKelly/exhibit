// Whole runs against small git repositories. No browser is needed here; demo/run.sh covers that.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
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
