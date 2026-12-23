// What the bugs so far have in common. The point is the next bug, not the last one.
import { readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { CAUSES, EARLIEST, readCase } from './case.mjs';

export function allCases(dir) {
  if (!existsSync(dir)) return { cases: [], broken: [] };
  const cases = [], broken = [];
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.json')).sort()) try { cases.push({ path: join(dir, f), dir, c: readCase(join(dir, f)) }); } catch (e) { broken.push(e.message); }
  return { cases, broken };
}
const tally = (xs) => [...xs.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map())].sort((a, b) => b[1] - a[1]);

export function lessons(cases) {
  const told = cases.filter((x) => x.c.cause), area = (w) => { const p = w.replace(/:\d+.*$/, '').split('/'); return p.length > 1 ? `${p.slice(0, -1).join('/')}/` : p[0]; };
  return {
    cases: cases.length, told: told.length, silent: cases.filter((x) => !x.c.cause).map((x) => x.c.id),
    kinds: tally(told.map((x) => x.c.cause.kind)).map(([k, n]) => ({ kind: k, say: CAUSES[k], n, ids: told.filter((x) => x.c.cause.kind === k).map((x) => x.c.id) })),
    areas: tally(told.filter((x) => x.c.cause.where).map((x) => area(x.c.cause.where))).filter(([, n]) => n > 1).map(([where, n]) => ({ where, n })),
    earliest: tally(told.filter((x) => x.c.cause.earliest).map((x) => x.c.cause.earliest)).map(([k, n]) => ({ say: EARLIEST[k], n })),
    prevent: told.filter((x) => x.c.cause.prevent).map((x) => ({ id: x.c.id, kind: x.c.cause.kind, prevent: x.c.cause.prevent })),
  };
}
export function tell(l) {
  if (!l.cases) return 'There are no cases yet. They appear in .exhibit/cases as bugs are proven fixed.';
  const L = [`${l.cases} bug${l.cases > 1 ? 's' : ''} on file, ${l.told} with a cause.`];
  if (l.kinds.length) L.push('', 'Why they happened', ...l.kinds.map((k) => `  ${k.n}  ${k.say} (${k.ids.join(', ')})`));
  if (l.areas.length) L.push('', 'Where they keep happening', ...l.areas.map((a) => `  ${a.n}  ${a.where}`));
  if (l.earliest.length) L.push('', 'The first place they could have been caught', ...l.earliest.map((e) => `  ${e.n}  ${e.say}`));
  const top = l.kinds[0]; if (top?.n > 1) { const ideas = l.prevent.filter((p) => p.kind === top.kind); L.push('', `${top.n} of ${l.told} come from ${top.say}. ${ideas.length ? 'What was suggested for those:' : 'Nobody has suggested a way to prevent it.'}`, ...ideas.map((p) => `  ${p.prevent} (${p.id})`)); }
  if (l.silent.length) L.push('', `No cause written down: ${l.silent.join(', ')}`);
  return L.join('\n');
}
