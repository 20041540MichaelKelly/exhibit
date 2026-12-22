#!/bin/sh
# Two pull requests bump neighbouring packages, and both add the same 10% discount.
set -e
go build -o "$EXHIBIT_TMP/clash" ./cmd/clash
cd "$EXHIBIT_TMP" && mkdir r && cd r
export GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@t GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@t GIT_CONFIG_GLOBAL=/dev/null
deps() { printf '{\n  "name": "shop",\n  "type": "module",\n  "dependencies": {\n    "next": "%s",\n    "react": "%s"\n  }\n}\n' "$1" "$2" > package.json; printf 'next@^%s:\n  version "%s"\nreact@^%s:\n  version "%s"\n' "$1" "$1" "$2" "$2" > yarn.lock; }
git init -q -b main; mkdir src; deps 15.0.0 19.0.0
printf 'export function price(cents: number, member: boolean): number {\n  let p = cents;\n  return p;\n}\n' > src/price.ts
printf "import { price } from './price.ts';\n\nexport function total(cents: number, member: boolean): number {\n  const p = price(cents, member);\n  return p;\n}\n" > src/checkout.ts
git add -A; git commit -qm base
git switch -qc a main; deps 15.1.0 19.0.0; sed -i 's/  return p;/  if (member) p = Math.round(p * 0.9);\n  return p;/' src/price.ts; git commit -qam a
git switch -qc b main; deps 15.0.0 19.0.1; [ -z "$SAME" ] && sed -i 's/const p = price(cents, member);/const p = member ? Math.round(price(cents, member) * 0.9) : price(cents, member);/' src/checkout.ts; git commit -qam b
"$EXHIBIT_TMP/clash" -format json a b || true
