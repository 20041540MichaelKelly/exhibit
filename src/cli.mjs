#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { leaveNothing } from './command.mjs';
import * as git from './git.mjs';
import { readApp, readCase } from './case.mjs';
import { pairs } from './edges.mjs';
import { edgesOf, riskMap } from './history.mjs';
import { allCases, lessons, tell } from './lessons.mjs';
import { signoff } from './signoff.mjs';
import { gather, sweep } from './sweep.mjs';
import { findPlaywright, openBrowser } from './page.mjs';
import { origin, prove, regress } from './run.mjs';
import { html, markdown } from './report.mjs';
import { redactor } from './redact.mjs';
import { seal, verify } from './seal.mjs';

const HELP = `exhibit: the evidence behind a staff QA engineer's word

Before and during the work
  exhibit map [--json]
      Which files have been the most trouble, from the project's own history
  exhibit edges [--before main] [--after HEAD|WORKTREE] [--json]
      What this change could break, worst first
  exhibit pairs factors.json
      Turns a table of options into the few combinations worth trying

Proving a fix
  exhibit init ID
      Starts a case in .exhibit/cases/
  exhibit prove CASE.json [--before REF] [--after REF] [--runs 3] [--out DIR] [--strict]
      Runs the case on the old and the new code, then looks over the rest of the app
  exhibit origin CASE.json [--good REF] [--bad REF] [--check ID]
      Finds the commit that brought the bug in
  exhibit verify DIR
      Checks that evidence was not edited and that the verdict follows from it

Looking after the whole app
  exhibit sweep [CASE.json] [--before REF] [--after REF] [--out DIR]
      Opens every page on the old and the new code and reports what got worse
  exhibit sweep --url URL
      The same for one running site: what is wrong with it now
  exhibit regress [--after REF|WORKTREE]
      Checks that every bug ever proven fixed is still fixed
  exhibit lessons [--json]
      What the bugs so far have in common
  exhibit signoff FILE.json
      Checks that advice to ship agrees with its evidence, and writes it up

  exhibit work NAME
      Makes a folder for notes and pictures that stays out of commits, and prints where it is
  exhibit doctor
      Checks that this machine has what is needed

Exit codes: 0 good, 1 not proven or got worse (or gaps, with --strict), 2 could not run`;

const START = (id) => ({
  id, title: 'What was wrong, in one sentence',
  before: { ref: 'main' }, after: { ref: 'HEAD' },
  serve: { command: 'npm start', ready: '/' }, link: ['node_modules'],
  criteria: [{ id: 'AC1', text: 'What was asked for, copied from the ticket' }],
  checks: [
    { id: 'fix', title: 'The thing that is now right', role: 'fix', criterion: 'AC1', kind: 'page', path: '/', viewport: [320, 568], region: 'main', symptom: [{ that: 'covered', of: '#pay', is: true }], expect: [{ that: 'covered', of: '#pay', is: false }] },
    { id: 'nearby', title: 'The thing next to it that must stay as it was', role: 'guard', kind: 'page', path: '/', same: true },
  ],
  cause: { kind: 'missed', what: 'Why it happened, in one sentence', where: 'src/file.js:1', earliest: 'unit', prevent: 'The one change that would stop the next one like it' },
  notTested: [{ what: 'What you left out', why: 'Why' }],
});

async function main() {
  leaveNothing();
  const { values: o, positionals: [cmd, arg] } = parseArgs({ allowPositionals: true, options: { before: { type: 'string' }, after: { type: 'string' }, json: { type: 'boolean' }, runs: { type: 'string' }, out: { type: 'string' }, strict: { type: 'boolean' }, url: { type: 'string' }, good: { type: 'string' }, bad: { type: 'string' }, check: { type: 'string' }, help: { type: 'boolean', short: 'h' } } });
  const cwd = process.cwd(), need = (what) => { if (!arg) throw new Error(`Say which ${what}. See: exhibit --help`); return arg; };
  if (o.help || !cmd) { console.log(HELP); return 0; }

  if (cmd === 'edges') {
    const top = git.topOf(cwd); if (!top) throw new Error('This is not a git repository.');
    const after = git.commitOf(top, o.after ?? 'HEAD'), before = o.before ? git.commitOf(top, git.tryGit(top, 'merge-base', o.before, after.commit) ?? o.before) : git.defaultBefore(top, after.commit);
    const found = edgesOf(top, before.commit, after.commit, git.diff(top, before.commit, after.commit));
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
  // What Exhibit writes for itself stays out of commits, without touching the project's own .gitignore.
  const keepTidy = (dir) => { const p = join(dir, '.gitignore'); if (!existsSync(p)) { mkdirSync(dir, { recursive: true }); writeFileSync(p, 'runs/\nwork/\nbrowser/\nsignoff.*\n'); } };
  if (cmd === 'init') {
    const id = need('ticket or name'), p = join(git.topOf(cwd) ?? cwd, '.exhibit', 'cases', `${id}.json`);
    if (!/^[\w.-]+$/.test(id)) throw new Error('Use letters, digits, dots and dashes for the name.');
    if (existsSync(p)) throw new Error(`${relative(cwd, p)} already exists.`);
    keepTidy(dirname(dirname(p))); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, `${JSON.stringify(START(id), null, 2)}\n`); console.log(relative(cwd, p)); return 0;
  }
  const home = () => join(git.topOf(cwd) ?? cwd, '.exhibit'), stamp = () => new Date().toISOString().replace(/\D/g, '').slice(0, 17);
  if (cmd === 'work') { const name = arg ?? 'notes'; if (!/^[\w.-]+$/.test(name) || name.startsWith('.')) throw new Error('Give the folder a short name, such as WEB-123.'); const root = home(), p = join(root, 'work', name); keepTidy(root); mkdirSync(p, { recursive: true }); console.log(relative(cwd, p) || '.'); return 0; }
  const folder = (name) => { const out = resolve(o.out ?? join(home(), 'runs', `${name}-${stamp()}`)); if (existsSync(out)) throw new Error(`${relative(cwd, out) || out} already exists. Evidence is never overwritten.`); if (!o.out) keepTidy(home()); return out; };

  if (cmd === 'sweep' && o.url) {
    const out = folder('look'), browser = await openBrowser([cwd]); let r;
    try { r = await sweep(readApp(join(cwd, 'x'))?.sweep || {}, { apps: { after: { url: new URL(o.url).href } }, browser, out, red: redactor().deep }); } finally { await browser.close(); }
    writeFileSync(join(out, 'sweep.json'), `${JSON.stringify(r, null, 2)}\n`);
    const found = gather(r, () => true).sort((x, y) => (x.risk === y.risk ? 0 : x.risk === 'high' ? -1 : 1));
    console.log(`${r.pages.length} page${r.pages.length === 1 ? '' : 's'} at ${r.plan.widths.join(' and ')} px: ${r.pages.join(', ')}\n`);
    for (const f of found) console.log(`${f.risk === 'high' ? 'HIGH  ' : 'normal'}  ${f.say}${f.when === 'sometimes' ? ', now and then' : ''}`);
    if (!found.length) console.log('Nothing obvious is wrong. That says nothing about whether it does the right thing.');
    if (r.left) console.log(`\n${r.left} more pages were found and not opened.`);
    console.log(`\nPictures of every page: ${relative(cwd, join(out, 'evidence', 'sweep'))}`);
    return found.some((f) => f.risk === 'high') ? 1 : 0;
  }
  if (cmd === 'prove' || cmd === 'sweep') {
    const onlySweep = cmd === 'sweep'; let path = arg && resolve(arg), c;
    if (!onlySweep) need('case file');
    if (path) c = readCase(path); else { path = join(home(), 'app.json'); const app = readApp(path); if (!app?.serve) throw new Error('Say how to start the app in .exhibit/app.json, such as { "serve": { "command": "npm start" } }, or name a case that does.'); c = { id: 'sweep', title: 'What this change did to the rest of the app', checks: [], ...app }; }
    for (const v of ['before', 'after']) if (o[v]) c[v] = { ref: o[v] };
    if (!!c.before?.url !== !!c.after?.url) throw new Error('This case compares two addresses, so --before and --after need to be used together.');
    const runs = o.runs === undefined ? undefined : Number(o.runs);
    if (runs !== undefined && !(Number.isInteger(runs) && runs > 0)) throw new Error('--runs must be a whole number.');
    const out = folder(onlySweep ? 'sweep' : c.id);
    console.log(`${c.id}: ${c.title}`);
    const red = redactor(c.redact), r = await prove(c, { cwd, caseDir: dirname(path), out, runs, onlySweep, say: console.log });
    r.case = red.deep(r.case); r.results = r.results.map((x) => ({ ...x, check: red.deep(x.check) }));
    writeFileSync(join(out, 'results.json'), `${JSON.stringify(r, null, 2)}\n`);
    writeFileSync(join(out, 'report.md'), markdown(r)); writeFileSync(join(out, 'report.html'), html(r, out)); seal(out);
    const { verdict, blockers, gaps } = r.conclusion;
    console.log(`\n${verdict.toUpperCase()}`);
    for (const b of blockers) console.log(`  STOP  ${b}`);
    for (const g of gaps) console.log(`  gap   ${g}`);
    console.log(`\n${relative(cwd, join(out, 'report.html'))}`);
    return blockers.length || (o.strict && gaps.length) ? 1 : 0;
  }
  if (cmd === 'regress') {
    const { cases, broken } = allCases(join(home(), 'cases')), live = cases.filter((x) => !x.c.retired && !x.c.after?.url);
    for (const b of broken) console.log(b);
    if (!live.length) { console.log('There are no cases to check yet. Each bug you prove fixed adds one.'); return broken.length ? 1 : 0; }
    const r = await regress(live, { cwd, ref: o.after ?? 'HEAD', say: o.json ? () => {} : console.log }), back = r.cases.filter((x) => x.failed.length);
    if (o.json) console.log(JSON.stringify(r, null, 2));
    else console.log(`\n${back.length ? `${back.length} of ${live.length} old bugs need a look. To find the commit: exhibit origin ${relative(cwd, back[0].path)} --good <the version that fixed it> --bad HEAD` : `All ${live.length} old bugs are still fixed.`}${cases.length > live.length ? ` ${cases.length - live.length} not checked (retired, or on a deployed site).` : ''}`);
    return back.length || broken.length ? 1 : 0;
  }
  if (cmd === 'origin') {
    const path = resolve(need('case file')), c = readCase(path), r = await origin(c, { cwd, caseDir: dirname(path), good: o.good, bad: o.bad, check: o.check, say: console.log });
    if (r.first) console.log(`\n${r.unseen ? 'Every version looked at has the bug, back to' : 'It has been there since'} the first commit, ${r.from.hash} (${r.from.date}): ${r.from.subject}${r.unseen ? `\n${r.unseen} versions in between were not looked at. If it was ever fixed and came back, give the version that fixed it with --good.` : ''}`);
    else if (r.unsure.length) console.log(`\nIt came in with ${r.from.hash} or one of the ${r.unsure.length} before it, which could not be checked: ${r.unsure.map((u) => u.hash).join(', ')}`);
    else console.log(`\nIt came in with ${r.from.hash} (${r.from.date}): ${r.from.subject}\nThat commit changed ${r.files.slice(0, 8).join(', ')}${r.files.length > 8 ? ` and ${r.files.length - 8} more` : ''}`);
    return 0;
  }
  if (cmd === 'map') {
    const top = git.topOf(cwd); if (!top) throw new Error('This is not a git repository.');
    const m = riskMap(top); if (o.json) { console.log(JSON.stringify(m, null, 2)); return 0; }
    const day = (t) => new Date(t * 1000).toISOString().slice(0, 10);
    console.log(`${m.commits} commit${m.commits === 1 ? "" : "s"}, ${m.fixes} of them fixes, ${day(m.from)} to ${day(m.to)}\n`);
    if (m.commits < 30) console.log('That is a short history, so treat this as a hint.\n');
    console.log('trouble  changes  fixes  with a test');
    for (const f of m.files) console.log(`${String(f.score).padStart(7)}  ${String(f.changes).padStart(7)}  ${String(f.fixes).padStart(5)}  ${`${Math.round((f.withTest / f.changes) * 100)}%`.padStart(11)}  ${f.path}${f.lastFix ? `\n${' '.repeat(37)}last fix: ${f.lastFix.subject.slice(0, 90)}` : ''}`);
    console.log(`\nTrouble counts changes, recent ones most, and fixes three times. "With a test" is how often a test changed in the same commit.`);
    return 0;
  }
  if (cmd === 'lessons') { const { cases, broken } = allCases(join(home(), 'cases')), l = lessons(cases); console.log(o.json ? JSON.stringify(l, null, 2) : [...broken, tell(l)].join('\n')); return 0; }
  if (cmd === 'signoff') {
    const r = signoff(resolve(need('sign-off')), cwd);
    if (r.wrong.length) { console.log('This sign-off does not stand:'); for (const w of r.wrong) console.log(`  - ${w}`); return 1; }
    console.log(`${r.text}\n${r.out}`); return 0;
  }
  if (cmd === 'verify') {
    const r = verify(resolve(need('folder')));
    if (r.wrong.length) { console.log(`Do not rely on ${basename(resolve(arg))}:`); for (const w of r.wrong) console.log(`  - ${w}`); return 1; }
    console.log(`${r.count} files are as they were sealed, and the observations still say: ${r.verdict}.\nThis shows nobody edited the files, not that the run was honest. To be sure of that, run the case again.`); return 0;
  }
  if (cmd === 'doctor') {
    let ok = true; const line = (good, t) => { ok &&= good; console.log(`${good ? 'ok  ' : 'STOP'}  ${t}`); };
    line(Number(process.versions.node.split('.')[0]) >= 22, `Node ${process.versions.node} (22 or later is needed)`);
    line(!!git.tryGit(cwd, '--version'), `${git.tryGit(cwd, '--version') ?? 'git was not found'}`);
    const top = git.topOf(cwd); line(!!top, top ? `Repository, compared with ${git.baseOf(top) ?? 'nothing: no main branch was found'}` : 'Not in a git repository');
    try { await findPlaywright([cwd]); const b = await openBrowser([cwd]); line(true, `Browser ${b.version()}`); await b.close(); } catch (e) { line(false, e.message.split('\n')[0]); }
    const extra = (good, t, how) => console.log(`${good ? 'ok  ' : 'none'}  ${t}${good ? '' : `. Optional: ${how}`}`), run = (c, a) => spawnSync(c, a, { encoding: 'utf8', timeout: 15_000 });
    extra(run('gh', ['auth', 'status']).status === 0, 'GitHub, for pull requests and issues', 'install gh and run gh auth login');
    const jira = ['JIRA_BASE_URL', 'JIRA_EMAIL', 'JIRA_API_TOKEN'].filter((v) => !process.env[v]);
    extra(!jira.length && run('python3', ['--version']).status === 0, 'Jira from the command line', jira.length ? `set ${jira.join(', ')}, or sign in through /mcp in Claude Code` : 'qa-jira needs Python 3');
    extra(!!readApp(join(cwd, 'x')), 'How to start the app, in .exhibit/app.json', 'saves saying it in every case');
    return ok ? 0 : 1;
  }
  throw new Error(`There is no "${cmd}" command. See: exhibit --help`);
}
main().then((code) => { process.exitCode = code; }, (e) => { console.error(e.message); process.exitCode = 2; });
