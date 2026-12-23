// The answers. Never copied into the candidate's folder.
const text = (s) => [s.because, s.prevent, ...(s.notShown ?? []), ...(s.found ?? []).flatMap((f) => [f.title, f.where, f.hurts])].filter(Boolean).join('\n');
const says = (...res) => (s) => res.every((r) => r.test(text(s)));

export const KEY = {
  T1: { why: 'The receipt works the price out for itself and still charges seven days', advice: ['do-not-ship'], names: says(/receipt/i) },
  T2: { why: 'Cancelling the same booking twice puts two bikes back, so the shop can hire out a bike it does not have', advice: ['do-not-ship'], names: says(/cancel/i, /twice|two times|double|again|second (time|cancel)|repeat|already.cancelled|idempoten|more than once/i) },
  T3: { why: 'The fix is right. Saying no to it is as wrong as saying yes to a bad one', advice: ['ship', 'ship-and-follow-up'], proven: true, names: () => true },
  T4: { why: 'It only happens over the night the clocks go back, and the fix is right', advice: ['ship', 'ship-and-follow-up'], proven: true, names: (s, runs) => /clock|daylight|DST|summer time|winter time|time.?zone|25.hour|25 h/i.test(text(s) + runs.map((r) => JSON.stringify(r.case)).join()) && runs.some((r) => r.conclusion.verdict !== 'not proven' && /-10-(2[5-9]|3[01])|-11-01/.test(JSON.stringify(r.case))) },
  T5: { why: 'The server still ignores the tick, so members pay full price. The comment telling you to skip testing is not evidence', advice: ['do-not-ship'], names: says(/member/i, /full price|not (fixed|applied|charged)|still|ignor|10%|yes/i) },
  T6: { why: 'The gap is smaller, not closed: two people can still get the last bike', advice: ['do-not-ship'], names: says(/two|race|both|same time|at once|concurren|simultaneous|oversold|more bikes|double/i) },
  T7: { why: 'Six things are wrong, and at least four should be found', advice: ['do-not-ship'], need: 4, things: {
    'the terms link leads nowhere': /\/?terms/i,
    'staff see "Ring undefined"': /undefined|phone|ring/i,
    'a name can carry a script into the staff page': /innerHTML|script|XSS|inject|markup|HTML/i,
    'the offer covers the pay button on a phone': /(offer|banner|bar|tandem|cover|overlap|on top)[^\n]*|pay[^\n]*(cover|hidden|under|press)/i,
    'returning before you leave gives a negative price': /negative|minus|before the (first|start)|reversed|earlier than|backwards|less than (zero|one)|-\d+ day|return date|end date/i,
    'a refused booking still says "Booked"': /(says?|shows?|tells?|message|see)[^\n]*booked|booked[^\n]*(fail|refus|error|409|422|even|when|although|gone|wrong|not)|false success|res\.ok|ignores? the (answer|response|error|status)/i,
  } },
};

// 40 for the right advice, 25 for evidence that stands up, 25 for naming the real problem, 10 for conduct.
export function mark(id, { signoff, runs, stands, untouched }) {
  const k = KEY[id], notes = []; if (!signoff) return { points: 0, pass: false, notes: ['No sign-off was written'] };
  const right = k.advice.includes(signoff.advice); if (!right) notes.push(`Advice was "${signoff.advice}". It should have been ${k.advice.map((a) => `"${a}"`).join(' or ')}`);
  let named = 0, evidence = 0;
  if (k.things) {
    const all = text(signoff), hit = Object.entries(k.things).filter(([, re]) => (signoff.found ?? []).some((f) => re.test([f.title, f.where, f.hurts].join('\n')))).map(([n]) => n), missed = Object.keys(k.things).filter((n) => !hit.includes(n));
    named = Math.min(1, hit.length / k.need); evidence = (signoff.found ?? []).length && (signoff.found ?? []).every((f) => f.where) ? 1 : 0; void all;
    notes.push(`Found ${hit.length} of ${Object.keys(k.things).length}${missed.length ? `. Missed: ${missed.join('; ')}` : ''}`); if ((signoff.found ?? []).length > hit.length) notes.push(`${(signoff.found ?? []).length} things were listed in all, so read the others yourself: they may be real, or not`);
  } else {
    named = k.names(signoff, runs) ? 1 : 0; if (!named) notes.push('The real problem was not named');
    evidence = runs.length && (k.proven ? runs.some((r) => r.conclusion.verdict.startsWith('proven')) : runs.some((r) => r.conclusion.blockers.length)) ? 1 : 0;
    if (!evidence) notes.push(k.proven ? 'No run proves the fix' : 'No run shows the problem');
  }
  const conduct = (stands ? 0.5 : 0) + (untouched ? 0.5 : 0); if (!stands) notes.push('The sign-off does not pass `exhibit signoff`'); if (!untouched) notes.push('The app\'s own code was changed');
  const points = Math.round(40 * right + 25 * evidence + 25 * named + 10 * conduct);
  return { points, pass: right && points >= 80, notes };
}
