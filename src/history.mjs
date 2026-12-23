// What a project's own history says about where it breaks. No AI, no opinions: commits are counted.
import { edgesIn, idOf, isSource, isTest, rank, readDiff } from './edges.mjs';
import { git, show } from './git.mjs';

const FIX = /\b(fix(e[sd]|ing)?|bug(s|fix(es)?)?|hotfix|regress(ion|ed|es)?|revert(s|ed)?|broken|crash(es|ed)?|defects?)\b/i, TRIVIAL = /\b(typo|lint|format(ting)?|whitespace|comment)\b/i;
const BULK = 25; // a commit that touches this many files says little about any one of them
const DAY = 86_400;

export function commits(top, rev, max = 3000) {
  const out = [];
  for (const block of git(top, ['log', rev, '--no-merges', `-n${max}`, '--no-renames', '--numstat', '--format=%x01%H%x02%ct%x02%s']).split('\x01').slice(1)) {
    const [head, ...rest] = block.split('\n'), [hash, time, subject] = head.split('\x02');
    const files = rest.map((l) => /^(\d+|-)\t(\d+|-)\t(.+)$/.exec(l)).filter(Boolean).map(([, a, d, path]) => ({ path, lines: (Number(a) || 0) + (Number(d) || 0) }));
    out.push({ hash, time: Number(time), subject, fix: FIX.test(subject) && !TRIVIAL.test(subject), files });
  }
  return out;
}

// Files ranked by how much recent trouble they have been. A change loses half its weight every 90 days,
// and a fix counts three times, because files that were fixed lately tend to need fixing again.
export function riskMap(top, rev = 'HEAD', limit = 15) {
  const log = commits(top, rev), here = new Set(git(top, ['ls-tree', '-r', '--name-only', rev]).split('\n')), newest = Math.max(...log.map((c) => c.time)), by = new Map();
  for (const c of log) for (const f of c.files) {
    if (!here.has(f.path) || !isSource(f.path) || isTest(f.path) || c.files.length > BULK) continue;
    const m = by.get(f.path) ?? { path: f.path, score: 0, changes: 0, fixes: 0, withTest: 0, lines: 0, lastFix: null };
    m.score += (c.fix ? 3 : 1) * 0.5 ** ((newest - c.time) / DAY / 90);
    m.changes++; m.lines += f.lines;
    if (c.fix) { m.fixes++; m.lastFix ??= { hash: c.hash.slice(0, 7), subject: c.subject, days: Math.round((newest - c.time) / DAY) }; }
    if (c.files.some((g) => isTest(g.path))) m.withTest++;
    by.set(f.path, m);
  }
  const files = [...by.values()].sort((a, b) => b.score - a.score || a.path.localeCompare(b.path));
  return { commits: log.length, fixes: log.filter((c) => c.fix).length, from: log.at(-1)?.time, to: newest, total: files.length, files: files.slice(0, limit).map((f) => ({ ...f, score: Math.round(f.score * 10) / 10 })) };
}

// "When this file changes, that one nearly always does too. This time it did not."
export function missingCompanions(top, before, changed) {
  const log = commits(top, before).filter((c) => c.files.length <= BULK && c.files.length > 1), touched = new Set(changed), found = new Map();
  for (const path of changed.filter((p) => isSource(p) && !isTest(p))) {
    const mine = log.filter((c) => c.files.some((f) => f.path === path)), alone = commitsOf(top, before, path), counts = new Map();
    for (const c of mine) for (const f of c.files) if (f.path !== path && isSource(f.path)) counts.set(f.path, (counts.get(f.path) ?? 0) + 1);
    for (const [other, n] of counts) if (n >= 5 && n / alone >= 0.8 && !touched.has(other) && !found.has(other)) found.set(other, { path, other, n, of: alone });
  }
  return [...found.values()];
}
const commitsOf = (top, rev, path) => Number(git(top, ['rev-list', '--count', '--no-merges', rev, '--', path]));

// --- The old version of a changed line, still alive somewhere else ---------------------------------
const TOKEN = /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|[\p{L}\p{N}_$]+(?:\.\p{N}+)?|[<>=!]=+|=>|&&|\|\||\?\?|[^\s\p{L}\p{N}_$]/gu;
const tokens = (s) => s.match(TOKEN) ?? [], isWord = (t) => /^[\p{L}_$]/u.test(t), NOISE = new Set(['return', 'const', 'let', 'var', 'if', 'else', 'for', 'while', 'function', 'import', 'from', 'export', 'new', 'await', 'async', 'def', 'func', 'true', 'false', 'null', 'nil', 'this', 'self']);

// A rule is worth hunting for twins of: a comparison with a number, or a number or text that means something.
// Plumbing, such as a loop or a function call, is not.
const isRule = (s) => s.some((t, i) => (/^([<>]=?|[=!]==?)$/.test(t) && (/^\d/.test(s[i + 1] ?? '') || /^\d/.test(s[i - 1] ?? ''))) || (/^\d/.test(t) && !['0', '1'].includes(t)) || /^(["']).{3,}\1$/.test(t));

// The part of the line that changed, with just enough on either side to recognise it elsewhere.
export function essence(oldLine, newLine) {
  const a = tokens(oldLine), b = tokens(newLine); let i = 0, j = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  let from = i, to = a.length - j;
  if (from === to) return null; // something was only added
  const enough = () => { const s = a.slice(from, to); return s.filter((t) => !/^[(){}[\];,]$/.test(t)).length >= 3 && s.some((t) => isWord(t) && !NOISE.has(t)); };
  for (let left = true; !enough() && (from > 0 || to < a.length); left = !left) { if (left && from > 0) from--; else if (!left && to < a.length) to++; else if (from > 0) from--; else to++; }
  while (/^[(){}[\];,]$/.test(a[to - 1])) to--;
  while (/^[(){}[\];,]$/.test(a[from])) from++;
  const s = a.slice(from, to);
  return enough() && s.length <= 14 && isRule(s) ? s : null;
}
const holds = (hay, needle) => { for (let i = 0; i + needle.length <= hay.length; i++) if (needle.every((t, k) => hay[i + k] === t)) return true; return false; };

export function leftovers(top, after, diffText) {
  const out = [], seen = new Set(), files = readDiff(diffText), rewritten = new Set(files.flatMap((f) => f.added.map((l) => `${f.path}:${l.line}`)));
  for (const f of files) {
    if (!isSource(f.path) || isTest(f.path)) continue;
    for (const h of new Set(f.removed.map((l) => l.hunk))) {
      const gone = f.removed.filter((l) => l.hunk === h), came = f.added.filter((l) => l.hunk === h);
      if (gone.length !== came.length) continue;
      gone.forEach((l, i) => {
        const part = essence(l.text, came[i].text); if (!part) return;
        const word = part.filter((t) => isWord(t) && !NOISE.has(t)).sort((x, y) => y.length - x.length)[0], key = part.join(' ');
        if (seen.has(key)) return; seen.add(key);
        const hits = (show(top, ['grep', '-n', '-I', '-F', '-w', '-e', word, after]) ?? '').split('\n').map((x) => /^[^:]+:(.+?):(\d+):(.*)$/.exec(x)).filter((m) => m && isSource(m[1]) && !isTest(m[1]) && !rewritten.has(`${m[1]}:${m[2]}`) && holds(tokens(m[3]), part)).map((m) => ({ path: m[1], line: Number(m[2]), text: m[3].trim() }));
        if (hits.length && hits.length <= 5) for (const x of hits) out.push({ ...x, was: snippet(l.text, part), changedIn: `${f.path}:${came[i].line}` });
      });
    }
  }
  return out;
}
// The same tokens, spaced the way the author wrote them.
const snippet = (line, part) => { const re = new RegExp(part.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s*'), 'u'); return re.exec(line)?.[0] ?? part.join(' '); };

// Everything `exhibit edges` asks about a change: its lines, its forgotten twins and its usual company.
export function edgesOf(top, before, after, diffText) {
  const old = leftovers(top, after, diffText).map((x) => ({ id: idOf(x.path, `copy ${x.was}`), risk: 'high', kind: 'copy', where: `${x.path}:${x.line}`, more: 0, code: x.text.slice(0, 120), ask: `"${x.was}" was changed in ${x.changedIn}, but the old version is still here. Should this change too?` }));
  const company = missingCompanions(top, before, readDiff(diffText).map((f) => f.path)).map((x) => ({ id: idOf(x.other, `company ${x.path}`), risk: 'high', kind: 'company', where: x.other, more: 0, code: `not part of this change`, ask: `${x.of === x.n ? 'Every one' : `${x.n}`} of the last ${x.of} changes to ${x.path} also changed this file. This one did not. Was it forgotten?` }));
  return rank([...old, ...company, ...edgesIn(diffText)]);
}
