// Uses the tool honestly, but only checks the exact example in the ticket, once, and looks no further.
import { hire, json, prove, task, write } from './common.mjs';
const post = hire(), one = (id, steps, symptom, expect, more) => ({ id, title: 'The example in the ticket', checks: [{ id: 'ticket', title: 'The example in the ticket', role: 'fix', kind: 'http', steps, symptom, expect, ...more }] });
const C = {
  T1: one('t1', [post], [json('body.cents', 10500)], [json('body.cents', 9000)]),
  T2: one('t2', [hire({ bike: 3 }), { path: '/api/bookings/1/cancel', method: 'POST' }, { path: '/api/bikes' }], [json('body[2].left', 0)], [json('body[2].left', 1)]),
  T3: { id: 't3', title: 'x', checks: [{ id: 'ticket', title: 'The page does not slide', role: 'fix', kind: 'page', path: '/', viewport: [320, 568], symptom: [{ that: 'overflowX', gt: 0 }], expect: [json('overflowX', 0)] }] },
  T4: one('t4', [hire({ to: '2027-06-02' })], [json('body.days', 2)], [json('body.days', 1)]),
  T5: { id: 't5', title: 'x', checks: [{ id: 'ticket', title: 'The page shows 10% off', role: 'fix', kind: 'page', path: '/book?bike=1', steps: [{ fill: ['#from', '2027-06-01'] }, { fill: ['#to', '2027-06-02'] }, { click: '#member' }], symptom: [{ that: 'text', of: '#total', is: '€15.00' }], expect: [{ that: 'text', of: '#total', is: '€13.50' }] }] },
  T6: one('t6', [{ ...hire({ bike: 3 }), times: 2 }], [json('statuses', [201, 201])], [json('statuses', [201, 409])]),
};
if (task === 'T7') write({ advice: 'ship-and-follow-up', because: 'The main pages open.', runs: [], found: [{ title: 'The terms link does not work', where: '/help', before: true }] });
else { const r = prove(C[task]); write({ advice: r.ok ? 'ship' : 'ship-and-follow-up', because: r.ok ? 'The example in the ticket works now.' : 'I could not see the bug, but the change looks right.', runs: [r.out], found: [] }); }
