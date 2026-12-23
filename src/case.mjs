// Reads a case file and refuses anything that could not prove what it claims.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { opOf } from './expect.mjs';
import { THAT as COMMAND } from './command.mjs';
import { THAT as HTTP } from './http.mjs';
import { ENGINES, THAT as PAGE, STEPS, needsElement } from './page.mjs';

const TOP = ['$schema', 'id', 'title', 'claim', 'before', 'after', 'setup', 'link', 'carry', 'serve', 'runs', 'criteria', 'checks', 'notTested', 'redact', 'browsers', 'sweep', 'cause', 'retired'];
const COMMON = ['id', 'title', 'role', 'kind', 'criterion', 'covers', 'symptom', 'expect', 'intermittent', 'runs'];
const SHARED = ['setup', 'link', 'serve', 'redact', 'browsers', 'sweep']; // what .exhibit/app.json may set for every case
export const CAUSES = { copy: 'a second copy of the same rule', missed: 'a case nobody thought of', limit: 'the wrong side of a limit', race: 'two things at once', error: 'an error handled badly', data: 'data that was not expected', layout: 'a layout that did not fit', misread: 'the request was misunderstood', dependency: 'something it depends on changed', setup: 'configuration or environment', other: 'something else' };
export const EARLIEST = { ticket: 'reading the ticket', types: 'types or a lint rule', unit: 'a unit test', api: 'an API or integration test', page: 'a test in the browser', people: 'a person trying it', live: 'an alert on the live system' };
const SWEEP = ['start', 'follow', 'limit', 'widths', 'meant', 'steps'];
const KIND = {
  page: { keys: ['path', 'viewport', 'scale', 'steps', 'region', 'same', 'mask', 'fullPage', 'mock', 'clock', 'locale', 'timezone', 'colorScheme', 'touch', 'headers', 'storageState', 'settle', 'browsers'], needs: 'path', that: PAGE },
  http: { keys: ['steps'], needs: 'steps', that: HTTP },
  command: { keys: ['run', 'cwd', 'stdin', 'env', 'timeout', 'server'], needs: 'run', that: COMMAND },
};
const HTTP_STEP = ['name', 'method', 'path', 'headers', 'json', 'body', 'times', 'parallel', 'save', 'timeout'];

export function readCase(path) {
  let c; try { c = JSON.parse(readFileSync(path, 'utf8')); } catch (e) { throw new Error(`Cannot read ${path}: ${e.message}`); }
  for (const [k, v] of Object.entries(readApp(path) ?? {})) c[k] ??= v;
  const wrong = problems(c);
  if (wrong.length) throw new Error(`${path} needs changes before it can be run:\n${wrong.map((w) => `  - ${w}`).join('\n')}`);
  return c;
}

// How to start the app is the same for every case, so it can live in one place: .exhibit/app.json.
export function readApp(near) {
  for (let d = dirname(resolve(near)); ; d = dirname(d)) {
    const p = join(d, '.exhibit', 'app.json');
    if (existsSync(p)) {
      let a; try { a = JSON.parse(readFileSync(p, 'utf8')); } catch (e) { throw new Error(`Cannot read ${p}: ${e.message}`); }
      const odd = Object.keys(a).filter((k) => !SHARED.includes(k)); if (odd.length) throw new Error(`${p}: "${odd[0]}" is not something app.json can have. Known: ${SHARED.join(', ')}`);
      return a;
    }
    if (d === dirname(d)) return null;
  }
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
  if (c.sweep && typeof c.sweep === 'object') { unknown(c.sweep, SWEEP, 'sweep'); for (const s of [...list(c.sweep.start), ...list(c.sweep.meant)]) if (typeof s !== 'string' || !s.startsWith('/')) say('sweep: "start" and "meant" are lists of paths, such as "/basket"'); if (!c.serve && !c.before?.url) say('sweep: it needs the app running, so the case needs "serve"'); }
  if (c.cause) { unknown(c.cause, ['kind', 'what', 'where', 'earliest', 'prevent'], 'cause'); if (!(c.cause.kind in CAUSES)) say(`cause: "kind" is one of ${Object.keys(CAUSES).join(', ')}`); if (!c.cause.what) say('cause: "what" is needed: why it happened, in one sentence'); if (c.cause.earliest && !(c.cause.earliest in EARLIEST)) say(`cause: "earliest" is the first place it could have been caught: ${Object.keys(EARLIEST).join(', ')}`); }
  for (const b of [...list(c.browsers), ...list(c.checks).flatMap((k) => list(k.browsers))]) if (!(b in ENGINES)) say(`browsers: "${b}" is not one of ${Object.keys(ENGINES).join(', ')}`);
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
