// Runs a command in one version of the code and measures what came out.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { check, CannotMeasure, dig } from './expect.mjs';

// What is running and what was made, so that being stopped half way leaves neither behind.
const live = new Set(), made = new Set();
export function born(p) { live.add(p.pid); p.on('exit', () => live.delete(p.pid)); return p; }
export function folder(prefix) { const d = mkdtempSync(join(tmpdir(), prefix)); made.add(d); return d; }
export function leaveNothing() {
  for (const [s, n] of [['SIGHUP', 1], ['SIGINT', 2], ['SIGTERM', 15]]) process.on(s, () => {
    for (const pid of live) try { process.kill(-pid, 'SIGKILL'); } catch { /* already gone */ }
    for (const d of made) try { rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); } catch { /* something in it is still closing */ }
    process.exit(128 + n);
  });
}

const LIMIT = 2_000_000;
export function sh(command, { cwd, env, stdin = '', timeout = 120_000 } = {}) {
  return new Promise((done) => {
    const started = performance.now(), p = born(spawn('sh', ['-c', command], { cwd, env: { ...process.env, ...env }, detached: true }));
    let stdout = '', stderr = '', timedOut = false;
    p.stdout.on('data', (d) => { if (stdout.length < LIMIT) stdout += d; });
    p.stderr.on('data', (d) => { if (stderr.length < LIMIT) stderr += d; });
    p.stdin.on('error', () => {}); p.stdin.end(stdin);
    const timer = setTimeout(() => { timedOut = true; try { process.kill(-p.pid, 'SIGKILL'); } catch { /* already gone */ } }, timeout);
    p.on('error', (e) => { stderr += e.message; });
    p.on('close', (code, signal) => { clearTimeout(timer); done({ exit: code ?? 128, signal, stdout, stderr, timedOut, ms: Math.round(performance.now() - started) }); });
  });
}

export async function command(c, ctx) {
  const r = await sh(c.run, { cwd: resolve(ctx.dir, c.cwd ?? '.'), stdin: c.stdin, timeout: c.timeout, env: { ...ctx.env, ...c.env } });
  const error = r.timedOut ? `the command was stopped after ${(c.timeout ?? 120_000) / 1000} seconds`
    : r.exit === 127 ? `the command was not found: ${r.stderr.trim().split('\n').pop()}` : null;
  let json;
  const measure = (e) => {
    if (e.that === 'error') return error ?? '';
    if (['exit', 'stdout', 'stderr', 'ms'].includes(e.that)) return typeof r[e.that] === 'string' ? r[e.that].trim() : r[e.that];
    if (e.that === 'lines') return r.stdout.split('\n').filter((l) => l.trim()).length;
    if (e.that === 'json' || e.that.startsWith('json.') || e.that.startsWith('json[')) {
      try { json ??= JSON.parse(r.stdout); } catch { throw new CannotMeasure('stdout is not JSON'); }
      return dig(json, e.that.slice(4));
    }
    throw new CannotMeasure(`a command has no "${e.that}"`);
  };
  return { error, ms: r.ms, expect: await check(c.expect, measure), symptom: await check(c.symptom, measure), record: { run: c.run, exit: r.exit, ms: r.ms, stdout: r.stdout, stderr: r.stderr } };
}
export const THAT = /^(error|exit|stdout|stderr|ms|lines|json([.[].*)?)$/;
