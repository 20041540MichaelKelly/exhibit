#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import * as git from './git.mjs';
import { readCase } from './case.mjs';
import { edgesIn, pairs } from './edges.mjs';
import { findPlaywright, openBrowser } from './page.mjs';
import { prove } from './run.mjs';
import { html, markdown } from './report.mjs';
import { redactor } from './redact.mjs';
import { seal, verify } from './seal.mjs';

const HELP = `exhibit: proves a fix by running the same check on the old code and the new code

  exhibit edges [--before main] [--after HEAD|WORKTREE] [--json]
      Lists the edge cases this change raises, worst first
  exhibit pairs factors.json
      Turns a table of options into the few combinations worth trying
  exhibit init ID
      Starts a case file in .exhibit/cases/
  exhibit prove CASE.json [--before REF] [--after REF] [--runs 3] [--out DIR] [--strict]
      Runs the case on both versions and writes the evidence
  exhibit verify DIR
      Checks that evidence was not edited and that the verdict follows from it
  exhibit doctor
      Checks that this machine has what is needed

Exit codes: 0 proven, 1 not proven (or gaps, with --strict), 2 could not run`;

const START = (id) => ({
  id, title: 'What was wrong, in one sentence',
  before: { ref: 'main' }, after: { ref: 'HEAD' },
  serve: { command: 'npm start', ready: '/' }, link: ['node_modules'],
  criteria: [{ id: 'AC1', text: 'What was asked for, copied from the ticket' }],
  checks: [
    { id: 'fix', title: 'The thing that is now right', role: 'fix', criterion: 'AC1', kind: 'page', path: '/', viewport: [320, 568], region: 'main', symptom: [{ that: 'covered', of: '#pay', is: true }], expect: [{ that: 'covered', of: '#pay', is: false }] },
    { id: 'nearby', title: 'The thing next to it that must stay as it was', role: 'guard', kind: 'page', path: '/', same: true },
  ],
  notTested: [{ what: 'Safari', why: 'Only Chromium was available.' }],
});

async function main() {
  const { values: o, positionals: [cmd, arg] } = parseArgs({ allowPositionals: true, options: { before: { type: 'string' }, after: { type: 'string' }, json: { type: 'boolean' }, runs: { type: 'string' }, out: { type: 'string' }, strict: { type: 'boolean' }, help: { type: 'boolean', short: 'h' } } });
  const cwd = process.cwd(), need = (what) => { if (!arg) throw new Error(`Say which ${what}. See: exhibit --help`); return arg; };
  if (o.help || !cmd) { console.log(HELP); return 0; }

  if (cmd === 'edges') {
    const top = git.topOf(cwd); if (!top) throw new Error('This is not a git repository.');
    const after = git.commitOf(top, o.after ?? 'HEAD'), before = o.before ? git.commitOf(top, git.tryGit(top, 'merge-base', o.before, after.commit) ?? o.before) : git.defaultBefore(top, after.commit);
    const found = edgesIn(git.diff(top, before.commit, after.commit));
    if (o.json) console.log(JSON.stringify(found, null, 2));
    else if (!found.length) console.log('Nothing in this change matches a known kind of edge case. That is not the same as having none.');
    else for (const e of found) console.log(`${e.id}  ${e.risk === 'high' ? 'HIGH  ' : 'normal'}  ${e.where}${e.more ? ` and ${e.more} more` : ''}\n           ${e.code}\n           ${e.ask}\n`);
    return 0;
  }
  if (cmd === 'pairs') {
    const { never = [], ...factors } = JSON.parse(readFileSync(need('file'), 'utf8')), r = pairs(factors, never);
    if (o.json) { console.log(JSON.stringify(r.rows, null, 2)); return 0; }
    console.log(`${r.rows.length} combinations cover every pair, out of ${r.all} in all.\n`); console.table(r.rows);
    if (r.impossible.length) console.log(`Ruled out by "never": ${r.impossible.map((x) => JSON.stringify(x)).join(', ')}`);
    return 0;
  }
  if (cmd === 'init') {
    const id = need('ticket or name'), p = join(git.topOf(cwd) ?? cwd, '.exhibit', 'cases', `${id}.json`);
    if (!/^[\w.-]+$/.test(id)) throw new Error('Use letters, digits, dots and dashes for the name.');
    if (existsSync(p)) throw new Error(`${relative(cwd, p)} already exists.`);
    mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, `${JSON.stringify(START(id), null, 2)}\n`); console.log(relative(cwd, p)); return 0;
  }
  if (cmd === 'prove') {
    const path = resolve(need('case file')), c = readCase(path);
    for (const v of ['before', 'after']) if (o[v]) c[v] = { ref: o[v] };
    if (!!c.before?.url !== !!c.after?.url) throw new Error('This case compares two addresses, so --before and --after need to be used together.');
    const runs = o.runs === undefined ? undefined : Number(o.runs);
    if (runs !== undefined && !(Number.isInteger(runs) && runs > 0)) throw new Error('--runs must be a whole number.');
    const out = resolve(o.out ?? join(git.topOf(cwd) ?? cwd, '.exhibit', 'runs', `${c.id}-${new Date().toISOString().replace(/\D/g, '').slice(0, 17)}`));
    if (existsSync(out)) throw new Error(`${relative(cwd, out) || out} already exists. Evidence is never overwritten.`);
    console.log(`${c.id}: ${c.title}`);
    const red = redactor(c.redact), r = await prove(c, { cwd, caseDir: dirname(path), out, runs, say: console.log });
    r.case = red.deep(r.case); r.results = r.results.map((x) => ({ ...x, check: red.deep(x.check) }));
    writeFileSync(join(out, 'results.json'), `${JSON.stringify(r, null, 2)}\n`);
    writeFileSync(join(out, 'report.md'), markdown(r)); writeFileSync(join(out, 'report.html'), html(r, out)); seal(out);
    const { verdict, blockers, gaps } = r.conclusion;
    console.log(`\n${verdict.toUpperCase()}`);
    for (const b of blockers) console.log(`  STOP  ${b}`);
    for (const g of gaps) console.log(`  gap   ${g}`);
    console.log(`\n${relative(cwd, join(out, 'report.html'))}`);
    return verdict === 'not proven' || (o.strict && gaps.length) ? 1 : 0;
  }
  if (cmd === 'verify') {
    const r = verify(resolve(need('folder')));
    if (r.wrong.length) { console.log(`Do not rely on ${basename(resolve(arg))}:`); for (const w of r.wrong) console.log(`  - ${w}`); return 1; }
    console.log(`${r.count} files are as they were sealed, and the observations still give: ${r.verdict}.\nThis shows nobody edited the files, not that the run was honest. To be sure of that, run the case again.`); return 0;
  }
  if (cmd === 'doctor') {
    let ok = true; const line = (good, t) => { ok &&= good; console.log(`${good ? 'ok  ' : 'STOP'}  ${t}`); };
    line(Number(process.versions.node.split('.')[0]) >= 22, `Node ${process.versions.node} (22 or later is needed)`);
    line(!!git.tryGit(cwd, '--version'), `${git.tryGit(cwd, '--version') ?? 'git was not found'}`);
    const top = git.topOf(cwd); line(!!top, top ? `Repository, compared with ${git.baseOf(top) ?? 'nothing: no main branch was found'}` : 'Not in a git repository');
    try { await findPlaywright([cwd]); const b = await openBrowser([cwd]); line(true, `Browser ${b.version()}`); await b.close(); } catch (e) { line(false, e.message.split('\n')[0]); }
    return ok ? 0 : 1;
  }
  throw new Error(`There is no "${cmd}" command. See: exhibit --help`);
}
main().then((code) => { process.exitCode = code; }, (e) => { console.error(e.message); process.exitCode = 2; });
