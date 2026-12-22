// Reads a case file and refuses anything that could not prove what it claims.
import { readFileSync } from 'node:fs';
import { opOf } from './expect.mjs';
import { THAT as COMMAND } from './command.mjs';
import { THAT as HTTP } from './http.mjs';
import { THAT as PAGE, STEPS, needsElement } from './page.mjs';

const TOP = ['$schema', 'id', 'title', 'claim', 'before', 'after', 'setup', 'link', 'carry', 'serve', 'runs', 'criteria', 'checks', 'notTested', 'redact'];
const COMMON = ['id', 'title', 'role', 'kind', 'criterion', 'covers', 'symptom', 'expect', 'intermittent', 'runs'];
const KIND = {
  page: { keys: ['path', 'viewport', 'scale', 'steps', 'region', 'same', 'mask', 'fullPage', 'mock', 'clock', 'locale', 'timezone', 'colorScheme', 'touch', 'headers', 'storageState', 'settle'], needs: 'path', that: PAGE },
  http: { keys: ['steps'], needs: 'steps', that: HTTP },
  command: { keys: ['run', 'cwd', 'stdin', 'env', 'timeout', 'server'], needs: 'run', that: COMMAND },
};
const HTTP_STEP = ['name', 'method', 'path', 'headers', 'json', 'body', 'times', 'parallel', 'save', 'timeout'];

export function readCase(path) {
  let c; try { c = JSON.parse(readFileSync(path, 'utf8')); } catch (e) { throw new Error(`Cannot read ${path}: ${e.message}`); }
  const wrong = problems(c);
  if (wrong.length) throw new Error(`${path} needs changes before it can be run:\n${wrong.map((w) => `  - ${w}`).join('\n')}`);
  return c;
}

export function problems(c) {
  const out = [], say = (m) => out.push(m), list = (v) => (Array.isArray(v) ? v : []);
  const unknown = (o, allowed, where) => { for (const k of Object.keys(o ?? {})) if (!allowed.includes(k)) say(`${where}: "${k}" is not something a case can have. Known: ${allowed.join(', ')}`); };
  unknown(c, TOP, 'case');
  if (!/^[\w.-]+$/.test(c.id ?? '')) say('case: "id" is needed, using letters, digits, dots and dashes');
  if (!c.title) say('case: "title" is needed: what was wrong, in one sentence');
  if (c.runs !== undefined && !(Number.isInteger(c.runs) && c.runs > 0)) say('case: "runs" must be a whole number');
  for (const v of ['before', 'after']) if (c[v]) { unknown(c[v], ['ref', 'url'], v); if (!c[v].ref === !c[v].url) say(`${v}: give either "ref" or "url"`); }
  if (!!c.before?.url !== !!c.after?.url) say('case: use "url" for both versions or for neither');
  if (c.serve) { unknown(c.serve, ['command', 'ready', 'env', 'timeout', 'cwd'], 'serve'); if (!c.serve.command) say('serve: "command" is needed. It must listen on $PORT'); }
  const criteria = new Set(list(c.criteria).map((a) => a.id)), ids = new Set();
  for (const a of list(c.criteria)) if (!a.id || !a.text) say('criteria: each needs an "id" and a "text"');
  for (const n of list(c.notTested)) { unknown(n, ['what', 'why', 'covers'], 'notTested'); if (!n.what || !n.why) say('notTested: each needs "what" and "why"'); }
  if (!list(c.checks).length) say('case: "checks" is needed');
  if (!list(c.checks).some((k) => k.role === 'fix')) say('case: at least one check needs "role": "fix"');

  for (const k of list(c.checks)) {
    const w = `check "${k.id}"`, kind = KIND[k.kind];
    if (!/^[\w.-]+$/.test(k.id ?? '')) say(`${w}: "id" is needed, using letters, digits, dots and dashes`);
    if (ids.has(k.id)) say(`${w}: this id is used twice`); ids.add(k.id);
    if (!k.title) say(`${w}: "title" is needed`);
    if (!['fix', 'guard'].includes(k.role)) say(`${w}: "role" is "fix" (fails on the old code, passes on the new) or "guard" (must not have got worse)`);
    if (!kind) { say(`${w}: "kind" is page, http or command`); continue; }
    unknown(k, [...COMMON, ...kind.keys], w);
    if (!k[kind.needs]) say(`${w}: "${kind.needs}" is needed`);
    if ((k.kind !== 'command') && !c.serve && !c.before?.url) say(`${w}: it needs the app running, so the case needs "serve"`);
    if (k.criterion && !criteria.has(k.criterion)) say(`${w}: criterion "${k.criterion}" is not listed under "criteria"`);
    if (k.role === 'fix' && !list(k.symptom).length) say(`${w}: a fix needs a "symptom": what the old code does wrong, measured. Without it, any failure would look like the bug`);
    if (k.role === 'guard' && (k.symptom || k.intermittent)) say(`${w}: "symptom" and "intermittent" are for fixes only`);
    if (k.runs !== undefined && !(Number.isInteger(k.runs) && k.runs > 0)) say(`${w}: "runs" must be a whole number`);
    if (k.same && k.region) say(`${w}: "same" means nothing may change and "region" means something should. Use one`);
    if (!list(k.expect).length && !k.same) say(`${w}: "expect" is needed: a picture alone does not say what is right`);
    for (const e of [...list(k.expect), ...list(k.symptom)]) {
      const ops = opOf(e);
      unknown(e, ['that', 'of', 'with', 'to', 'on', 'name', 'prop', ...ops], w);
      if (ops.length !== 1) say(`${w}: ${JSON.stringify(e)} needs exactly one of is, not, contains, lacks, matches, lt, lte, gt, gte, missing`);
      if (!kind.that.test(e.that ?? '')) say(`${w}: "${e.that}" cannot be measured by a ${k.kind} check`);
      else if (k.kind === 'page' && needsElement(e.that) && !e.of) say(`${w}: "${e.that}" needs "of": which element`);
      if (e.that === 'overlaps' && !e.with) say(`${w}: "overlaps" needs "with"`);
      if (e.that === 'requests' && !e.to) say(`${w}: "requests" needs "to", such as "POST /orders"`);
      if ((e.that === 'attr' || e.that === 'header') && !e.name) say(`${w}: "${e.that}" needs "name"`);
      if (e.that === 'style' && !e.prop) say(`${w}: "style" needs "prop"`);
      if ('matches' in e) try { new RegExp(e.matches, 'u'); } catch (err) { say(`${w}: ${err.message}`); }
    }
    if (k.kind === 'page') for (const s of list(k.steps)) if (Object.keys(s).filter((x) => STEPS.includes(x)).length !== 1 || Object.keys(s).some((x) => !STEPS.includes(x) && x !== 'times')) say(`${w}: step ${JSON.stringify(s)} needs exactly one of ${STEPS.join(', ')}`);
    if (k.kind === 'http') for (const s of list(k.steps)) { unknown(s, HTTP_STEP, `${w} step`); if (!s.path) say(`${w}: every step needs a "path"`); }
  }
  return out;
}
