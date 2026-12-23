const $ = (id) => document.getElementById(id), id = Number(new URLSearchParams(location.search).get('bike') ?? 1);
const bike = (await (await fetch('/api/bikes')).json()).find((b) => b.id === id);
if (bike) $('title').textContent = `Book the ${bike.name.toLowerCase()}`;
const details = () => ({ bike: id, name: $('name').value, from: $('from').value, to: $('to').value, member: $('member').checked });

$('form').addEventListener('input', () => {
  const { from, to, member } = details(), days = (new Date(to) - new Date(from)) / 86_400_000;
  if (!(days >= 1)) { $('total').textContent = 'choose your dates'; return; }
  const cents = Math.round((days >= 7 ? days - 1 : days) * bike.rate * (member ? 0.9 : 1));
  $('total').textContent = `€${(cents / 100).toFixed(2)}`;
});
$('form').addEventListener('submit', async (e) => {
  e.preventDefault(); $('pay').disabled = true;
  try {
    const res = await fetch('/api/bookings', { method: 'POST', body: JSON.stringify(details()) }), body = await res.json();
    $('message').textContent = res.ok ? `Booked. Your number is ${body.id}, and you paid €${(body.cents / 100).toFixed(2)}.` : body.error;
  } catch { $('message').textContent = 'We could not reach the shop. Nothing was booked. Try again.'; } finally { $('pay').disabled = false; }
});
