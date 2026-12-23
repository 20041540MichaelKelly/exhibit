// qa-jira against a pretend Jira on this machine, and qa-context against a small repository and a pretend GitHub.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const bin = join(import.meta.dirname, '..', 'bin'), has = (c) => spawnSync(c, ['--version']).status === 0;
const folder = (t) => { const d = mkdtempSync(join(tmpdir(), 'exhibit-tools-')); t.after(() => rmSync(d, { recursive: true, force: true })); return d; };
const NONE = { JIRA_BASE_URL: '', JIRA_EMAIL: '', JIRA_API_TOKEN: '' };
const run = (cmd, args, env = {}, cwd) => new Promise((done) => { const p = spawn(cmd, args, { cwd, env: { ...process.env, ...env } }); let out = '', err = ''; p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { err += d; }); p.on('close', (code) => done({ code, out, err })); });
async function jira(t, answer = () => ({})) {
  const seen = [], s = createServer((q, r) => { const parts = []; q.on('data', (d) => parts.push(d)); q.on('end', () => { const body = Buffer.concat(parts).toString('latin1'); seen.push({ method: q.method, url: q.url, headers: q.headers, body }); const a = answer(q, body), [status, json] = typeof a[0] === 'number' ? a : [200, a]; r.writeHead(status, { 'content-type': 'application/json' }); r.end(JSON.stringify(json)); }); });
  await new Promise((ok) => s.listen(0, '127.0.0.1', ok)); t.after(() => s.close());
  const env = { JIRA_BASE_URL: `http://127.0.0.1:${s.address().port}/`, JIRA_EMAIL: 'qa@example.com', JIRA_API_TOKEN: 'not-a-real-key', NO_PROXY: '127.0.0.1', no_proxy: '127.0.0.1' };
  return { seen, ask: (...a) => run('python3', [join(bin, 'qa-jira'), ...a], env) };
}
const py = { skip: !has('python3') && 'needs Python 3' };

test('nothing reaches Jira unless --send is given', py, async (t) => {
  const d = folder(t), md = join(d, 'bug.md'), png = join(d, 'a.png'); writeFileSync(md, '## What is wrong\nIt says **Saved**.\n'); writeFileSync(png, 'picture');
  const j = await jira(t), writes = [['create', '--project', 'WEB', '--summary', 'x', '--description-file', md], ['comment', 'WEB-1', '--file', md], ['attach', 'WEB-1', png], ['link', 'WEB-1', 'WEB-2'], ['remote-link', 'WEB-1', 'https://example.com']];
  for (const w of writes) for (const extra of [[], ['--dry-run'], ['--send', '--dry-run']]) { const r = await j.ask(...w, ...extra); assert.equal(r.code, 0, r.err); assert.match(r.err, /Nothing was sent/); assert.equal(JSON.parse(r.out).method, 'POST'); assert.doesNotMatch(r.out, /Created|Commented|Attached|Linked|Added/); }
  assert.deepEqual(j.seen, []);
});

test('an approved bug is filed as written, with its picture', py, async (t) => {
  const d = folder(t), md = join(d, 'bug.md'), png = join(d, 'before 1.png'); writeFileSync(md, '## What is wrong\nIt says **Saved**.\n\n1. Open `/upload`\n2. Press Save\n\n| a | b |\n|---|---|\n| 1 | 2 |\n'); writeFileSync(png, 'picture');
  const j = await jira(t, (q) => (q.url.endsWith('/attachments') ? [{ filename: 'before 1.png' }] : { key: 'WEB-9', id: '1' }));
  const made = await j.ask('create', '--project', 'WEB', '--summary', 'Seán’s upload', '--description-file', md, '--priority', 'High', '--labels', 'exhibit, qa', '--send'); assert.equal(made.code, 0, made.err); assert.match(made.out, /Created WEB-9 .*\/browse\/WEB-9/);
  const q = j.seen[0], f = JSON.parse(Buffer.from(q.body, 'latin1').toString()).fields;
  assert.equal(q.url, '/rest/api/3/issue'); assert.equal(q.headers.authorization, `Basic ${Buffer.from('qa@example.com:not-a-real-key').toString('base64')}`);
  assert.deepEqual([f.project.key, f.issuetype.name, f.summary, f.priority.name, f.labels], ['WEB', 'Bug', 'Seán’s upload', 'High', ['exhibit', 'qa']]);
  assert.deepEqual(f.description.content.map((n) => n.type), ['heading', 'paragraph', 'orderedList', 'table']); assert.ok(JSON.stringify(f.description).includes('"strong"'));
  const a = await j.ask('attach', 'WEB-9', png, '--send'); assert.match(a.out, /Attached before 1\.png to WEB-9/); assert.equal(j.seen[1].headers['x-atlassian-token'], 'no-check'); assert.match(j.seen[1].body, /filename="before 1\.png"[\s\S]*picture/);
  await j.ask('link', 'WEB-9', 'WEB-1', '--send'); assert.deepEqual(JSON.parse(j.seen[2].body).outwardIssue, { key: 'WEB-1' });
});

test('a refusal from Jira is reported, not swallowed, and the key is never printed', py, async (t) => {
  const j = await jira(t, () => [400, { errors: { priority: 'not on this screen' } }]), r = await j.ask('comment', 'WEB-1', '--body', 'x', '--send');
  assert.notEqual(r.code, 0); assert.match(r.err + r.out, /HTTP 400.*not on this screen/s); assert.doesNotMatch(r.err + r.out, /not-a-real-key/);
  const none = await run('python3', [join(bin, 'qa-jira'), 'get', 'WEB-1'], NONE); assert.notEqual(none.code, 0); assert.match(none.err + none.out, /JIRA_BASE_URL/);
});

test('a long ticket is read to the last comment', py, async (t) => {
  const doc = (x) => ({ type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: x }] }] }), all = Array.from({ length: 230 }, (_, i) => ({ author: { displayName: 'A' }, created: 'now', body: doc(`remark ${i + 1}.`) }));
  const j = await jira(t, (q) => { const u = new URL(q.url, 'http://x'); if (u.pathname.endsWith('/comment')) { const at = Number(u.searchParams.get('startAt')); return { total: 230, comments: all.slice(at, at + 100) }; } if (u.pathname.endsWith('/remotelink')) return []; return { key: 'WEB-1', names: { customfield_1: 'Acceptance criteria' }, fields: { summary: 'Upload', description: doc('Say so when it fails.'), customfield_1: doc('Never says Saved.'), comment: { total: 230, comments: all.slice(0, 50) } } }; });
  const r = await j.ask('get', 'WEB-1'); assert.equal(r.code, 0, r.err); assert.match(r.out, /Comments \(230\)/); for (const n of [1, 51, 101, 230]) assert.equal(r.out.split(`remark ${n}.`).length, 2, `comment ${n}, once`); assert.match(r.out, /## Acceptance criteria\s+Never says Saved/);
});

const jq = has('jq');
test('WEB-12 finds its own work, not that of WEB-123 or MYWEB-12', { skip: !jq && 'needs jq' }, async (t) => {
  const d = folder(t), git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...a], { cwd: d });
  git('init', '-q', '-b', 'main'); for (const [f, m] of [['a', 'WEB-12: the one'], ['b', 'WEB-123: another'], ['c', 'MYWEB-12: a third'], ['d', 'finish it (web-12)']]) { writeFileSync(join(d, f), m); git('add', f); git('commit', '-qm', m); }
  git('branch', 'feat/web-12-upload'); git('branch', 'feat/WEB-123-other'); git('branch', 'WEB-12');
  const prs = [{ number: 5, title: 'WEB-12 Upload', headRefName: 'x', body: null }, { number: 6, title: 'WEB-123 Other', headRefName: 'y', body: 'two\nlines' }, { number: 7, title: 'Tidy', headRefName: 'z', body: 'Part of\r\nWEB-12.' }];
  const fake = join(d, 'fake'); mkdirSync(fake); writeFileSync(join(fake, 'prs.json'), JSON.stringify(prs));
  writeFileSync(join(fake, 'gh'), `#!/usr/bin/env bash\ncase "$1 $2" in "auth status") exit 0;; "repo view") echo o/r;; "pr list") while [ "$1" != -q ]; do shift; done; jq -r "$2" ${join(fake, 'prs.json')};; "pr view") echo "- viewed $3";; esac\n`); chmodSync(join(fake, 'gh'), 0o755);
  const { out, code, err } = await run('bash', [join(bin, 'qa-context'), 'WEB-12'], { PATH: `${fake}:${process.env.PATH}` }, d); assert.equal(code, 0, err);
  assert.deepEqual(out.match(/^- \S*web-12\S*$/gim).sort(), ['- WEB-12', '- feat/web-12-upload']); assert.match(out, /the one/); assert.match(out, /finish it/); assert.doesNotMatch(out, /WEB-123|MYWEB/);
  assert.deepEqual([...new Set(out.match(/### PR \d+/g))].sort(), ['### PR 5', '### PR 7']);
});
