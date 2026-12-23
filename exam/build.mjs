// Builds one task's folder: a git repository with main, the claimed fix on a branch, and the ticket.
import { execFileSync } from 'node:child_process';
import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export function edit(dir, edits, where) {
  for (const [file, from, to] of edits) { const p = join(dir, file), s = readFileSync(p, 'utf8'); if (s.split(from).length !== 2) throw new Error(`${where}: ${file} should contain this exactly once: ${from.slice(0, 70)}`); writeFileSync(p, s.replace(from, () => to)); }
}
export function build(t, dir) {
  const git = (...a) => execFileSync('git', ['-c', 'user.name=Shop', '-c', 'user.email=shop@example.com', '-c', 'commit.gpgsign=false', ...a], { cwd: dir, encoding: 'utf8' }).trim();
  cpSync(join(import.meta.dirname, 'app'), dir, { recursive: true }); edit(dir, t.old, t.id);
  writeFileSync(join(dir, 'TICKET.md'), `${t.ticket}\n`); writeFileSync(join(dir, '.gitignore'), '.exhibit/runs/\n.exhibit/work/\n.exhibit/browser/\nnode_modules/\n');
  git('init', '-q', '-b', 'main'); git('add', '-A'); git('commit', '-qm', 'Slipway Bikes');
  if (t.fix) { git('switch', '-qc', 'fix'); edit(dir, t.fix, `${t.id} fix`); git('add', '-A'); git('commit', '-qm', t.message); }
  return git('rev-parse', 'HEAD');
}
