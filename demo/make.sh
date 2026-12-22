#!/bin/sh
# Builds demo/shop: the cinema on main, and one branch for each claimed fix.
set -eu
cd "$(dirname "$0")"
rm -rf shop && cp -r app shop && cd shop
git init -q -b main
git config user.name Demo && git config user.email demo@example.com && git config commit.gpgsign false
save() { git add -A && git commit -qm "$1"; }
save 'Quayside Cinema'

git switch -qc fix/pay-button main
cat >> public/style.css <<'CSS'
@media (max-width: 600px) { main { padding-bottom: 90px; } }
CSS
save 'Keep Pay now clear of the total bar on phones'

git switch -qc fix/double-order main
python3 - <<'PY'
p = 'server.mjs'; s = open(p).read()
s = s.replace("const orders = [];", "const orders = [];\nconst inProgress = new Map(); // idempotency key -> the answer, or the promise of one")
s = s.replace("async function order(req, res) {\n  const { name, qty } = await read(req);", """async function order(req, res) {
  const { name, qty } = await read(req), key = req.headers['idempotency-key'];
  if (key && inProgress.has(key)) { const [status, body] = await inProgress.get(key); return send(res, status, body); }
  const answer = place(name, qty);
  if (key) inProgress.set(key, answer);
  const [status, body] = await answer;
  return send(res, status, body);
}
async function place(name, qty) {""")
a, b = s.split("async function place(name, qty) {")
b = b.replace("return send(res, 422, { error: 'Choose at least one ticket.' });", "return [422, { error: 'Choose at least one ticket.' }];")
b = b.replace("return send(res, 409, { error: 'Those seats have just gone.' });", "return [409, { error: 'Those seats have just gone.' }];")
b = b.replace("return send(res, 201, orders.at(-1));", "return [201, orders.at(-1)];")
open(p, 'w').write(a + "async function place(name, qty) {" + b)
p = 'public/app.js'; s = open(p).read()
s = s.replace("$('book').addEventListener", "// One key for each booking, so a second press is the same order.\nlet key = crypto.randomUUID();\n$('book').addEventListener")
s = s.replace("headers: { 'content-type': 'application/json' }", "headers: { 'content-type': 'application/json', 'idempotency-key': key }")
open(p, 'w').write(s)
PY
save 'Pressing Pay now twice makes one order'

# The first attempt forgets to change the key, so nobody can book twice. This one does not.
git switch -qc fix/double-order-again
python3 - <<'PY'
p = 'public/app.js'; s = open(p).read()
s = s.replace("  $('message').textContent = res.ok", "  if (res.ok) key = crypto.randomUUID(); // the next booking is a new one\n  $('message').textContent = res.ok")
open(p, 'w').write(s)
PY
save 'Pressing Pay now twice makes one order, and booking again still works'

git switch -qc fix/last-seat main
python3 - <<'PY'
p = 'server.mjs'; s = open(p).read()
s = s.replace("const sold = () => orders.reduce((n, o) => n + o.qty, 0);", "let held = 0; // seats promised to people whose card is still being checked\nconst sold = () => orders.reduce((n, o) => n + o.qty, 0);")
s = s.replace("if (sold() + qty > SEATS)", "if (sold() + held + qty > SEATS)")
s = s.replace("  await askCardCompany();\n", "  held += qty;\n  try { await askCardCompany(); } finally { held -= qty; }\n")
open(p, 'w').write(s)
PY
save 'Two people cannot buy the last seat'

git switch -qc fix/group-of-ten main
sed -i.bak 's/qty > 10/qty >= 10/' price.mjs && rm price.mjs.bak
save 'Give ten people the group discount'
git switch -q main
