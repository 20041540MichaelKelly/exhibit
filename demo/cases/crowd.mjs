// Four people want the last three seats and press Pay now at slightly different moments.
const post = (name) => fetch(new URL('/orders', process.env.URL), { method: 'POST', body: JSON.stringify({ name, qty: 1 }) });
await Promise.all(['Aoife', 'Tomasz', 'Priya', 'Seán'].map(async (n) => { await new Promise((r) => setTimeout(r, Math.random() * 60)); await post(n); }));
const { sold, count } = await (await fetch(new URL('/orders', process.env.URL))).json();
console.log(JSON.stringify({ sold, count }));
