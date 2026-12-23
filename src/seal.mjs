// Lists the fingerprint of every file, and checks later that nothing was edited and the verdict still follows.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { conclude, judge } from './verdict.mjs';

const hash = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');
const filesIn = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => relative(dir, join(e.parentPath, e.name)).split(sep).join('/')).filter((p) => p !== 'manifest.json').sort();

export function seal(dir) {
  const files = Object.fromEntries(filesIn(dir).map((p) => [p, hash(join(dir, p))]));
  writeFileSync(join(dir, 'manifest.json'), `${JSON.stringify({ sealed: new Date().toISOString(), files }, null, 2)}\n`);
}

export function verify(dir) {
  const wrong = [];
  if (!existsSync(join(dir, 'manifest.json'))) return { wrong: ['There is no manifest.json here, so this is not a sealed run.'] };
  const { files } = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')), now = filesIn(dir);
  for (const [p, h] of Object.entries(files)) if (!now.includes(p)) wrong.push(`${p} is missing`); else if (hash(join(dir, p)) !== h) wrong.push(`${p} was changed after the run`);
  for (const p of now) if (!(p in files)) wrong.push(`${p} was added after the run`);
  if (!now.includes('results.json')) return { wrong };
  const r = JSON.parse(readFileSync(join(dir, 'results.json'), 'utf8'));
  const again = r.results.map((x) => ({ ...x, verdict: judge(x.check, x) }));
  again.forEach((x, i) => { if (x.verdict.status !== r.results[i].verdict.status) wrong.push(`"${x.check.title}" is recorded as ${r.results[i].verdict.status}, but its observations say ${x.verdict.status}`); });
  const c = conclude(r.case, again, r.edges, r.sweep, r.only === 'sweep');
  if (c.verdict !== r.conclusion.verdict) wrong.push(`The verdict is recorded as "${r.conclusion.verdict}", but the observations say "${c.verdict}"`);
  return { wrong, verdict: c.verdict, gaps: c.gaps, blockers: c.blockers, title: r.case.title, versions: r.versions, count: Object.keys(files).length };
}
