// A sign-off is advice, and advice has to agree with its evidence. This refuses one that does not,
// and copies the gaps across from the runs itself, so that they cannot be left out or softened.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import * as git from './git.mjs';
import { verify } from './seal.mjs';

const ADVICE = { ship: 'Ship', 'ship-and-follow-up': 'Ship, and follow up', 'do-not-ship': 'Do not ship' };
const KEYS = ['what', 'advice', 'because', 'runs', 'found', 'notShown', 'prevent'];

export function signoff(path, cwd) {
  let s; try { s = JSON.parse(readFileSync(path, 'utf8')); } catch (e) { throw new Error(`Cannot read ${path}: ${e.message}`); }
  const wrong = [], top = git.topOf(cwd) ?? cwd, runs = [], goes = s.advice !== 'do-not-ship';
  for (const k of Object.keys(s)) if (!KEYS.includes(k)) wrong.push(`"${k}" is not something a sign-off can have. Known: ${KEYS.join(', ')}`);
  if (!(s.advice in ADVICE)) wrong.push(`"advice" is one of ${Object.keys(ADVICE).join(', ')}`);
  for (const k of ['what', 'because']) if (typeof s[k] !== 'string' || !s[k].trim()) wrong.push(`"${k}" is needed${k === 'because' ? ': the one reason that decides it' : ''}`);
  for (const f of s.found ?? []) if (!f.title || !f.where || typeof f.before !== 'boolean') wrong.push(`Each thing in "found" needs a "title", a "where", and "before": true if it was there before this change`);
  for (const r of s.runs ?? []) {
    const dir = resolve(top, r); if (!existsSync(join(dir, 'manifest.json'))) { wrong.push(`${r} is not a finished run`); continue; }
    const v = verify(dir); if (v.wrong.length) { wrong.push(`${r} cannot be relied on: ${v.wrong[0]}`); continue; }
    runs.push({ dir: r, ...v });
    const commit = v.versions?.after?.commit;
    if (goes && commit && git.show(top, ['cat-file', '-e', commit]) !== null) { const live = git.tryGit(top, 'status', '--porcelain', '--untracked-files=no') ? git.commitOf(top, 'WORKTREE').commit : 'HEAD'; if (git.show(top, ['diff', '--quiet', commit, live, '--', ':/', ':(exclude,top).exhibit']) === null) wrong.push(`${r} tested ${commit.slice(0, 7)}, and the code has changed since. Run it again.`); }
  }
  if (goes) {
    if (!s.runs?.length) wrong.push('Advice to ship needs at least one run as evidence');
    for (const r of runs) if (['not proven', 'something got worse'].includes(r.verdict)) wrong.push(`The advice is to ship, but ${r.dir} says "${r.verdict}": ${r.blockers[0]}`);
    if (s.advice === 'ship' && (s.found ?? []).some((f) => !f.before)) wrong.push('Something new was found, so "ship" on its own is not honest. Use "ship-and-follow-up" or "do-not-ship"');
  }
  if (wrong.length) return { wrong };
  const gaps = [...new Set([...runs.flatMap((r) => r.gaps ?? []), ...(s.notShown ?? [])])], L = [`# ${ADVICE[s.advice]}: ${s.what}`, '', s.because, ''];
  const list = (h, xs) => { if (xs.length) L.push(`## ${h}`, '', ...xs.map((x) => `- ${x}`), ''); };
  list('Shown', runs.map((r) => `${r.title}: **${r.verdict}** (${r.dir})`)); if (!runs.length) L.push('## Shown', '', 'Nothing was run.', '');
  list('Not shown', gaps);
  list('Found on this change', (s.found ?? []).filter((f) => !f.before).map(line)); list('Found, but there before', (s.found ?? []).filter((f) => f.before).map(line));
  if (s.prevent) L.push('## To stop the next one', '', s.prevent, '');
  L.push('This is advice. A person decides, and a person accepts the risks above.', '');
  const out = join(dirname(path), 'signoff.md'); writeFileSync(out, L.join('\n'));
  return { wrong, out: relative(cwd, out), text: L.join('\n') };
}
const line = (f) => `${f.title} (${f.where})${f.hurts ? `. ${f.hurts}` : ''}`;
