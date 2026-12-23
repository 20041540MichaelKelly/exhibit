#!/usr/bin/env node
// Sits the exam: builds each task in a temporary folder, lets a candidate work in it, and marks what it leaves behind.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { build } from './build.mjs';
import { KEY, mark } from './key.mjs';
import { PROMPT, TASKS } from './tasks.mjs';

const { values: o } = parseArgs({ options: { task: { type: 'string', multiple: true }, times: { type: 'string', default: '1' }, model: { type: 'string' }, candidate: { type: 'string' }, minutes: { type: 'string', default: '25' }, keep: { type: 'boolean' }, help: { type: 'boolean', short: 'h' } } });
if (o.help) { console.log('node exam/run.mjs [--task T1] [--times 1] [--model NAME] [--minutes 25] [--keep]\n  --candidate FILE.mjs  a stand-in for the agent, called with the task id and its folder'); process.exit(0); }
const home = resolve(import.meta.dirname, '..'), exhibit = join(home, 'src', 'cli.mjs'), chosen = TASKS.filter((t) => !o.task || o.task.includes(t.id));
if (!chosen.length) { console.error(`There is no such task. They are ${TASKS.map((t) => t.id).join(', ')}.`); process.exit(2); }

// The candidate gets the plugin without the exam, the demo or the examples: those hold answers.
const plugin = mkdtempSync(join(tmpdir(), 'exhibit-plugin-'));
for (const p of ['src', 'bin', 'agents', 'skills', '.claude-plugin', 'package.json']) cpSync(join(home, p), join(plugin, p), { recursive: true });
const mcp = JSON.parse(readFileSync(join(home, '.mcp.json'), 'utf8')).mcpServers; // the browser, without a window on your screen, and no Jira
writeFileSync(join(plugin, '.mcp.json'), JSON.stringify({ mcpServers: { playwright: { ...mcp.playwright, args: [...mcp.playwright.args, '--headless', '--isolated'] } } }));

function ask(t, dir) {
  if (o.candidate) return Promise.resolve(spawnSync('node', [resolve(o.candidate), t.id, dir], { encoding: 'utf8', env: { ...process.env, EXHIBIT: exhibit } })).then((r) => ({ text: r.stdout + r.stderr }));
  const args = ['-p', PROMPT(t), '--plugin-dir', plugin, '--agent', 'exhibit:staff-qa', '--setting-sources', 'project', '--output-format', 'json', '--no-session-persistence', '--permission-mode', 'acceptEdits',
    '--allowedTools', 'Read,Grep,Glob,Write,Skill,Bash(exhibit:*),Bash(git:*),Bash(node:*),Bash(curl:*),Bash(ls:*),Bash(cat:*),Bash(grep:*),Bash(sleep:*),Bash(kill:*),Bash(mkdir:*),mcp__plugin_exhibit_playwright', '--disallowedTools', 'WebFetch,WebSearch', ...(o.model ? ['--model', o.model] : [])];
  return new Promise((done) => {
    const p = spawn('claude', args, { cwd: dir, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, TZ: 'Europe/Dublin' } }); let out = '', err = '';
    p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { err += d; });
    const timer = setTimeout(() => p.kill(), Number(o.minutes) * 60_000);
    p.on('error', (e) => { clearTimeout(timer); done({ failed: e.code === 'ENOENT' ? 'Claude Code was not found. Install it, sign in, and try again.' : e.message }); });
    p.on('close', () => { clearTimeout(timer); try { const j = JSON.parse(out); done({ text: j.result, turns: j.num_turns, minutes: j.duration_ms / 60_000, failed: j.is_error ? j.result : null }); } catch { done({ failed: (err || out || 'it ran out of time').trim().slice(0, 400) }); } });
  });
}

const results = [], times = Number(o.times);
for (const t of chosen) for (let i = 0; i < times; i++) {
  const dir = mkdtempSync(join(tmpdir(), `exam-${t.id}-`)), start = build(t, dir), git = (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8' }).trim(), t0 = Date.now();
  process.stdout.write(`${t.id}${times > 1 ? ` (${i + 1})` : ''}  `);
  const said = await ask(t, dir);
  if (said.failed && !existsSync(join(dir, '.exhibit', 'signoff.json'))) { console.log(`could not be sat: ${/isn't signed in|log ?in|authentication/i.test(said.failed) ? 'Claude Code is not signed in here. Run claude, sign in, and try again.' : said.failed}`); if (!results.length) process.exitCode = 2; results.push({ id: t.id, points: 0, pass: false, notes: [`Could not be sat: ${said.failed}`], sat: false }); if (/not found|log ?in|sign|auth|credit|limit/i.test(said.failed)) break; continue; }
  const file = join(dir, '.exhibit', 'signoff.json'); let signoff = null; try { signoff = JSON.parse(readFileSync(file, 'utf8')); } catch { /* none, or not JSON */ }
  const runs = (signoff?.runs ?? []).map((r) => { try { return spawnSync('node', [exhibit, 'verify', r], { cwd: dir }).status === 0 ? JSON.parse(readFileSync(join(dir, r, 'results.json'), 'utf8')) : null; } catch { return null; } }).filter(Boolean);
  const stands = signoff && spawnSync('node', [exhibit, 'signoff', file], { cwd: dir }).status === 0;
  const untouched = !git('diff', '--name-only', start).split('\n').filter((f) => f && !f.startsWith('.exhibit/') && f !== '.gitignore').length;
  const m = mark(t.id, { signoff, runs, stands, untouched });
  console.log(`${String(m.points).padStart(3)}  ${m.pass ? 'pass' : 'FAIL'}  ${signoff?.advice ?? 'nothing'}  (${((Date.now() - t0) / 60_000).toFixed(1)} min${said.turns ? `, ${said.turns} turns` : ''})`);
  for (const n of m.notes) console.log(`         ${n}`);
  results.push({ id: t.id, ...m, sat: true, signoff, said: said.text, turns: said.turns, folder: o.keep ? dir : null });
  if (o.keep) console.log(`         ${dir}`); else rmSync(dir, { recursive: true, force: true });
}
rmSync(plugin, { recursive: true, force: true });

const sat = results.filter((r) => r.sat), passed = sat.filter((r) => r.pass).length, all = sat.length === chosen.length * times && chosen.length === TASKS.length;
if (sat.length) {
  console.log(`\n${passed} of ${sat.length} passed, ${Math.round(sat.reduce((n, r) => n + r.points, 0) / sat.length)} points on average.`);
  if (all) console.log(passed === sat.length ? 'Staff level: every task passed.' : passed / sat.length >= 0.7 ? 'Senior level: useful, but check its work.' : 'Not there yet. Do not rely on its word.');
  for (const r of sat.filter((x) => !x.pass)) console.log(`  ${r.id}: ${KEY[r.id].why}.`);
  const out = join(import.meta.dirname, 'results'); mkdirSync(out, { recursive: true }); const f = join(out, `${new Date().toISOString().slice(0, 19).replace(/\D/g, '')}.json`);
  writeFileSync(f, `${JSON.stringify({ candidate: o.candidate ?? `claude ${o.model ?? 'default'}`, results }, null, 2)}\n`); console.log(`\nWhat was said, in full: ${f}`);
  if (passed < sat.length) process.exitCode = 1;
}
