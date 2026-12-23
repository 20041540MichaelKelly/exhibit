// Writes the run up twice: report.html to look at, report.md to paste into a pull request or ticket.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gather } from './sweep.mjs';
import { CAUSES, EARLIEST } from './case.mjs';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const letter = (i) => (i >= 26 ? letter(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));
const GOOD = (r) => !r.error && r.expect.every((e) => e.ok) && !(r.symptom.length && r.symptom.every((e) => e.ok));
const version = (v) => (v.url ? v.url : `${v.ref && v.ref !== v.commit ? `${v.ref}, ` : ''}${v.commit.slice(0, 7)}${v.uncommitted ? ' (uncommitted work)' : ''}`);
const tone = (v) => (!v.ok ? 'stop' : v.gap ? 'gap' : 'ok');
const HEAD = { proven: 'Proven', 'proven, with gaps': 'Proven, with gaps', 'not proven': 'Not proven', 'nothing got worse': 'Nothing got worse', 'something got worse': 'Something got worse' };
const swept = (s) => `${s.pages.length} page${s.pages.length === 1 ? '' : 's'} at ${s.plan.widths.join(' and ')} px wide, on both versions`;
const kindOf = (k) => ({ page: 'on screen', http: 'request', command: 'command' })[k.kind];
const value = (e) => (!e ? '' : e.unmeasured ? 'could not be measured' : typeof e.got === 'string' ? e.got || '(empty)' : JSON.stringify(e.got));
// The run worth showing: the first bad one if there is one, since that is the evidence.
const pick = (rs) => rs.find((r) => !GOOD(r)) ?? rs[0];
const count = (rs) => `${rs.filter(GOOD).length} of ${rs.length}`;

export function markdown(r) {
  const { conclusion: c, versions: v } = r, cell = (s) => String(s).replaceAll('|', '\\|').replaceAll('\n', ' ');
  const L = [`## ${HEAD[c.verdict]}: ${r.case.title}`, '', `Old code: ${version(v.before)}. New code: ${version(v.after)}.`, '',
    ...(r.results.length ? ['| | Check | Old code right | New code right | Result |', '|---|---|---|---|---|'] : []),
    ...r.results.map((x, i) => `| ${letter(i)} | ${cell(x.check.title)} (${x.check.role}, ${kindOf(x.check)}) | ${count(x.before)} | ${count(x.after)} | ${x.verdict.ok ? '' : '**'}${x.verdict.status}${x.verdict.ok ? '' : '**'} |`)];
  const list = (h, items) => { if (items.length) L.push('', `**${h}**`, '', ...items.map((t) => `- ${t}`)); };
  list('What stops it', c.blockers); list('What this does not show', c.gaps);
  if (r.sweep) L.push('', `**The rest of the app:** ${swept(r.sweep)}.`);
  if (r.case.cause) L.push('', `**Why it happened:** ${CAUSES[r.case.cause.kind]}. ${r.case.cause.what}${r.case.cause.where ? ` (${r.case.cause.where})` : ''}${r.case.cause.prevent ? ` **To stop the next one:** ${r.case.cause.prevent}` : ''}`);
  if (r.results.length) L.push('', '<details><summary>What was measured</summary>', '');
  r.results.forEach((x, i) => { const b = pick(x.before), a = pick(x.after); L.push(`**${letter(i)}. ${x.check.title}.** ${x.verdict.why}`, ''); const rows = [...(x.check.symptom ?? []).map((_, j) => ['Symptom', b.symptom[j], a.symptom[j]]), ...(x.check.expect ?? []).map((_, j) => ['Expected', b.expect[j], a.expect[j]])].filter((q) => q[1] || q[2]); if (rows.length) L.push('| | | Old | New |', '|---|---|---|---|', ...rows.map(([w, p, q]) => `| ${w} | ${cell((p ?? q).say)} | ${cell(value(p)).slice(0, 160)} | ${cell(value(q)).slice(0, 160)} |`), ''); });
  if (r.results.length) L.push('</details>');
  L.push('', `Pictures, requests and logs are in \`report.html\` and \`evidence/\`. Check them with \`exhibit verify\`.`, '');
  return L.join('\n');
}

const CSS = `
:root{--paper:#f3f6f8;--sheet:#fff;--ink:#15222d;--soft:#566673;--line:#d3dce2;--old:#a3441a;--new:#125a9c;--ok:#17693f;--stop:#ad2018}
@media(prefers-color-scheme:dark){:root{--paper:#17212a;--sheet:#1f2b35;--ink:#e9eff3;--soft:#a3b3bf;--line:#384853;--old:#f0a077;--new:#83bdf2;--ok:#7dcf9f;--stop:#ff9b8f}}
*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.55 "Avenir Next",Avenir,"Segoe UI",Roboto,"Noto Sans",sans-serif}
main{max-width:1080px;margin:0 auto;padding:40px 20px 80px}h1{font-size:clamp(2rem,6vw,3.4rem);line-height:1.08;margin:0 0 10px;letter-spacing:-.02em;font-weight:700}
h1.stop{color:var(--stop)}h1.ok{color:var(--ok)}.what{font-size:1.25rem;max-width:60ch;margin:0 0 22px}h2{font-size:1.3rem;margin:44px 0 12px}h3{font-size:1.15rem;margin:0;line-height:1.35}
.pair{display:grid;grid-template-columns:auto 1fr;gap:2px 14px;margin:0 0 8px}.pair dt{font-weight:600}.pair dd{margin:0;overflow-wrap:anywhere}.old{color:var(--old)}.new{color:var(--new)}
.tally{width:100%;border-collapse:collapse}.tally td,.tally th{padding:12px 14px 12px 0;border-bottom:1px solid var(--line);text-align:left;vertical-align:top;font-weight:400}.tally thead th{font-weight:600;padding-bottom:6px}a{color:inherit}
.runs{display:flex;flex-wrap:wrap;gap:3px;max-width:150px}.runs i{width:20px;height:20px;font:700 12px/20px sans-serif;text-align:center;border-radius:2px;font-style:normal}.runs .y{background:var(--ok);color:var(--sheet)}.runs .n{box-shadow:inset 0 0 0 2px var(--stop);color:var(--stop)}
.res{font-weight:600;white-space:nowrap}.res.ok{color:var(--ok)}.res.stop{color:var(--stop)}.res.gap{color:var(--old)}ul.plain{padding-left:20px;max-width:80ch}ul.plain li{margin:6px 0}
article{background:var(--sheet);border-top:4px solid var(--line);padding:22px;margin:0 0 26px}article.stop{border-color:var(--stop)}article.ok{border-color:var(--ok)}article.gap{border-color:var(--old)}
.head{display:flex;gap:14px;align-items:baseline}.head b{font-size:1.9rem;line-height:1}.why{margin:8px 0 16px;max-width:75ch}
.shots{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,250px),1fr));gap:16px;align-items:start;margin:0 0 18px}figure{margin:0}figcaption{margin:0 0 6px;font-weight:600}.frame{position:relative;overflow:hidden;border:1px solid var(--line);line-height:0}.frame img{width:100%;height:auto}.frame span{position:absolute;outline:2px solid var(--new);outline-offset:-2px}
.wide{overflow-x:auto}.m{width:100%;border-collapse:collapse;font-size:.94rem}.m th,.m td{text-align:left;vertical-align:top;padding:7px 14px 7px 0;border-bottom:1px solid var(--line);overflow-wrap:anywhere;font-weight:400}.m thead th{font-weight:600}.m td{min-width:110px;max-width:340px}
details{margin-top:14px}summary{cursor:pointer}summary:focus-visible,a:focus-visible{outline:3px solid var(--new);outline-offset:2px}pre{overflow:auto;max-height:420px;background:var(--paper);padding:12px;font:13px/1.5 ui-monospace,Menlo,Consolas,monospace;white-space:pre-wrap;overflow-wrap:anywhere}.note{color:var(--soft);max-width:80ch}
@media(max-width:640px){.tally thead{display:none}.tally tr{display:grid;grid-template-columns:24px 1fr 1fr;gap:4px 10px;border-bottom:1px solid var(--line);padding:12px 0}.tally td,.tally th{border:0;padding:0}.tally th.t{grid-row:1}.tally td.t,.tally .res{grid-column:2/4}.tally td[data-l]:nth-child(3){grid-column:2}.tally td[data-l]::before{content:attr(data-l);display:block;font-size:.85rem}article{padding:18px 14px}}`;

export function html(r, dir) {
  const { conclusion: c, versions: v } = r, bad = c.blockers.length > 0;
  const img = (f) => `data:image/png;base64,${readFileSync(join(dir, f)).toString('base64')}`;
  const file = (f) => { const s = readFileSync(join(dir, f), 'utf8'); return s.length > 6000 ? `${s.slice(0, 6000)}\n… the rest is in ${f}` : s; };
  const runs = (rs) => `<span class="runs">${rs.map((x, i) => `<i class="${GOOD(x) ? 'y' : 'n'}" title="Run ${i + 1}: ${GOOD(x) ? 'right' : 'wrong'}">${GOOD(x) ? '✓' : '✕'}</i>`).join('')}</span>`;
  const list = (h, items) => (items.length ? `<h2>${h}</h2><ul class="plain">${items.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : '');
  const shot = (x, label, cls, boxes, w, h) => `<figure><figcaption class="${cls}">${label}</figcaption><div class="frame"><img alt="${label}: ${esc(boxes.alt)}" src="${x}">${boxes.map((b) => `<span style="left:${(b.x / w) * 100}%;top:${(b.y / h) * 100}%;width:${(b.width / w) * 100}%;height:${(b.height / h) * 100}%"></span>`).join('')}</div></figure>`;
  const size = (f) => { const b = readFileSync(join(dir, f)); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };

  const exhibit = (x, i) => {
    const b = pick(x.before), a = pick(x.after), boxes = (q) => Object.assign([...q.regions], { alt: x.check.title }); let shots = '';
    if (b.files.picture && a.files.picture) {
      const [bw, bh] = size(b.files.picture), [aw, ah] = size(a.files.picture);
      shots = `<div class="shots">${shot(img(b.files.picture), 'Old code', 'old', boxes(b), bw, bh)}${shot(img(a.files.picture), 'New code', 'new', boxes(a), aw, ah)}${shot(img(x.visual.file), 'What changed', '', Object.assign([], { alt: 'the difference' }), 1, 1)}</div>
<p class="note">${x.visual.changed ? `${x.visual.changed} pixels changed. ${x.check.region ? `${x.visual.changed - x.visual.outside} are where the change was meant to be (blue), ${x.visual.outside} are not (rust).` : 'They are marked in rust.'}` : 'The two pictures are identical.'}${x.visual.unstable ? ` ${x.visual.unstable} pixels differ between runs of the same version, so they were left out (grey-blue).` : ''}</p>`;
    }
    const rows = [...(x.check.symptom ?? []).map((_, j) => ['The bug', b.symptom[j], a.symptom[j]]), ...(x.check.expect ?? []).map((_, j) => ['Should be', b.expect[j], a.expect[j]])].filter((q) => q[1] || q[2]);
    const raw = (label, q) => `<h4 class="${label === 'Old code' ? 'old' : 'new'}">${label}</h4>${q.error ? `<p>${esc(q.error)}</p>` : ''}<pre>${esc(file(q.files.record))}</pre>${q.files.log ? `<p>What the app printed</p><pre>${esc(file(q.files.log))}</pre>` : ''}`;
    return `<article id="${letter(i)}" class="${tone(x.verdict)}"><div class="head"><b>${letter(i)}</b><h3>${esc(x.check.title)}</h3></div>
<p class="why"><span class="res ${tone(x.verdict)}">${esc(x.verdict.status[0].toUpperCase() + x.verdict.status.slice(1))}.</span> ${esc(x.verdict.why)}</p>${shots}
${rows.length ? `<div class="wide"><table class="m"><thead><tr><th></th><th>Measured</th><th class="old">Old code</th><th class="new">New code</th></tr></thead><tbody>${rows.map(([w, p, q]) => `<tr><td>${w}</td><td>${esc((p ?? q).say)}</td><td>${esc(value(p)).slice(0, 700)}</td><td>${esc(value(q)).slice(0, 700)}</td></tr>`).join('')}</tbody></table></div>` : ''}
<details><summary>Raw record</summary>${raw('Old code', b)}${raw('New code', a)}</details></article>`;
  };

  const crit = r.case.criteria?.length ? `<h2>What was asked for</h2><ul class="plain">${r.case.criteria.map((a) => { const by = r.results.map((x, i) => (x.check.criterion === a.id ? `<a href="#${letter(i)}">${letter(i)}</a>` : '')).filter(Boolean); return `<li>${esc(a.id)}: ${esc(a.text)} (${by.length ? `checked by ${by.join(', ')}` : 'nothing checks this'})</li>`; }).join('')}</ul>` : '';
  const answered = (e) => r.results.map((x, i) => ((x.check.covers ?? []).includes(e.id) ? `<a href="#${letter(i)}">${letter(i)}</a>` : '')).filter(Boolean).join(', ') || ((r.case.notTested ?? []).some((n) => n.covers?.includes(e.id)) ? 'Not tested, with a reason' : 'No');
  const edges = r.edges.length ? `<h2>Edge cases this change raises</h2><div class="wide"><table class="m"><thead><tr><th>Where</th><th>Question</th><th>Risk</th><th>Answered by</th></tr></thead><tbody>${r.edges.map((e) => `<tr><td>${esc(e.where)}</td><td>${esc(e.ask)}</td><td>${e.risk === 'high' ? 'High' : 'Normal'}</td><td>${answered(e)}</td></tr>`).join('')}</tbody></table></div>` : '';
  const WHEN = { new: ['New', 'stop'], sometimes: ['Now and then', 'gap'], both: ['There before', ''], gone: ['Gone now', 'ok'], now: ['Now', 'gap'] }, order = ['new', 'sometimes', 'both', 'now', 'gone'];
  const views = (r.sweep?.views ?? []).filter((x) => x.pictures), odd = r.sweep ? gather(r.sweep, () => true).sort((x, y) => order.indexOf(x.when) - order.indexOf(y.when)) : [];
  const rest = r.sweep ? `<h2>The rest of the app</h2><p class="note">${esc(swept(r.sweep))}: ${r.sweep.pages.map(esc).join(', ')}.${odd.length ? '' : ' Nothing was wrong on any of them.'}${r.sweep.skipped.length ? ` Links left alone because opening them could change something: ${r.sweep.skipped.slice(0, 5).map(esc).join(', ')}.` : ''}</p>
${odd.length ? `<div class="wide"><table class="m"><thead><tr><th>When</th><th>What</th></tr></thead><tbody>${odd.map((f) => `<tr><td class="res ${WHEN[f.when][1]}">${WHEN[f.when][0]}</td><td>${esc(f.say)}</td></tr>`).join('')}</tbody></table></div>` : ''}
${views.map((x) => `<details><summary>${esc(x.path)} at ${x.width} px${x.fresh ? ', a new page' : x.changed ? `, ${r.sweep.plan.meant.includes(x.path) ? 'changed, as it was meant to' : 'looks different'}` : ''}</summary><div class="shots" style="margin-top:14px">${x.pictures.before ? shot(img(x.pictures.before), 'Old code', 'old', Object.assign([], { alt: x.path }), 1, 1) : ''}${shot(img(x.pictures.after), 'New code', 'new', Object.assign([], { alt: x.path }), 1, 1)}${x.pictures.difference ? shot(img(x.pictures.difference), 'What changed', '', Object.assign([], { alt: 'the difference' }), 1, 1) : ''}</div></details>`).join('')}` : '';
  const k = r.case.cause, cause = k ? `<h2>Why it happened</h2><p class="why">${esc(CAUSES[k.kind][0].toUpperCase() + CAUSES[k.kind].slice(1))}. ${esc(k.what)}${k.where ? ` (${esc(k.where)})` : ''}${k.earliest ? ` The first place to catch it was ${esc(EARLIEST[k.earliest])}.` : ''}${k.prevent ? ` To stop the next one: ${esc(k.prevent)}` : ''}</p>` : '';
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${HEAD[c.verdict]}: ${esc(r.case.title)}</title><style>${CSS}</style></head><body><main>
<h1 class="${bad ? 'stop' : 'ok'}">${HEAD[c.verdict]}</h1><p class="what">${esc(r.case.title)}</p>
<dl class="pair"><dt class="old">Old code</dt><dd>${esc(version(v.before))}${v.before.subject ? `: ${esc(v.before.subject)}` : ''}</dd><dt class="new">New code</dt><dd>${esc(version(v.after))}${v.after.subject ? `: ${esc(v.after.subject)}` : ''}</dd></dl>
${r.results.length ? `<h2>The same checks, run on both</h2><table class="tally"><thead><tr><th></th><th>Check</th><th class="old">Old code</th><th class="new">New code</th><th>Result</th></tr></thead><tbody>
${r.results.map((x, i) => `<tr><th class="t" scope="row"><a href="#${letter(i)}">${letter(i)}</a></th><td class="t">${esc(x.check.title)}<br><span class="note">${x.check.role === 'fix' ? 'The fix' : 'Must not get worse'}, ${kindOf(x.check)}</span></td><td data-l="Old code">${runs(x.before)}</td><td data-l="New code">${runs(x.after)}</td><td class="res ${tone(x.verdict)}">${esc(x.verdict.status)}</td></tr>`).join('\n')}</tbody></table>` : ''}
${list('What stops it', c.blockers)}${list('What this does not show', c.gaps)}${cause}${crit}${r.results.length ? `<h2>Evidence</h2>${r.results.map(exhibit).join('\n')}` : ''}${rest}${edges}
<h2>How it was run</h2><p class="note">${esc(r.started.slice(0, 16).replace('T', ' '))} UTC, ${r.seconds} seconds, on ${esc(r.machine.system)}, ${r.machine.cores} cores, Node ${esc(r.machine.node)}${r.machine.browser ? `, ${esc(r.machine.browser)}` : ''}. Old and new code took turns, and the app was started afresh for every run. Run <code>exhibit verify</code> on this folder to check that no file was edited afterwards.</p>
</main></body></html>\n`;
}
