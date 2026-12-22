#!/bin/sh
# Proves, or fails to prove, the claimed fixes. Exits 0 only if each case ends the way it should.
cd "$(dirname "$0")" && ./make.sh && rm -rf out
wrong=0
for want in 0:pay-button:pay-button 1:double-order:double-order 0:double-order:double-order-again 0:last-seat:last-seat 1:group-of-ten:group-of-ten; do
  code=${want%%:*}; name=${want##*:}; file=${want#*:}; file=${file%:*}
  (cd shop && node ../../src/cli.mjs prove "../cases/$file.json" --after "fix/$name" --out "../out/$name"); got=$?
  [ "$got" = "$code" ] || { echo "$name ended with $got, expected $code"; wrong=1; }
  node ../src/cli.mjs verify "out/$name" || wrong=1
  echo
done
exit $wrong
