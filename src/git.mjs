// Puts the old and the new version of the code in folders of their own. The checkout is left alone.
import { execFileSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, statSync, symlinkSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const run = (cwd, args, env) => execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 256e6, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] }).trimEnd();
export const git = run;
export const show = (cwd, args) => { try { return run(cwd, args); } catch { return null; } };
export const tryGit = (cwd, ...args) => { try { return run(cwd, args); } catch { return null; } };
export const topOf = (dir) => tryGit(dir, 'rev-parse', '--show-toplevel');

export function baseOf(top) {
  const head = tryGit(top, 'symbolic-ref', '--short', 'refs/remotes/origin/HEAD');
  for (const b of [head, 'origin/main', 'origin/master', 'main', 'master']) if (b && tryGit(top, 'rev-parse', '--verify', '-q', `${b}^{commit}`)) return b;
  return null;
}

// Records uncommitted work, new files included, as a commit that no branch points to.
function snapshot(top) {
  const dir = mkdtempSync(join(tmpdir(), 'exhibit-index-')), index = join(dir, 'index'), real = resolve(top, run(top, ['rev-parse', '--git-path', 'index']));
  try {
    // Git compares a file's time with the index's own time to spot an edit made in the same second.
    // A copy with a newer time would hide that edit, so the copy keeps the original's.
    if (existsSync(real)) { copyFileSync(real, index); const { atime, mtime } = statSync(real); utimesSync(index, atime, mtime); }
    // Exhibit's own output is not the code under test. Git refuses to be told to leave out a folder it already ignores, so only name the others.
    const own = ['runs', 'work', 'browser'].map((d) => `.exhibit/${d}`).filter((d) => existsSync(join(top, d)) && tryGit(top, 'check-ignore', d) === null);
    run(top, ['add', '-A', '--', ':/', ...own.map((d) => `:(exclude,top)${d}`)], { GIT_INDEX_FILE: index });
    const tree = run(top, ['write-tree'], { GIT_INDEX_FILE: index });
    const who = { GIT_AUTHOR_NAME: 'exhibit', GIT_AUTHOR_EMAIL: 'exhibit@localhost', GIT_COMMITTER_NAME: 'exhibit', GIT_COMMITTER_EMAIL: 'exhibit@localhost' };
    return run(top, ['commit-tree', '--no-gpg-sign', tree, '-p', 'HEAD', '-m', 'exhibit: uncommitted work'], who);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

export function commitOf(top, ref) {
  if (ref === 'WORKTREE') return { ref, commit: snapshot(top), uncommitted: true, subject: 'uncommitted work' };
  const commit = tryGit(top, 'rev-parse', '--verify', '-q', `${ref}^{commit}`);
  if (!commit) throw new Error(`"${ref}" is not a commit, branch or tag in this repository. In CI, check out with fetch-depth: 0.`);
  return { ref, commit, subject: run(top, ['log', '-1', '--format=%s', commit]) };
}

// Where the old version comes from when the case does not say: the point where this branch left main.
export function defaultBefore(top, afterCommit) {
  const base = baseOf(top), fork = base && tryGit(top, 'merge-base', base, afterCommit);
  if (!fork || fork === afterCommit) throw new Error('Cannot tell what the old version is. Set "before": { "ref": "..." } in the case to the commit that has the bug.');
  return { ...commitOf(top, fork), ref: base };
}

export function checkout(top, commit, into) {
  mkdirSync(dirname(into), { recursive: true });
  run(top, ['worktree', 'add', '--detach', '-f', into, commit]);
}
export function dropCheckout(top, dir) { tryGit(top, 'worktree', 'remove', '--force', dir); rmSync(dir, { recursive: true, force: true }); tryGit(top, 'worktree', 'prune'); }

export function link(top, into, paths) {
  for (const p of paths) { const from = resolve(top, p), to = join(into, p); if (!existsSync(from)) throw new Error(`"link" names ${p}, which is not in your checkout.`); if (!existsSync(to)) { mkdirSync(dirname(to), { recursive: true }); symlinkSync(from, to); } }
}
// Puts new test files next to the old code, so that a new test can be shown to fail there.
export function carry(from, to, paths) {
  for (const p of paths) { if (!existsSync(join(from, p))) throw new Error(`"carry" names ${p}, which is not in the new version.`); cpSync(join(from, p), join(to, p), { recursive: true }); }
}
export const diff = (top, a, b) => run(top, ['-c', 'core.quotePath=false', 'diff', '-U0', '--no-color', '--no-ext-diff', '--find-renames', a, b, '--']);
