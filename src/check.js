import { crawl } from './crawl.js';
import { aiPlan, rulePlan } from './plan.js';
import { validatePlan } from './validate.js';
import { runTests } from './run.js';
import { explainFailures } from './explain.js';
import { saveReport } from './report.js';

export async function check(url, { config = null, allowForms = false, outDir }) {
  const site = await crawl(url);
  const plan = config ? await aiPlan(config, site, { allowForms }) : rulePlan(site, { allowForms });
  const { accepted, rejected } = validatePlan(plan, site, { allowForms });
  if (!accepted.length) throw new Error(`No usable tests. ${rejected.map((r) => `${r.name}: ${r.reason}`).join('; ')}`);
  const results = await runTests(accepted, { origin: site.origin, allowForms, outDir });
  const notes = [];
  if (site.truncated) notes.push(`Only the first ${site.pages.length} pages were read.`);
  if (!allowForms && site.pages.some((p) => p.forms.length)) notes.push('Forms were found but not submitted.');
  for (const p of site.pages) for (const f of p.forms)
    if (f.fields.some((x) => !x.label)) notes.push(`${f.name} on ${p.path} has a field without a label. Screen reader users may not know what to enter.`);
  try {
    await explainFailures(results, config);
  } catch (error) {
    notes.push(`AI explanations were unavailable, so built-in ones are shown. ${error.message}`);
  }
  const data = { url, planner: config ? 'ai' : 'rules', results, rejected, notes, date: new Date().toISOString().slice(0, 10) };
  return { ...data, file: await saveReport(data, outDir) };
}
