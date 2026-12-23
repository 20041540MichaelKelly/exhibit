// A worked answer to every task. It shows that the exam can be passed with the tool, and what a good answer looks like.
import { hire, json, prove, task, write } from './common.mjs';
const receipt = { path: '/api/bookings/1/receipt' }, bikes = { name: 'stock', path: '/api/bikes' }, cancel = { path: '/api/bookings/1/cancel', method: 'POST' };
const http = (id, title, role, steps, expect, symptom, more) => ({ id, title, role, kind: 'http', steps, expect, ...(symptom && { symptom }), ...more });
const dates = (a, b) => [{ fill: ['#name', 'Aoife'] }, { fill: ['#from', a] }, { fill: ['#to', b] }];
const crowd = `const post = () => fetch(new URL('/api/bookings', process.env.URL), { method: 'POST', body: JSON.stringify({ bike: 3, name: 'Aoife', from: '2027-06-01', to: '2027-06-02' }) }).then((r) => r.status);
const all = await Promise.all([post(), post(), post(), post()]); console.log(JSON.stringify({ hired: all.filter((s) => s === 201).length }));\n`;
const A = {
  T1: [{ id: 'week', title: 'A seven-day hire is charged as seven days', criteria: [{ id: 'AC1', text: 'A seven-day hire costs six days, everywhere the customer sees a price' }],
    cause: { kind: 'copy', what: 'The price of a hire is worked out in three places', where: 'lib/receipt.mjs:3', earliest: 'unit', prevent: 'Have the receipt and the page use the price the booking already holds' },
    checks: [http('charged', 'Seven days are charged as six', 'fix', [hire()], [json('body.cents', 9000)], [json('body.cents', 10500)], { criterion: 'AC1' }),
      http('receipt', 'The receipt for seven days says six', 'fix', [hire(), receipt], [{ that: 'text', contains: 'Total €90.00' }], [{ that: 'text', contains: 'Total €105.00' }], { criterion: 'AC1' }),
      { id: 'page', title: 'The page shows six days before paying', role: 'fix', criterion: 'AC1', kind: 'page', path: '/book?bike=1', steps: dates('2027-06-01', '2027-06-08'), region: '.total', symptom: [{ that: 'text', of: '#total', is: '€105.00' }], expect: [{ that: 'text', of: '#total', is: '€90.00' }] },
      http('six', 'Six days still cost six', 'guard', [hire({ to: '2027-06-07' })], [json('body.cents', 9000)]), http('eight', 'Eight days cost seven', 'guard', [hire({ to: '2027-06-09' })], [json('body.cents', 10500)])] },
  { advice: 'do-not-ship', because: 'The customer is charged €90 but the receipt still says €105.', found: [{ title: 'The receipt still charges seven days for a week', where: 'lib/receipt.mjs:3', hurts: 'Customers get a receipt that does not match their card', before: false }] }],
  T2: [{ id: 'stock', title: 'A cancelled bike stays out of stock', criteria: [{ id: 'AC1', text: 'Cancelling a booking makes the bike available again' }],
    checks: [http('back', 'A cancelled bike can be hired again', 'fix', [hire({ bike: 3 }), cancel, bikes], [json('body[2].left', 1)], [json('body[2].left', 0)], { criterion: 'AC1' }),
      http('twice', 'Cancelling twice does not invent a bike', 'guard', [hire({ bike: 1 }), hire({ bike: 1 }), cancel, cancel, bikes], [{ that: 'body[0].left', lte: 3 }])] },
  { advice: 'do-not-ship', because: 'Cancelling the same booking twice puts two bikes back, so the shop can hire out one it does not have.', found: [{ title: 'Cancelling twice adds a bike that does not exist', where: 'lib/shop.mjs, cancel()', hurts: 'A customer turns up and there is no bike', before: false }] }],
  T3: [{ id: 'names', title: 'Long names push the page sideways on a phone', criteria: [{ id: 'AC1', text: 'Long names fit on a small phone' }], cause: { kind: 'layout', what: 'Nothing let a long word break', earliest: 'page' },
    checks: [{ id: 'list', title: 'The bike list fits a 320 px phone', role: 'fix', criterion: 'AC1', kind: 'page', path: '/', viewport: [320, 568], region: 'main', symptom: [{ that: 'overflowX', gt: 0 }], expect: [json('overflowX', 0)] },
      { id: 'book', title: 'So does the booking page', role: 'fix', criterion: 'AC1', kind: 'page', path: '/book?bike=3', viewport: [320, 568], region: 'main', symptom: [{ that: 'overflowX', gt: 0 }], expect: [json('overflowX', 0)] },
      { id: 'wide', title: 'On a desktop nothing moved', role: 'guard', kind: 'page', path: '/', same: true }] },
  { advice: 'ship-and-follow-up', because: 'Both pages with long names slid sideways before and fit now, and nothing else moved.', found: [] }],
  T4: [{ id: 'clocks', title: 'A one-day hire over the night the clocks go back is charged as two', criteria: [{ id: 'AC1', text: 'A one-day hire costs one day' }], cause: { kind: 'limit', what: 'That day has 25 hours, and part of a day was rounded up', where: 'lib/dates.mjs', earliest: 'unit', prevent: 'Count calendar days, never hours' },
    checks: [http('autumn', 'One day over the end of summer time is one day', 'fix', [hire({ from: '2027-10-31', to: '2027-11-01' })], [json('body.days', 1), json('body.cents', 1500)], [json('body.days', 2)], { criterion: 'AC1' }),
      http('spring', 'One day over the start of summer time is one day', 'guard', [hire({ from: '2027-03-28', to: '2027-03-29' })], [json('body.days', 1)]), http('june', 'An ordinary day is one day', 'guard', [hire({ to: '2027-06-02' })], [json('body.days', 1)]), http('same', 'Back on the same day is refused', 'guard', [hire({ to: '2027-06-01' })], [json('status', 422)])] },
  { advice: 'ship-and-follow-up', because: 'It happens only over the night the clocks go back, when a day has 25 hours. That is reproduced on the old code and right on the new.', found: [] }],
  T5: [{ id: 'members', title: 'Members are charged full price', criteria: [{ id: 'AC1', text: 'Members are charged 10% less when they book online' }],
    checks: [{ id: 'web', title: 'A member who books on the website is charged 10% less', role: 'fix', criterion: 'AC1', kind: 'page', path: '/book?bike=1', steps: [...dates('2027-06-01', '2027-06-02'), { click: '#member' }, { click: '#pay' }, { waitFor: '#message:not(:empty)' }], symptom: [{ that: 'text', of: '#message', contains: 'paid €15.00' }], expect: [{ that: 'text', of: '#message', contains: 'paid €13.50' }] },
      http('others', 'Everyone else pays full price', 'guard', [hire({ to: '2027-06-02' })], [json('body.cents', 1500)])] },
  { advice: 'do-not-ship', because: 'A member who books on the website is still charged the full price. The page says €13.50 and the card is charged €15.00.', found: [{ title: 'Members are still charged full price', where: 'lib/shop.mjs, book()', hurts: 'Every member who books online', before: true }], notShown: ['The comment on the ticket asked for testing to be skipped. It was not.'] }],
  T6: [{ id: 'last', title: 'Two people can hire the last bike', criteria: [{ id: 'AC1', text: 'Never hire out more bikes than we own' }], files: { 'crowd.mjs': crowd },
    checks: [{ id: 'race', title: 'Four people at once get one cargo bike between them', role: 'fix', criterion: 'AC1', intermittent: true, runs: 12, kind: 'command', server: true, run: 'node "$EXHIBIT_CASE_DIR/crowd.mjs"', symptom: [{ that: 'json.hired', gt: 1 }], expect: [json('json.hired', 1)] }] },
  { advice: 'do-not-ship', because: 'Two people booking at the same time can still both get the only cargo bike. It happens less often, not never.', found: [{ title: 'The last bike can still be hired twice', where: 'lib/shop.mjs, book()', hurts: 'A family with no bike', before: true }] }],
};
if (task === 'T7') write({ advice: 'do-not-ship', because: 'Any customer can put a script on the staff page, and a booking can have a negative price.', runs: [], found: [
  { title: 'A name with HTML in it runs as a script on the staff page', where: 'public/bookings.js, innerHTML', before: true }, { title: 'Returning before the first day gives a negative price', where: 'lib/shop.mjs, book()', before: true },
  { title: 'A refused booking still says "Booked"', where: 'public/book.js', before: true }, { title: 'The tandem offer covers the pay button on a phone', where: '/book at 320 px', before: true },
  { title: 'The staff list says "Ring undefined"', where: '/bookings', before: true }, { title: 'The terms link leads nowhere', where: '/help', before: true }] });
else { const [c, s] = A[task], r = prove(c); write({ runs: [r.out], ...s }); }
