// Evidence gets attached to tickets, so secrets come out before anything is written to disk.
const HEADERS = /^(authorization|proxy-authorization|cookie|set-cookie|x-api-key|x-auth-token|x-csrf-token|x-amz-security-token)$/i;
const SHAPES = [
  /\bBearer\s+[\w.~+/-]{8,}=*/gi,
  /\beyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]*/g,
  /\b(?:sk|pk|rk)[-_](?:live|test|ant|proj)?[-_]?[\w-]{16,}/g,
  /\bgh[pousr]_\w{20,}\b|\bgithub_pat_\w{20,}\b/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\bxox[abprs]-[\w-]{10,}/g,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
];
const FIELDS = /("?(?:password|passwd|secret|api_?key|access_?token|refresh_?token|client_?secret)"?\s*[:=]\s*)("(?:[^"\\]|\\.)*"|[^\s,;&}"]+)/gi;

export function redactor(extra = [], env = process.env) {
  const values = Object.entries(env)
    .filter(([k, v]) => /(TOKEN|SECRET|PASSWORD|PASSWD|API_?KEY|PRIVATE_KEY|CREDENTIAL)/i.test(k) && v && v.length >= 8)
    .map(([, v]) => v).sort((a, b) => b.length - a.length);
  const own = extra.map((p) => new RegExp(p, 'gu'));
  const text = (s) => {
    let out = String(s);
    for (const v of values) out = out.replaceAll(v, '[redacted]');
    for (const r of [...SHAPES, ...own]) out = out.replace(r, '[redacted]');
    return out.replace(FIELDS, (_, k, v) => k + (v.startsWith('"') ? '"[redacted]"' : '[redacted]'));
  };
  const deep = (v, key = '') => {
    if (HEADERS.test(key)) return '[redacted]';
    if (typeof v === 'string') return /^(password|passwd|secret|api_?key|access_?token|refresh_?token|client_?secret)$/i.test(key) ? '[redacted]' : text(v);
    if (Array.isArray(v)) return v.map((x) => deep(x));
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, deep(x, k)]));
    return v;
  };
  return { text, deep };
}
