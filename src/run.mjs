// Runs every check on both versions, old and new in turn, each time with a freshly started app.
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { cpus, platform, release, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import * as git from './git.mjs';
import { command, sh } from './command.mjs';
import { http } from './http.mjs';
import { openBrowser, page } from './page.mjs';
import { compare, decode, encode } from './png.mjs';
import { redactor } from './redact.mjs';
import { conclude, judge } from './verdict.mjs';
import { edgesIn } from './edges.mjs';

const KINDS = { page, http, command };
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

export async function prove(c, { cwd, caseDir, out, runs, say = () => {} }) {
  const work = mkdtempSync(join(tmpdir(), 'exhibit-')), red = redactor(c.redact), deployed = !!c.before?.url, versions = {}; let top = null, edges = [], browser = null;
  const started = new Date();
  let finished = false;
  try {
    if (deployed) for (const v of ['before', 'after']) versions[v] = { url: new URL(c[v].url).href, dir: cwd };
    else {
      top = git.topOf(cwd);
      if (!top) throw new Error('This is not a git repository, so there is no old version to compare with. Give "before" and "after" a "url" instead.');
      const after = git.commitOf(top, c.after?.ref ?? 'HEAD');
      const before = c.before?.ref ? git.commitOf(top, c.before.ref) : git.defaultBefore(top, after.commit);
      if (before.commit === after.commit) throw new Error('The old and the new version are the same commit.');
      if (!c.after?.ref && git.tryGit(top, 'status', '--porcelain', '--untracked-files=no')) say('  Note: uncommitted changes are not included. Commit them, or set "after": { "ref": "WORKTREE" }.');
      const textDiff = git.diff(top, before.commit, after.commit);
      if (!textDiff) throw new Error('The two versions contain the same code.');
      edges = edgesIn(textDiff);
      for (const [name, v] of Object.entries({ before, after })) { v.dir = join(work, name); git.checkout(top, v.commit, v.dir); versions[name] = v; }
      if (c.carry) git.carry(after.dir, before.dir, c.carry);
      for (const [name, v] of Object.entries(versions)) {
        if (c.link) git.link(top, v.dir, c.link);
        if (c.setup) { say(`  Setting up the ${name === 'before' ? 'old' : 'new'} version`); const r = await sh(c.setup, { cwd: v.dir, timeout: 900_000 }); if (r.exit) throw new Error(`Setup failed on the ${name === 'before' ? 'old' : 'new'} version: ${red.text(r.stderr.trim() || r.stdout.trim()).split('\n').slice(-5).join('\n')}`); }
      }
    }
    if (c.checks.some((k) => k.kind === 'page')) browser = await openBrowser([versions.after.dir, top, cwd].filter(Boolean));

    mkdirSync(join(out, 'evidence'), { recursive: true });
    const once = async (k, side, i) => {
      const v = versions[side], tmp = mkdtempSync(join(work, 'run-')), name = `${side}-${i + 1}`;
      const env = { EXHIBIT_CASE_DIR: caseDir, EXHIBIT_VERSION_DIR: v.dir, EXHIBIT_TMP: tmp };
      const app = !deployed && c.serve && (k.kind !== 'command' || k.server) ? await startApp(c.serve, v.dir, env) : { url: v.url, stop: async () => {}, log: () => '' };
      let r;
      try {
        if (app.error) r = { error: app.error, expect: [], symptom: [], record: {} };
        else r = await KINDS[k.kind](k, { dir: v.dir, url: app.url, browser, env: { ...env, ...(app.url && { URL: app.url }) } });
      } catch (e) { r = { error: e.message.split('\n')[0], expect: [], symptom: [], record: {} }; } finally { await app.stop(); }
      const { picture, regions = [], record, ...seen } = r;
      const files = { record: `evidence/${k.id}/${name}.json` };
      writeFileSync(join(out, files.record), `${JSON.stringify(red.deep(record), null, 2)}\n`);
      if (app.log().trim()) { files.log = `evidence/${k.id}/${name}.log`; writeFileSync(join(out, files.log), red.text(app.log())); }
      if (picture) { files.picture = `evidence/${k.id}/${name}.png`; writeFileSync(join(out, files.picture), picture); }
      return { ...red.deep(seen), regions, files, picture };
    };

    const results = [];
    for (const k of c.checks) {
      mkdirSync(join(out, 'evidence', k.id), { recursive: true });
      const n = k.runs ?? runs ?? c.runs ?? (k.intermittent ? 10 : 3), before = [], after = [];
      for (let i = 0; i < n; i++) { before.push(await once(k, 'before', i)); after.push(await once(k, 'after', i)); }
      let visual = null; const shots = (rs) => rs.map((r) => r.picture).filter(Boolean).map(decode);
      if (before[0].picture && after[0].picture) {
        const { picture, ...counts } = compare(shots(before), shots(after), k.region ? [...before, ...after].flatMap((r) => r.regions) : []);
        visual = { ...counts, file: `evidence/${k.id}/difference.png` };
        writeFileSync(join(out, visual.file), encode(picture));
      }
      for (const r of [...before, ...after]) delete r.picture;
      const verdict = judge(k, { before, after, visual });
      results.push({ check: k, verdict, before, after, visual });
      say(`  ${verdict.ok ? 'ok  ' : 'STOP'}  ${k.title}: ${verdict.status}`);
    }
    const strip = ({ dir, ...v }) => v;
    finished = true;
    return {
      tool: 'exhibit 0.1.0', started: started.toISOString(), seconds: Math.round((Date.now() - started) / 1000),
      machine: { system: `${platform()} ${release()}`, cores: cpus().length, node: process.version, browser: browser ? `Chromium ${browser.version()}` : null },
      versions: { before: strip(versions.before), after: strip(versions.after) },
      case: c, edges, results, conclusion: conclude(c, results, edges),
    };
  } finally {
    await browser?.close();
    if (!finished) rmSync(out, { recursive: true, force: true }); // half a run is not evidence
    if (top) for (const v of Object.values(versions)) if (v.dir) git.dropCheckout(top, v.dir);
    rmSync(work, { recursive: true, force: true });
  }
}
