// Sends requests to one version of the running app and measures the answers.
import { check, CannotMeasure, dig } from './expect.mjs';

export async function http(c, ctx) {
  const vars = {}, seen = [], record = []; let error = null;
  const fill = (v) => (typeof v === 'string' ? v.replace(/\{\{(\w+)\}\}/g, (m, k) => (k in vars ? vars[k] : m)) : Array.isArray(v) ? v.map(fill) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fill(x)])) : v);

  const send = async (s) => {
    const started = performance.now(), headers = { ...fill(s.headers ?? {}) };
    let body = fill(s.body);
    if (s.json !== undefined) { body = JSON.stringify(fill(s.json)); headers['content-type'] ??= 'application/json'; }
    const res = await fetch(new URL(fill(s.path), ctx.url), { method: s.method ?? (body === undefined ? 'GET' : 'POST'), headers, body, redirect: 'manual', signal: AbortSignal.timeout(s.timeout ?? 15_000) });
    const text = await res.text(); let parsed;
    try { parsed = JSON.parse(text); } catch { /* not JSON */ }
    return { request: { method: s.method ?? (body === undefined ? 'GET' : 'POST'), path: fill(s.path), headers, body }, status: res.status, headers: Object.fromEntries(res.headers), text, parsed, ms: Math.round(performance.now() - started) };
  };

  for (const s of c.steps) {
    try {
      const n = s.times ?? 1; let all;
      if (s.parallel) all = await Promise.all(Array.from({ length: n }, () => send(s)));
      else { all = []; for (let i = 0; i < n; i++) all.push(await send(s)); }
      seen.push({ name: s.name, all });
      for (const r of all) record.push({ step: s.name, ...r.request, status: r.status, responseHeaders: r.headers, response: r.parsed ?? r.text, ms: r.ms });
      for (const [k, path] of Object.entries(s.save ?? {})) {
        const v = dig(all[0].parsed, path.replace(/^body\.?/, ''));
        if (v === undefined) throw new Error(`could not save "${k}": the answer has no ${path}`);
        vars[k] = v;
      }
    } catch (e) { error = `${s.name ?? s.path}: ${e.cause?.message ?? e.message}`; record.push({ step: s.name, path: s.path, error }); break; }
  }

  const measure = (e) => {
    if (e.that === 'error') return error ?? '';
    const step = e.on ? seen.find((s) => s.name === e.on) : seen.at(-1);
    if (!step) throw new CannotMeasure(e.on ? `step "${e.on}" did not run` : 'nothing was answered');
    const r = step.all[0];
    if (e.that === 'status') return r.status;
    if (e.that === 'statuses') return step.all.map((x) => x.status).sort((a, b) => a - b);
    if (e.that === 'ms') return Math.max(...step.all.map((x) => x.ms));
    if (e.that === 'text') return r.text;
    if (e.that === 'header') return r.headers[e.name.toLowerCase()] ?? null;
    if (e.that === 'body' || /^body[.[]/.test(e.that)) {
      if (r.parsed === undefined) throw new CannotMeasure('the answer is not JSON');
      return dig(r.parsed, e.that.slice(4));
    }
    throw new CannotMeasure(`an answer has no "${e.that}"`);
  };
  return { error, expect: await check(c.expect, measure), symptom: await check(c.symptom, measure), record };
}
export const THAT = /^(error|status|statuses|ms|text|header|body([.[].*)?)$/;
