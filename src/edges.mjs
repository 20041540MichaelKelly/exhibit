// Reads what a change touched and asks the questions that kind of code usually gets wrong.
// Plain pattern matching, no AI: the same diff always gives the same list, so nobody can quietly
// leave one off. It is a floor for the thinking, not a replacement for it.
import { createHash } from 'node:crypto';

const CODE = /\.([cm]?[jt]sx?|vue|svelte|py|go|rb|java|kt|cs|php|rs|swift|sql|prisma)$/i, STYLE = /\.(css|scss|sass|less)$/i, MARKUP = /\.(html?|jsx|tsx|vue|svelte|erb|hbs)$/i;
const SKIP = /(^|\/)(node_modules|vendor|dist|build|\.exhibit)\/|\.(min\.js|lock|snap|map|d\.ts)$|(^|\/)(package-lock\.json|go\.sum)$/;
export const isSource = (p) => (CODE.test(p) || STYLE.test(p) || MARKUP.test(p)) && !SKIP.test(p);
export const isTest = (p) => /(^|\/)(tests?|__tests__|e2e|spec|fixtures)\/|[._-](test|spec)\.[^/]+$|(^|\/)test_[^/]+\.py$/.test(p);

// A number something is compared with. "Is this list empty?" is left to the list rule.
const LIMIT = /(?<!(?:\blen\([^()]*\)|\.length|\.size|\.count)\s*)(?<![<>=!])(?:[<>]=?|===?)\s*(-?\d[\d_]*(?:\.\d+)?)\b/g, WIDTH = /@media[^{]*?(?:max|min)-width:\s*(\d+)px/g;
const around = (re, step = 1) => (lines) => { const n = [...new Set(lines.flatMap((l) => [...l.matchAll(re)].map((m) => Number(m[1].replaceAll('_', '')))))].slice(0, 4); return n.map((x) => `${x - step}, ${x}, ${x + step}`).join(' and '); };

// Making something in memory, or handing out a tool, saves nothing that could be saved twice.
const MAKES = '(?:Element|TextNode|DocumentFragment|Fragment|Hash|Hmac|Cipher|Decipher|Require|Context|Ref|Root|Portal|Selector|Slice|Store|Server|Interface|ReadStream|WriteStream|Option|Command|Argument|Help|Logger|Theme|Mock|Stub|Spy|Error|Object|Array|Map|Set|Proxy|Router|App|Client|Before|After|Adjacent|Rule|Temp|Tmp)(?![a-z])';
const MONEY = '(?<![a-zA-Z])(?:price|cents|amount|total|discount|tax|vat|currency|refund|invoice|fee|cost)|Price|Cents|Amount|Total|Discount|Tax|Currency|Refund|Invoice|Fee(?![a-z])|Cost(?![a-z])';
const ROUNDS = 'toFixed|Math\\.(?:round|floor|ceil)|math\\.(?:Round|Floor|Ceil|floor|ceil)|(?<![\\w.])round\\(';
const RULES = [
  { id: 'failure', risk: 'high', on: CODE, re: /\bcatch\b|\bexcept\b|\brescue\b|err\s*!=\s*nil|\.catch\(|\bonError\b/, ask: () => 'Make this fail for real. Does the person see something they can act on, and is nothing half-saved?' },
  { id: 'swallowed', risk: 'high', on: CODE, re: /catch\s*(\([^)]*\))?\s*\{\s*(\/\/.*|\/\*.*\*\/)?\s*\}|except[^:]*:\s*pass\b|\.catch\(\s*\(\s*\)\s*=>\s*(\{\s*\}|null|undefined)\s*\)/, ask: () => 'This error is thrown away. Cause it, and check that somebody finds out.' },
  { id: 'removed-check', risk: 'high', on: CODE, removed: true, re: /\bthrow\b|\braise\b|\breturn\b.*\b(err|error|40\d|42\d)\b|\bif\b.*(!|null|undefined|nil|None|valid|allowed|permitted)/, ask: () => 'A check was removed or rewritten here. Send what it used to stop.' },
  { id: 'twice', risk: 'high', on: CODE, re: new RegExp(`(?<!\\b(?:Object|document|path)\\.)(?<![a-zA-Z])(?:(?:[Cc]reate|[Ii]nsert)(?!${MAKES})|[Ss]ave|[Cc]harge|[Pp]ay(?!load)|[Uu]psert)\\w*\\s*\\(|\\b(?:INSERT\\s+INTO|insert\\s+into)\\b|method:\\s*['"\`]POST|\\.post\\(`), ask: () => 'Do it twice at once, and again after a slow answer. Is there one result or two?' },
  { id: 'access', risk: 'high', on: CODE, re: /\b(role|permission|isAdmin|isOwner|authori[sz]e|authenticate|session|userId|user_id|tenant|ownerId)\b/i, ask: () => 'Try it signed out, with an expired session, and as someone else using a direct link or request.' },
  { id: 'markup', risk: 'high', on: CODE, re: /dangerouslySetInnerHTML|\binnerHTML\b|v-html|\{@html|insertAdjacentHTML|\|\s*safe\b/, ask: () => 'Put <img src=x onerror=alert(1)> in the data. It must be shown as text.' },
  { id: 'query', risk: 'high', on: CODE, re: /\b(SELECT|UPDATE|DELETE)\b.+\b(FROM|SET|WHERE)\b|\$queryRaw|\.(query|exec|execute)\(/, ask: () => "Try O'Brien, a null column, a row made before this change, and another customer's row." },
  { id: 'migration', risk: 'high', on: /\.(sql|prisma)$/i, re: /\b(ALTER|DROP|CREATE)\s+(TABLE|INDEX|TYPE)|NOT NULL|UNIQUE/i, ask: () => 'Run it on existing data that breaks the new rule, and with the previous version of the app still running.' },
  { id: 'network', risk: 'high', on: CODE, re: /\bfetch\(|\baxios\b|http\.(Get|Post|NewRequest)|requests\.(get|post|put)|\buseQuery\b/, ask: () => 'Have the other side answer 500, answer slowly, answer with something unexpected, and not answer.' },
  { id: 'at-once', risk: 'high', on: CODE, re: /Promise\.all|\bgo func\b|sync\.(Mutex|WaitGroup)|\bThread\b|asyncio\.gather|\bsetTimeout\(|\bsetInterval\(/, ask: () => 'Change the order things finish in. Repeat it enough times to catch a race.' },
  { id: 'limit', risk: 'high', on: CODE, re: LIMIT, ask: (l) => `Try either side of the limit: ${around(LIMIT)(l)}.` },
  { id: 'money', risk: 'high', on: CODE, re: new RegExp(`(${MONEY}).*([*/+-]|${ROUNDS})|(${ROUNDS}).*(${MONEY})`), ask: () => 'Try half a cent, zero, a refund, and three of something that does not divide evenly. Do the lines add up to the total?' },
  { id: 'rounding', risk: 'normal', on: CODE, re: new RegExp(`^(?!.*(${MONEY})).*(${ROUNDS})`), ask: () => 'Try a value just under and just over a half, zero, and a negative number.' },
  { id: 'time', risk: 'high', on: CODE, re: /new Date\(|Date\.now|datetime\.|time\.(Now|Parse|Add)|dayjs|moment\(|toISOString|getTimezoneOffset|setMonth|setDate/, ask: () => 'Try the night the clocks change, 31 January plus a month, 29 February, and someone in another time zone.' },
  { id: 'number', risk: 'normal', on: CODE, re: /\b(parseInt|parseFloat|Number|Atoi|ParseInt|ParseFloat)\(|(?<![\w.])(int|float|Decimal)\(/, ask: () => 'Try an empty value, " 7 ", "1,000", "1e3", "-1", "7abc" and a very large number.' },
  { id: 'list', risk: 'normal', on: CODE, re: /\.(length|slice|map|reduce|filter|find|at)\b|\blen\(|\[0\]|\brange\b/, ask: () => 'Try none, one, and far more than usual.' },
  { id: 'paging', risk: 'normal', on: CODE, re: /\b(offset|pageSize|page_size|per_page|cursor|nextPage)\b|\bLIMIT\s+[\d$?:]|\.limit\(/i, ask: () => 'Try exactly one full page, one more than that, the last page, and one past the end.' },
  { id: 'missing', risk: 'normal', on: CODE, re: /\?\?|\?\.|\|\|\s*['"[{\d]|\bdefault\b|= None\b/, ask: () => 'Try 0, "", false, null and leaving it out. They are often treated alike by mistake.' },
  { id: 'pattern', risk: 'normal', on: CODE, re: /new RegExp|re\.(compile|match|search)|regexp\.|\.(test|match|replace)\(\s*\/|=\s*\/[^/\s]/, ask: () => 'Try Seán Ó Briain, an emoji, a line break, nothing, and 10,000 characters.' },
  { id: 'remembered', risk: 'normal', on: CODE, re: /\b(cache|localStorage|sessionStorage|memo|useMemo|redis)\b/i, ask: () => 'Change the data, then look again. Try a second visit, and with storage blocked.' },
  { id: 'flag', risk: 'normal', on: CODE, re: /process\.env|os\.(Getenv|environ)|\bfeature(Flag)?s?\b|\bisEnabled\b/, ask: () => 'Try it on, off, and not set.' },
  { id: 'breakpoint', risk: 'high', on: STYLE, re: /@media[^{]*(max|min)-width/, ask: (l) => `Look at it either side of the breakpoint: ${around(WIDTH)(l) || 'one pixel each way'} px wide.` },
  { id: 'pinned', risk: 'high', on: STYLE, re: /position:\s*(fixed|sticky|absolute)|z-index/, ask: () => 'On a 320 x 568 screen, scroll to the end. Can every button still be seen and pressed?' },
  { id: 'fit', risk: 'normal', on: STYLE, re: /\b(width|height|max-width|max-height|white-space|overflow|text-overflow|flex|grid[\w-]*)\s*:/, ask: () => 'Try a 40-letter word, German text, 200% zoom and a 320 px screen.' },
  { id: 'colour', risk: 'normal', on: STYLE, re: /(^|[\s;{])(color|background(-color)?|opacity|fill)\s*:/, ask: () => 'Measure the contrast (4.5 or more for text), in dark mode as well.' },
  { id: 'focus', risk: 'normal', on: STYLE, re: /outline|:focus|:hover|user-select|pointer-events/, ask: () => 'Do it with the keyboard only. Can you always see where you are?' },
  { id: 'control', risk: 'normal', on: MARKUP, re: /<(button|input|select|form|a|textarea|dialog)\b/i, ask: () => 'Use it with the keyboard, with a double click, and with a very long value.' },
];
const COMMENT = /^\s*(\/\/|#(?!\{)|\*|\/\*|<!--|--\s)/;

export function readDiff(text) {
  const files = []; let f = null, n = 0, hunk = 0;
  for (const l of text.split('\n')) {
    if (l.startsWith('diff --git ')) { f = null; continue; }
    if (l.startsWith('+++ ')) { const p = l.slice(4).replace(/\t$/, ''); if (p !== '/dev/null') files.push(f = { path: p.replace(/^b\//, ''), added: [], removed: [] }); continue; }
    if (!f) continue;
    const h = /^@@ -\d+(?:,\d+)? \+(\d+)/.exec(l);
    if (h) { n = Number(h[1]); hunk++; }
    else if (l.startsWith('+')) f.added.push({ line: n++, text: l.slice(1), hunk });
    else if (l.startsWith('-')) f.removed.push({ line: Math.max(n, 1), text: l.slice(1), hunk });
  }
  return files;
}

export function edgesIn(diffText) {
  const out = [];
  for (const f of readDiff(diffText)) {
    if (SKIP.test(f.path) || isTest(f.path)) continue;
    for (const r of RULES) {
      if (!r.on.test(f.path)) continue;
      const hits = (r.removed ? f.removed : f.added).filter((l) => !COMMENT.test(l.text) && new RegExp(r.re.source, r.re.flags.replace('g', '')).test(l.text));
      if (!hits.length) continue;
      const ask = r.ask(hits.map((h) => h.text));
      out.push({ id: idOf(f.path, r.id), risk: r.risk, kind: r.id, where: `${f.path}:${hits[0].line}`, more: hits.length - 1, code: hits[0].text.trim().slice(0, 120), ask });
    }
  }
  return rank(out);
}
export const rank = (edges) => edges.sort((a, b) => (a.risk === b.risk ? 0 : a.risk === 'high' ? -1 : 1));
export const idOf = (path, rule) => `E-${createHash('sha256').update(`${path}\0${rule}`).digest('hex').slice(0, 5)}`;

// The fewest rows, near enough, in which every value of every factor meets every value of every other.
export function pairs(factors, never = []) {
  const names = Object.keys(factors), key = (a, x, b, y) => JSON.stringify([a, x, b, y]);
  if (names.length < 2) throw new Error('Give at least two factors, each with a list of values.');
  const banned = (row) => never.some((n) => Object.entries(n).every(([k, v]) => row[k] === v));
  const canFinish = (row, left) => { if (banned(row)) return false; if (!left.length) return true; const [k, ...rest] = left; return factors[k].some((v) => canFinish({ ...row, [k]: v }, rest)); };
  const open = new Map(), impossible = [];
  names.forEach((a, i) => names.slice(i + 1).forEach((b) => { for (const x of factors[a]) for (const y of factors[b]) { const row = { [a]: x, [b]: y }; if (canFinish(row, names.filter((n) => n !== a && n !== b))) open.set(key(a, x, b, y), row); else impossible.push(row); } }));
  const covers = (row) => { const got = []; names.forEach((a, i) => names.slice(i + 1).forEach((b) => { if (a in row && b in row) { const k = key(a, row[a], b, row[b]); if (open.has(k)) got.push(k); } })); return got; };
  const rows = [];
  while (open.size) {
    let row = { ...open.values().next().value };
    for (const n of names.filter((x) => !(x in row))) {
      const left = names.filter((x) => !(x in row) && x !== n);
      row = factors[n].map((v) => ({ ...row, [n]: v })).filter((r) => canFinish(r, left)).map((r) => [covers(r).length, r]).sort((a, b) => b[0] - a[0])[0][1];
    }
    for (const k of covers(row)) open.delete(k);
    rows.push(Object.fromEntries(names.map((n) => [n, row[n]])));
  }
  return { rows, impossible, all: names.reduce((n, k) => n * factors[k].length, 1) };
}
