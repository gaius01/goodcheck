import { writeFile } from 'node:fs/promises';
import path from 'node:path';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function renderReport({ url, planner, results, rejected, notes, date }) {
  const failed = results.filter((r) => !r.passed), passed = results.filter((r) => r.passed);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>GoodCheck report</title><style>
:root{color-scheme:light dark}body{font:16px/1.6 system-ui;max-width:800px;margin:auto;padding:32px 20px}
h1{line-height:1.2}.fail{border:1px solid #c4483a;border-radius:8px;padding:4px 20px 16px;margin:20px 0}
img{max-width:100%;border:1px solid #8888;border-radius:4px}.meta{opacity:.75}code{overflow-wrap:anywhere}</style></head><body>
<h1>${failed.length ? `${failed.length} of ${results.length} checks failed` : `All ${results.length} checks passed`}</h1>
<p class="meta">${esc(url)} · ${esc(date)} · Tests planned by ${planner === 'ai' ? 'AI' : 'built-in rules (no AI)'}</p>
${failed.map((r) => `<section class="fail"><h2>${esc(r.name)}</h2><p>${esc(r.explanation.impact)}</p>
<p><strong>Check first:</strong> ${esc(r.explanation.next)}</p><p><strong>What we saw:</strong> ${esc(r.detail)}</p>
${r.explanation.byAi ? '<p class="meta">Explanation written by AI.</p>' : ''}
${r.screenshot ? `<img src="${esc(r.screenshot)}" alt="Page when the check failed">` : ''}
<details><summary>Steps</summary><ol>${r.steps.map((s) => `<li><code>${esc(JSON.stringify(s))}</code></li>`).join('')}</ol></details></section>`).join('')}
${passed.length ? `<h2>Working</h2><ul>${passed.map((r) => `<li>${esc(r.name)}</li>`).join('')}</ul>` : ''}
${notes.length ? `<h2>Not fully checked</h2><ul>${notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
${rejected.length ? `<h2>Proposed tests that were blocked</h2><ul>${rejected.map((r) => `<li>${esc(r.name)}: ${esc(r.reason)}</li>`).join('')}</ul>` : ''}
<p class="meta">Passing checks do not prove that the site has no other problems.</p></body></html>`;
}

export async function saveReport(data, outDir) {
  const file = path.join(outDir, 'index.html');
  await writeFile(file, renderReport(data));
  await writeFile(path.join(outDir, 'results.json'), JSON.stringify(data, null, 2));
  return file;
}
