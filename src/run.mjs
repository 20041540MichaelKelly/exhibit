// Runs checks on versions of the code, each time with a freshly started app.
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { cpus, platform, release, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import * as git from './git.mjs';
import { command, sh } from './command.mjs';
import { http } from './http.mjs';
import { ENGINES, openBrowser, page } from './page.mjs';
import { compare, decode, encode } from './png.mjs';
import { redactor } from './redact.mjs';
import { conclude, judge } from './verdict.mjs';
import { edgesOf } from './history.mjs';
import { sweep } from './sweep.mjs';

const KINDS = { page, http, command }, WORDS = { before: 'old', after: 'new' };
const freePort = () => new Promise((ok, no) => { const s = createServer(); s.on('error', no); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });

async function startApp(serve, dir, env) {
  const port = await freePort(), url = `http://127.0.0.1:${port}/`; let log = '', gone = null;
  const p = spawn('sh', ['-c', serve.command], { cwd: resolve(dir, serve.cwd ?? '.'), detached: true, env: { ...process.env, ...env, ...serve.env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe'] });
  for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { if (log.length < 1e6) log += d; });
  p.on('exit', (code) => { gone = code ?? 'a signal'; });
  const closed = new Promise((r) => p.on('close', r));
  const stop = async () => { const kill = (s) => { try { process.kill(-p.pid, s); } catch { /* already gone */ } }; kill('SIGTERM'); const t = setTimeout(() => kill('SIGKILL'), 2_000); await closed; clearTimeout(t); };
  for (const end = Date.now() + (serve.timeout ?? 30_000); ;) {
    if (gone !== null) return { stop, log: () => log, error: `the app stopped while starting (exit ${gone}): ${log.trim().split('\n').slice(-3).join(' ')}` };
    try { if ((await fetch(new URL(serve.ready ?? '/', url), { signal: AbortSignal.timeout(2_000) })).status < 500) return { url, stop, log: () => log }; } catch { /* not up yet */ }
    if (Date.now() > end) { await stop(); return { stop: async () => {}, log: () => log, error: `the app did not answer on ${serve.ready ?? '/'} in time: ${log.trim().split('\n').slice(-3).join(' ')}` }; }
    await new Promise((r) => setTimeout(r, 60));
  }
}

// A place to work in: it opens browsers when first needed and cleans up everything it made.
export function workshop({ cwd, top, redact = [], say = () => {} }) {
  const work = mkdtempSync(join(tmpdir(), 'exhibit-')), red = redactor(redact), open = {}, folders = [];
  const shop = {
    work, red,
    browser: (engine = 'chromium') => (open[engine] ??= openBrowser([...folders, top, cwd].filter(Boolean), engine)),
    async used() { const out = []; for (const [e, b] of Object.entries(open)) try { out.push(`${ENGINES[e]} ${(await b).version()}`); } catch { /* it never started */ } return out; },
    // Checks a version out into a folder of its own. Setting it up comes after, so files can be carried across first.
    checkout(v, name) { v.dir = join(work, name); git.checkout(top, v.commit, v.dir); folders.push(v.dir); return v; },
    async prepare(c, v, label) {
      if (c.link) git.link(top, v.dir, c.link);
      if (!c.setup) return;
      if (label) say(`  Setting up the ${label}`);
      const r = await sh(c.setup, { cwd: v.dir, timeout: 900_000 });
      if (r.exit) throw new Error(`Setup failed on the ${label ?? 'version'}: ${red.text(r.stderr.trim() || r.stdout.trim()).split('\n').slice(-5).join('\n')}`);
    },
    // One run of one check on one version. The picture and records stay in memory.
    async attempt(c, k, v, caseDir) {
      const tmp = mkdtempSync(join(work, 'run-')), env = { EXHIBIT_CASE_DIR: caseDir, EXHIBIT_VERSION_DIR: v.dir, EXHIBIT_TMP: tmp };
      const blank = (error) => ({ error, expect: [], symptom: [], record: {} });
      const app = !v.url && c.serve && (k.kind !== 'command' || k.server) ? await startApp(c.serve, v.dir, env) : { url: v.url, stop: async () => {}, log: () => '' };
      let r;
      try {
        const browser = k.kind === 'page' ? await shop.browser(k.browser) : null;
        r = app.error ? blank(app.error) : await KINDS[k.kind](k, { dir: v.dir, url: app.url, browser, env: { ...env, ...(app.url && { URL: app.url }) } });
      } catch (e) { if (/could not be started\. Run:|need Playwright/.test(e.message)) throw e; r = blank(e.message.split('\n')[0]); } finally { await app.stop(); }
      const { picture, regions = [], record, ...seen } = r;
      return { ...red.deep(seen), regions, picture, record: red.deep(record), log: red.text(app.log()) };
    },
    async start(c, v) { if (v.url) return { url: v.url, stop: async () => {} }; const app = await startApp(c.serve, v.dir, { EXHIBIT_TMP: mkdtempSync(join(work, 'run-')) }); if (app.error) { await app.stop(); throw new Error(red.text(app.error)); } return app; },
    async close() {
      for (const b of Object.values(open)) await b.then((x) => x.close(), () => {});
      if (top) for (const d of folders) git.dropCheckout(top, d);
      rmSync(work, { recursive: true, force: true });
    },
  };
  return shop;
}

// A check that names several browsers becomes one check for each.
export const spread = (c) => c.checks.flatMap((k) => { const list = k.kind === 'page' ? k.browsers ?? c.browsers : null; return list ? list.map((b) => ({ ...k, browser: b, ...(list.length > 1 && { id: `${k.id}-${b}`, title: `${k.title}, in ${ENGINES[b].replace(/ \(.*/, '')}` }) })) : [k]; });

export async function prove(c, { cwd, caseDir, out, runs, onlySweep = false, say = () => {} }) {
  const started = new Date(), deployed = !!c.before?.url, versions = {}, top = deployed ? null : git.topOf(cwd); let edges = [], finished = false;
  if (!deployed && !top) throw new Error('This is not a git repository, so there is no old version to compare with. Give "before" and "after" a "url" instead.');
  const shop = workshop({ cwd, top, redact: c.redact, say });
  try {
    if (deployed) for (const v of ['before', 'after']) versions[v] = { url: new URL(c[v].url).href, dir: cwd };
    else {
      const after = git.commitOf(top, c.after?.ref ?? 'HEAD');
      const before = c.before?.ref ? git.commitOf(top, c.before.ref) : git.defaultBefore(top, after.commit);
      if (before.commit === after.commit) throw new Error('The old and the new version are the same commit.');
      if (!c.after?.ref && git.tryGit(top, 'status', '--porcelain', '--untracked-files=no')) say('  Note: uncommitted changes are not included. Commit them, or set "after": { "ref": "WORKTREE" }.');
      const textDiff = git.diff(top, before.commit, after.commit);
      if (!textDiff) throw new Error('The two versions contain the same code.');
      if (!onlySweep) edges = edgesOf(top, before.commit, after.commit, textDiff);
      for (const [name, v] of Object.entries({ before, after })) versions[name] = shop.checkout(v, name);
      if (c.carry) git.carry(after.dir, before.dir, c.carry);
      for (const [name, v] of Object.entries(versions)) await shop.prepare(c, v, `${WORDS[name]} version`);
    }
    mkdirSync(join(out, 'evidence'), { recursive: true });

    const results = [];
    for (const k of onlySweep ? [] : spread(c)) {
      const folder = `evidence/${k.id}`; mkdirSync(join(out, folder), { recursive: true });
      const once = async (side, i) => {
        const { record, log, ...r } = await shop.attempt(c, k, versions[side], caseDir), name = `${folder}/${side}-${i + 1}`, files = { record: `${name}.json` };
        writeFileSync(join(out, files.record), `${JSON.stringify(record, null, 2)}\n`);
        if (log.trim()) { files.log = `${name}.log`; writeFileSync(join(out, files.log), log); }
        if (r.picture) { files.picture = `${name}.png`; writeFileSync(join(out, files.picture), r.picture); }
        return { ...r, files };
      };
      const n = k.runs ?? runs ?? c.runs ?? (k.intermittent ? 10 : 3), before = [], after = [];
      for (let i = 0; i < n; i++) { before.push(await once('before', i)); after.push(await once('after', i)); }
      let visual = null; const shots = (rs) => rs.map((r) => r.picture).filter(Boolean).map(decode);
      if (before[0].picture && after[0].picture) {
        const { picture, ...counts } = compare(shots(before), shots(after), k.region ? [...before, ...after].flatMap((r) => r.regions) : []);
        visual = { ...counts, file: `${folder}/difference.png` };
        writeFileSync(join(out, visual.file), encode(picture));
      }
      for (const r of [...before, ...after]) delete r.picture;
      const verdict = judge(k, { before, after, visual });
      results.push({ check: k, verdict, before, after, visual });
      say(`  ${verdict.ok ? 'ok  ' : 'STOP'}  ${k.title}: ${verdict.status}`);
    }

    // Then everywhere else. It is on by default for an app with pages, and off for a deployed site unless asked for.
    let rest = null; const asked = c.sweep && typeof c.sweep === 'object', pages = c.checks.filter((k) => k.kind === 'page');
    if (onlySweep || (c.sweep !== false && (asked || c.sweep === true || (!deployed && pages.length)))) {
      say(`  Looking at the rest of the app`);
      const plan = asked ? c.sweep : {}, meant = [...(plan.meant ?? []), ...pages.filter((k) => k.role === 'fix').map((k) => k.path)], apps = {};
      try {
        for (const s of ['before', 'after']) apps[s] = await shop.start(c, versions[s]);
        rest = await sweep({ ...plan, meant }, { apps, browser: await shop.browser(), out, red: shop.red.deep });
      } finally { for (const a of Object.values(apps)) await a.stop(); }
      say(`        ${rest.pages.length} page${rest.pages.length === 1 ? '' : 's'}, ${rest.plan.widths.length} widths`);
    }
    const strip = ({ dir, ...v }) => v, browsers = await shop.used();
    finished = true;
    return {
      tool: 'exhibit 0.3.1', started: started.toISOString(), seconds: Math.round((Date.now() - started) / 1000),
      machine: { system: `${platform()} ${release()}`, cores: cpus().length, node: process.version, browser: browsers.join(', ') || null },
      versions: { before: strip(versions.before), after: strip(versions.after) },
      case: c, only: onlySweep ? 'sweep' : null, edges, results, sweep: rest, conclusion: conclude(c, results, edges, rest, onlySweep),
    };
  } finally {
    if (!finished) rmSync(out, { recursive: true, force: true }); // half a run is not evidence
    await shop.close();
  }
}

const good = (r) => !r.error && r.expect.every((e) => e.ok) && !(r.symptom.length && r.symptom.every((e) => e.ok));
const reason = (r) => { const e = r.expect.find((x) => !x.ok); return r.error ?? (e ? `${e.say}, but it ${e.unmeasured ? `could not be measured: ${e.unmeasured}` : `was ${JSON.stringify(e.got)}`}` : 'the old symptom is back'); };

// Every bug that was ever proven fixed, checked again on today's code. No old version is needed.
export async function regress(cases, { cwd, ref = 'HEAD', say = () => {} }) {
  const top = git.topOf(cwd); if (!top) throw new Error('This is not a git repository.');
  const v = git.commitOf(top, ref), out = [], groups = new Map();
  for (const x of cases) { const k = JSON.stringify([x.c.setup ?? '', x.c.link ?? []]); groups.set(k, [...(groups.get(k) ?? []), x]); }
  for (const group of groups.values()) {
    const shop = workshop({ cwd, top, redact: group.flatMap((x) => x.c.redact ?? []) });
    try {
      const at = shop.checkout({ ...v }, 'now'); await shop.prepare(group[0].c, at, 'code');
      for (const { c, dir, path } of group) {
        const failed = [];
        for (const k of spread(c).filter((q) => q.expect?.length)) {
          const n = k.intermittent ? k.runs ?? c.runs ?? 10 : 1, seen = [];
          for (let i = 0; i < n; i++) seen.push(await shop.attempt(c, k, at, dir));
          // One bad run out of one could be bad luck, so look twice more before saying so.
          if (!k.intermittent && !good(seen[0])) for (let i = 0; i < 2; i++) seen.push(await shop.attempt(c, k, at, dir));
          const bad = seen.filter((r) => !good(r));
          if (bad.length) failed.push({ check: k.id, title: k.title, role: k.role, bad: bad.length, of: seen.length, why: reason(bad[0]) });
        }
        out.push({ id: c.id, title: c.title, path, failed }); say(`${failed.length ? 'STOP' : 'ok  '}  ${c.id}: ${c.title}`);
        for (const f of failed) say(`        ${f.title}: wrong in ${f.bad} of ${f.of} runs. ${f.why}.`);
      }
    } finally { await shop.close(); }
  }
  return { version: v, cases: out };
}

// Finds the commit that brought a bug in, by checking its symptom on older versions and halving the gap.
export async function origin(c, { cwd, caseDir, good: known, bad, check, say = () => {} }) {
  const top = git.topOf(cwd); if (!top) throw new Error('This is not a git repository.');
  const k = spread(c).find((q) => q.role === 'fix' && (!check || q.id === check)); if (!k) throw new Error(`There is no fix check${check ? ` called "${check}"` : ''} in this case.`);
  const end = git.commitOf(top, bad ?? c.before?.ref ?? 'HEAD'), line = git.git(top, ['rev-list', '--first-parent', '--reverse', end.commit]).split('\n'), seen = new Map();
  const has = async (i) => { // true, false, or null when that version cannot be checked
    if (seen.has(i)) return seen.get(i);
    const shop = workshop({ cwd, top, redact: c.redact }); let r = null;
    try {
      const v = shop.checkout({ commit: line[i] }, 'then'); await shop.prepare(c, v, 'version');
      for (let n = 0; n < (k.intermittent ? k.runs ?? c.runs ?? 10 : 1) && r !== true; n++) { const x = await shop.attempt(c, k, v, caseDir); r = x.symptom.every((e) => e.ok) ? true : x.error || x.symptom.some((e) => e.unmeasured) ? r : false; }
    } catch (e) { if (/could not be started\. Run:|need Playwright/.test(e.message)) throw e; } finally { await shop.close(); }
    say(`  ${line[i].slice(0, 7)}  ${r === null ? 'cannot be checked' : r ? 'has the bug' : 'does not'}`); seen.set(i, r); return r;
  };
  let hi = line.length - 1; if (!(await has(hi))) throw new Error(`${end.commit.slice(0, 7)} does not show the bug, so there is nothing to trace. Give a version that has it with --bad.`);
  let lo = -1;
  if (known) { lo = line.indexOf(git.commitOf(top, known).commit); if (lo < 0) throw new Error(`"${known}" is not an earlier version on the same line of history.`); if (await has(lo)) throw new Error(`"${known}" already has the bug. Give an older version.`); }
  else for (let step = 1; hi > 0; step *= 2) { const i = Math.max(0, hi - step), r = await has(i); if (r === false) { lo = i; break; } if (r) hi = i; if (i === 0) break; }
  while (hi - lo > 1) {
    const mid = (lo + hi) / 2, open = Array.from({ length: hi - lo - 1 }, (_, i) => lo + 1 + i).filter((i) => seen.get(i) !== null).sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid));
    if (!open.length) break;
    const r = await has(open[0]); if (r === true) hi = open[0]; else if (r === false) lo = open[0];
  }
  const about = (i) => { const [hash, date, subject] = git.git(top, ['log', '-1', '--format=%h%x02%as%x02%s', line[i]]).split('\x02'); return { hash, date, subject }; };
  return { from: about(hi), first: hi === 0, unseen: hi === 0 ? line.length - seen.size : 0, unsure: hi - lo > 1 && hi > 0 ? Array.from({ length: hi - lo - 1 }, (_, i) => about(lo + 1 + i)) : [], files: git.git(top, ['show', '--format=', '--name-only', line[hi]]).split('\n').filter(Boolean), looked: seen.size };
}
