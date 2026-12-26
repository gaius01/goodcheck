// Plants one bug at a time and records whether GoodCheck notices.
import { BUGS, startDemo } from '../demo/server.js';
import { aiConfig } from '../src/ai.js';
import { check } from '../src/check.js';

const config = process.argv.includes('--rules') ? null : aiConfig();
async function measure(bug) {
  const site = await startDemo(bug ? [bug] : []);
  try {
    const { results } = await check(site.url, { config, allowForms: true, outDir: `reports/evaluate/${bug ?? 'healthy'}` });
    return { site: bug ?? 'healthy', checks: results.length, failed: results.filter((r) => !r.passed).length };
  } finally { await site.close(); }
}

// Each run has its own site and browser. Three at a time keeps the computer responsive.
const cases = [null, ...Object.keys(BUGS)];
const rows = [];
for (let i = 0; i < cases.length; i += 3) rows.push(...await Promise.all(cases.slice(i, i + 3).map(measure)));
const falseAlarms = rows[0].failed;
for (const [i, row] of rows.entries())
  row.result = i === 0 ? `${falseAlarms} false alarms` : row.failed > falseAlarms ? 'caught' : 'MISSED';
console.log(`Planner: ${config ? 'ai' : 'rules'}`);
console.table(rows);
