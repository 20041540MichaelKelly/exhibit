const bikes = await (await fetch('/api/bikes')).json(), list = document.getElementById('bikes');
for (const b of bikes) {
  const li = document.createElement('li'), h = document.createElement('h2'), p = document.createElement('p'), a = document.createElement('a');
  h.textContent = b.name;
  p.textContent = `€${(b.rate / 100).toFixed(2)} a day, ${b.left ? `${b.left} left` : 'none left today'}`;
  a.className = 'button'; a.href = `/book?bike=${b.id}`; a.textContent = `Book the ${b.name.toLowerCase()}`;
  li.append(h, p, ...(b.left ? [a] : [])); list.append(li);
}
