// Turns what was measured into a verdict. Only this file decides, and it uses nothing but the
// recorded observations, so `exhibit verify` can reach the same answer again later.
import { gather } from './sweep.mjs';

const passed = (r) => !r.error && r.expect.every((e) => e.ok);
const unmeasured = (r) => r.expect.find((e) => e.unmeasured);
const hasSymptom = (r) => r.symptom.length > 0 && r.symptom.every((e) => e.ok);
const saw = (r) => { const e = r.expect.find((x) => !x.ok); return r.error ?? (e?.unmeasured ? `could not measure "${e.say}": ${e.unmeasured}` : e ? `${e.say}, but it was ${JSON.stringify(e.got)}` : ''); };
const all = (rs, f) => rs.length > 0 && rs.every(f), some = (rs, f) => rs.some(f);

// The chance of a split at least this clean between old and new if the change had made no difference:
// k failures, all among the old runs (Fisher's exact test, one-sided, with no failures after).
export function luck(k, before, after) {
  let p = 1; for (let i = 0; i < k; i++) p *= (before - i) / (before + after - i);
  return p;
}
export const LUCK_LIMIT = 0.05;
// How many runs of each version would settle it, if the bug keeps showing at the rate seen so far.
const runsNeeded = (rate) => { for (let n = 3; n <= 500; n++) if (luck(Math.round(rate * n), n, n) <= LUCK_LIMIT) return n; return null; };

export function judge(c, { before, after, visual }) {
  const done = (status, ok, why, extra) => ({ status, ok, why, ...extra });
  if (c.role === 'fix') {
    const shown = before.filter(hasSymptom), n = before.length, m = after.length;
    if (all(before, passed)) return done('not reproduced', false, 'This check passes on the old code too, so it says nothing about the fix.');
    if (!shown.length) return done('wrong reason', false, `The old code fails this check, but not in the way the bug was described: ${saw(before.find((r) => !passed(r)))}.`);
    if (c.intermittent) {
      const bad = after.filter((r) => !passed(r) || hasSymptom(r));
      if (bad.length) return done('not fixed', false, `Still goes wrong in ${bad.length} of ${m} runs of the new code (it was ${shown.length} of ${n}): ${saw(bad[0]) || 'the symptom is still there'}.`);
      const p = luck(shown.length, n, m);
      if (p > LUCK_LIMIT) { const need = runsNeeded(shown.length / n); return done('not enough runs', false, `The bug showed in ${shown.length} of ${n} old runs and 0 of ${m} new ones. Luck alone would do that ${Math.round(p * 100)}% of the time. ${need ? `Use at least ${Math.max(need, n + 1)} runs of each.` : 'Make the bug easier to trigger first.'}`, { luck: p }); }
      return done('proven', true, `The bug showed in ${shown.length} of ${n} old runs and 0 of ${m} new ones. If the change did nothing, the odds of that are ${p < 0.001 ? 'under 0.1' : (p * 100).toFixed(1)}%.`, { luck: p });
    }
    if (!all(before, (r) => hasSymptom(r) && !passed(r))) return done('comes and goes', false, `The bug showed in ${shown.length} of ${n} runs of the old code. Make it happen every time, or mark the check "intermittent" and run it more often.`);
    if (all(after, (r) => passed(r) && !hasSymptom(r))) return done('proven', true, `Went wrong as described in all ${n} runs of the old code, and right in all ${m} runs of the new code.`);
    const bad = after.filter((r) => !passed(r) || hasSymptom(r)), first = bad[0];
    if (bad.length < m) return done('comes and goes', false, `The new code is right in only ${m - bad.length} of ${m} runs: ${saw(first)}.`);
    if (all(bad, (r) => r.error || unmeasured(r))) return done('could not check', false, `The check could not finish on the new code: ${saw(first)}.`);
    return done('not fixed', false, passed(first) ? 'The new code passes the check, but the symptom is still there.' : `Still wrong on the new code: ${saw(first)}.`);
  }

  // Guards: is anything worse than it was?
  if (some(after, (r) => !passed(r))) {
    const bad = after.filter((r) => !passed(r));
    if (all(before, passed)) return done('got worse', false, `Worked on the old code. On the new code${bad.length < after.length ? `, in ${bad.length} of ${after.length} runs` : ''}: ${saw(bad[0])}.`);
    if (all(before, (r) => r.error || unmeasured(r))) return done('broken', false, `Fails on the new code, and the old code has nothing to compare with: ${saw(bad[0])}.`);
    if (some(before, passed)) return done('comes and goes', false, `Neither version does this reliably: ${saw(bad[0])}.`);
    return done('was already broken', true, `Wrong on the old code and still wrong: ${saw(bad[0])}.`, { gap: true });
  }
  if (c.same) {
    if (!visual) return done('could not check', false, 'There is no pair of pictures to compare.');
    if (visual.changed) return done('looks different', false, `This view was not meant to change, but ${visual.changed} pixels did.`);
  }
  if (all(before, passed)) return done('holds', true, `Right in every run of both versions${c.same ? ', and the pictures match' : ''}.`);
  if (all(before, (r) => r.error || unmeasured(r))) return done('holds', true, `Right on the new code. The old code could not be compared: ${saw(before[0])}.`);
  return done('also fixed', true, `Was wrong on the old code (${saw(before.find((r) => !passed(r)))}) and is right now.`);
}

// What the walk through the rest of the app adds. New serious problems stop it. The rest is for a person to weigh.
function elsewhere(sweep, blockers, gaps) {
  for (const p of gather(sweep, (f) => f.when === 'new')) (p.risk === 'high' ? blockers : gaps).push(`New problem on ${p.say}.`);
  for (const p of gather(sweep, (f) => f.when === 'sometimes')) gaps.push(`Now and then on ${p.say}.`);
  const old = gather(sweep, (f) => f.when === 'both' || f.when === 'now'), bad = old.filter((p) => p.risk === 'high');
  if (old.length) gaps.push(`${old.length} problem${old.length > 1 ? 's' : ''} on the pages ${old.length > 1 ? 'were' : 'was'} there before this change${bad.length ? `, ${bad.length === old.length ? '' : `${bad.length} of them `}serious: ${bad.slice(0, 3).map((p) => p.say).join('; ')}` : ''}.`);
  const moved = [...new Set(sweep.views.filter((v) => v.changed && !sweep.plan.meant.includes(v.path)).map((v) => v.path))];
  if (moved.length) gaps.push(`${moved.join(', ')} look${moved.length > 1 ? '' : 's'} different, and nothing said ${moved.length > 1 ? 'they' : 'it'} should. Someone should look at the comparison.`);
  if (sweep.left) gaps.push(`${sweep.left} more page${sweep.left > 1 ? 's were' : ' was'} found and not looked at. Raise "limit" in "sweep".`);
}

export function conclude(c, results, edges = [], sweep = null, onlySweep = false) {
  const blockers = [], gaps = [];
  if (onlySweep) { elsewhere(sweep, blockers, gaps); return { verdict: blockers.length ? 'something got worse' : 'nothing got worse', blockers, gaps }; }
  for (const { check, verdict, visual, before, after } of results) {
    if (!verdict.ok) blockers.push(`${check.title}: ${verdict.status}. ${verdict.why}`);
    else if (verdict.gap) gaps.push(`${check.title}: ${verdict.status}. ${verdict.why}`);
    if (check.region && visual?.outside) gaps.push(`${check.title}: ${visual.outside} pixels also changed outside ${[check.region].flat().join(', ')}. Someone should look at the comparison.`);
    if (check.role === 'fix' && verdict.ok && !check.intermittent && Math.min(before.length, after.length) < 3) gaps.push(`${check.title}: only ${Math.min(before.length, after.length)} run${before.length === 1 ? '' : 's'} of each version. Three is the fewest that rules out luck.`);
  }
  const skipped = c.notTested ?? [], excused = new Set(skipped.flatMap((n) => n.covers ?? []));
  for (const a of c.criteria ?? []) if (!results.some((r) => r.check.criterion === a.id)) (excused.has(a.id) ? gaps : blockers).push(`${a.id} "${a.text}" has no check${excused.has(a.id) ? ', and the case says why' : ''}.`);
  const answered = new Set([...excused, ...results.flatMap((r) => r.check.covers ?? [])]), open = edges.filter((e) => !answered.has(e.id));
  for (const e of open.filter((x) => x.risk === 'high')) gaps.push(`${e.id} is unanswered (${e.where}): ${e.ask}`);
  const rest = open.filter((x) => x.risk !== 'high').length;
  if (rest) gaps.push(`${rest} lower-risk edge case${rest > 1 ? 's are' : ' is'} unanswered.`);
  const onPages = results.filter((r) => r.check.kind === 'page');
  if (sweep) elsewhere(sweep, blockers, gaps);
  else if (onPages.length) gaps.push('Only the pages in the checks were looked at, not the rest of the app.');
  if (onPages.length && onPages.every((r) => (r.check.browser ?? 'chromium') === 'chromium')) gaps.push("On-screen checks ran in Chromium only, not in Safari's or Firefox's engine.");
  if (results.some((r) => r.check.role === 'fix') && !c.cause) gaps.push('Nobody has written down why this bug happened. Add a "cause", so the next one can be prevented.');
  for (const n of skipped) gaps.push(`Not tested: ${n.what}. ${n.why}`);
  return { verdict: blockers.length ? 'not proven' : gaps.length ? 'proven, with gaps' : 'proven', blockers, gaps };
}
