#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { aiConfig } from './ai.js';
import { isLocal } from './browser.js';
import { check } from './check.js';

const HELP = `Usage: goodcheck <url> [--out folder] [--rules] [--i-have-permission-to-submit-forms]
  --rules   use the built-in planner even if an AI service is configured`;

try {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    out: { type: 'string', default: 'reports/latest' }, rules: { type: 'boolean' }, help: { type: 'boolean' },
    'i-have-permission-to-submit-forms': { type: 'boolean' } } });
  if (values.help || positionals.length !== 1) { console.log(HELP); process.exit(values.help ? 0 : 2); }
  const url = URL.parse(positionals[0]);
  if (!url || !['http:', 'https:'].includes(url.protocol)) throw new Error('Give a full address that starts with http:// or https://');
  const report = await check(url.href, {
    config: values.rules ? null : aiConfig(), outDir: values.out,
    allowForms: isLocal(url.href) || Boolean(values['i-have-permission-to-submit-forms']) });
  for (const r of report.results) console.log(`${r.passed ? 'PASS' : 'FAIL'}  ${r.name}${r.passed ? '' : `\n      ${r.explanation.impact} (${r.detail})`}`);
  for (const r of report.rejected) console.log(`BLOCKED  ${r.name}: ${r.reason}`);
  console.log(`\nPlanner: ${report.planner}. Report: ${report.file}`);
  process.exitCode = report.results.every((r) => r.passed) ? 0 : 1;
} catch (error) {
  console.error(`GoodCheck could not finish: ${error.message}`);
  process.exitCode = 2;
}
