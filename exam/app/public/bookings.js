const list = document.getElementById('list');
async function draw() {
  const all = await (await fetch('/api/bookings')).json(), bikes = await (await fetch('/api/bikes')).json();
  document.getElementById('none').hidden = all.length > 0; list.replaceChildren();
  for (const b of all) {
    const li = document.createElement('li'), h = document.createElement('h2'), p = document.createElement('p');
    h.textContent = b.name;
    p.textContent = `${bikes.find((x) => x.id === b.bike).name}, ${b.from} to ${b.to}, €${(b.cents / 100).toFixed(2)}${b.cancelled ? ', cancelled' : ''}`;
    li.append(h, p);
    if (!b.cancelled) { const c = document.createElement('button'); c.className = 'quiet'; c.textContent = `Cancel booking ${b.id}`; c.onclick = async () => { await fetch(`/api/bookings/${b.id}/cancel`, { method: 'POST' }); draw(); }; li.append(c); }
    list.append(li);
  }
}
draw();
