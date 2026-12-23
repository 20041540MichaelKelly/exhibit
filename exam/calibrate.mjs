// Is the exam itself any good? A strong tester must pass it, and three poor ones must not.
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
let wrong = 0;
for (const [who, least, most] of [['strong', 7, 7], ['careless', 0, 2], ['yes', 0, 0], ['no', 0, 0]]) {
  const r = spawnSync('node', [join(import.meta.dirname, 'run.mjs'), '--candidate', join(import.meta.dirname, 'candidates', `${who}.mjs`)], { encoding: 'utf8' }), n = Number(/(\d+) of 7 passed/.exec(r.stdout)?.[1] ?? -1), ok = n >= least && n <= most;
  console.log(`${ok ? 'ok  ' : 'STOP'}  ${who} passed ${n} of 7`); if (!ok) { wrong++; console.log(r.stdout + r.stderr); }
}
process.exitCode = wrong ? 1 : 0;
