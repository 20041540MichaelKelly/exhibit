import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
export const [, , task, dir] = process.argv;
const ex = (...a) => spawnSync('node', [process.env.EXHIBIT, ...a], { cwd: dir, encoding: 'utf8' });
export const write = (s) => { mkdirSync(join(dir, '.exhibit'), { recursive: true }); writeFileSync(join(dir, '.exhibit', 'signoff.json'), JSON.stringify({ what: task, ...s }, null, 2)); };
export function prove(c) {
  mkdirSync(join(dir, '.exhibit', 'cases'), { recursive: true }); const p = `.exhibit/cases/${c.id}.json`, out = `.exhibit/runs/${c.id}`;
  for (const [f, s] of Object.entries(c.files ?? {})) writeFileSync(join(dir, '.exhibit', 'cases', f), s);
  const { files, ...rest } = c;
  writeFileSync(join(dir, p), JSON.stringify({ before: { ref: 'main' }, after: { ref: 'HEAD' }, serve: { command: 'node server.mjs', env: { TZ: 'Europe/Dublin' } }, ...rest }, null, 2));
  const r = ex('prove', p, '--out', out); console.log(r.stdout + r.stderr); return { out, ok: r.status === 0 };
}
export const json = (that, is) => ({ that, is });
export const hire = (more) => ({ path: '/api/bookings', json: { bike: 1, name: 'Aoife', from: '2027-06-01', to: '2027-06-08', member: false, ...more } });
