// Expectations: { "that": "text", "of": "#total", "is": "€10.00" }.
// `that` names something measured. Exactly one operator says what it should be.
import { isDeepStrictEqual } from 'node:util';

const num = (v) => typeof v === 'number' && Number.isFinite(v);
export const OPS = {
  is: (got, want) => isDeepStrictEqual(got, want),
  not: (got, want) => !isDeepStrictEqual(got, want),
  contains: (got, want) => (Array.isArray(got) ? got.some((g) => isDeepStrictEqual(g, want)) : typeof got === 'string' && got.includes(want)),
  lacks: (got, want) => (Array.isArray(got) ? !got.some((g) => isDeepStrictEqual(g, want)) : typeof got === 'string' && !got.includes(want)),
  matches: (got, want) => typeof got === 'string' && new RegExp(want, 'u').test(got),
  lt: (got, want) => num(got) && got < want,
  lte: (got, want) => num(got) && got <= want,
  gt: (got, want) => num(got) && got > want,
  gte: (got, want) => num(got) && got >= want,
  missing: (got, want) => (got === undefined) === want,
};
const WORDS = { is: 'is', not: 'is not', contains: 'contains', lacks: 'does not contain', matches: 'matches', lt: 'is under', lte: 'is at most', gt: 'is over', gte: 'is at least', missing: 'missing' };
export const opOf = (e) => Object.keys(OPS).filter((k) => k in e);

const show = (v) => (typeof v === 'string' ? `"${v}"` : JSON.stringify(v));
export function say(e) {
  const [op] = opOf(e);
  const subject = [e.of && `${e.of}:`, e.on && `${e.on}:`, e.that, e.name ?? e.prop, e.with, e.to && `to ${e.to}`].filter(Boolean).join(' ');
  if (op === 'missing') return `${subject} is ${e.missing ? 'absent' : 'present'}`;
  return `${subject} ${WORDS[op]} ${show(e[op])}`;
}

// Something that could not be measured is not a failed expectation. Keeping the two apart is what
// stops a typo in a selector from looking like a reproduced bug.
export class CannotMeasure extends Error {}

export async function check(expectations, measure) {
  const out = [];
  for (const e of expectations ?? []) {
    const [op] = opOf(e);
    try {
      const got = await measure(e);
      if (got === undefined && op !== 'missing') throw new CannotMeasure(`there is no ${e.that}`);
      out.push({ say: say(e), ok: OPS[op](got, e[op]), got: got === undefined ? 'absent' : clip(got) });
    } catch (err) {
      out.push({ say: say(e), ok: false, unmeasured: String(err.message).split('\n')[0] });
    }
  }
  return out;
}
const clip = (v) => { const s = JSON.stringify(v); return s && s.length > 2000 ? `${s.slice(0, 2000)}… (${s.length} characters)` : v; };

// "items[0].price" or "items.length", read from parsed JSON.
export function dig(value, path) {
  let v = value;
  for (const key of path.replace(/\[(\d+)\]/g, '.$1').split('.').filter(Boolean)) {
    if (v === null || v === undefined) return undefined;
    v = v[key];
  }
  return v;
}
