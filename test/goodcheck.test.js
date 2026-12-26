import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { startDemo } from '../demo/server.js';
import { check } from '../src/check.js';
import { validatePlan } from '../src/validate.js';
import { renderReport } from '../src/report.js';

const site = { origin: 'http://localhost:1', pages: [{ path: '/', links: [{ text: 'Home', path: '/' }], forms: [{ fields: [{ label: 'Name' }], buttons: ['Send'] }] }] };
const one = (steps, options) => validatePlan({ tests: [{ name: 't', steps }] }, site, options);
const go = { action: 'goto', path: '/' }, done = { action: 'expectSubmitted' };

test('blocks anything outside the allowed actions', () => {
  for (const [step, reason] of [
    [{ action: 'evaluate', code: 'x' }, /unknown action/],
    [{ action: 'constructor' }, /unknown action/],
    [{ action: 'goto', path: 'https://other.example/' }, /not a path/],
    [{ action: 'goto', path: '//other.example/' }, /not a path/],
    [{ action: 'fill', label: 'Password', value: 'x' }, /no field/],
    [{ action: 'click', role: 'button', name: 'Send', force: true }, /unexpected/],
  ]) assert.match(one([go, step, done], { allowForms: true }).rejected[0]?.reason ?? '', reason);
});

test('blocks form submission unless allowed', () => {
  const steps = [go, { action: 'click', role: 'button', name: 'Send' }, done];
  assert.match(one(steps).rejected[0].reason, /not allowed/);
  assert.equal(one(steps, { allowForms: true }).accepted.length, 1);
});

test('report escapes text from the page', () => {
  const html = renderReport({ url: 'x', planner: 'rules', results: [{ name: '<script>', passed: true }], rejected: [], notes: [], date: '' });
  assert.ok(!html.includes('<script>'));
});

async function checkDemo(bugs, options = {}) {
  const demo = await startDemo(bugs), outDir = await mkdtemp(path.join(tmpdir(), 'goodcheck-'));
  try { return await check(demo.url, { allowForms: true, outDir, ...options }); }
  finally { await demo.close(); await rm(outDir, { recursive: true }); }
}

// Each test has its own site and browser, so a few can safely run at once.
describe('demo site', { concurrency: 3 }, () => {
test('healthy demo site passes', async () => {
  const { results } = await checkDemo([]);
  assert.deepEqual(results.filter((r) => !r.passed).map((r) => [r.name, r.detail]), []);
});

for (const [bug, kind] of [['broken-link', 'page-error'], ['signup-error', 'submit-error'], ['email-validation', 'bad-input-accepted'], ['donate-button', 'no-response']])
  test(`catches ${bug}`, async () => {
    const { results } = await checkDemo([bug]);
    assert.ok(results.some((r) => r.kind === kind), JSON.stringify(results.filter((r) => !r.passed)));
  });

test('AI path runs valid proposals and blocks bad ones (stand-in AI service)', async () => {
  const replies = [
    { tests: [
      { name: 'Donation amount is confirmed', steps: [{ action: 'goto', path: '/donate' }, { action: 'fill', label: 'Amount in naira', value: '750' },
        { action: 'fill', label: 'Email address', value: 'a@example.com' }, { action: 'click', role: 'button', name: 'Donate' }, { action: 'expectText', text: 'You donated 750 naira' }] },
      { name: 'Leaves the site', steps: [{ action: 'goto', path: 'https://other.example/' }] }] },
    { explanations: [{ id: 0, impact: 'Donors see the wrong amount.', next: 'Check the total.' }] }];
  const service = http.createServer((req, res) => { req.resume(); res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(replies.shift()) } }] })); });
  await new Promise((r) => service.listen(0, '127.0.0.1', r));
  try {
    const report = await checkDemo(['wrong-total'], { config: { url: `http://127.0.0.1:${service.address().port}`, key: 'k', model: 'm' } });
    assert.equal(report.results.length, 1);
    assert.equal(report.results[0].kind, 'missing-text');
    assert.equal(report.results[0].explanation.impact, 'Donors see the wrong amount.');
    assert.equal(report.rejected.length, 1);
  } finally { service.closeAllConnections(); service.close(); }
});
});
