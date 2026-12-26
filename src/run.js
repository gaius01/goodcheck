import path from 'node:path';
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { withPage } from './browser.js';

class CheckFailed extends Error {
  constructor(kind, message) { super(message); this.kind = kind; }
}

async function runStep(page, step, state, origin) {
  const field = () => page.getByLabel(step.label, { exact: true }).first();
  switch (step.action) {
    case 'goto': {
      const response = await page.goto(origin + step.path, { waitUntil: 'load' });
      if (!response || response.status() >= 400) throw new CheckFailed('page-error', `${step.path} returned status ${response?.status() ?? 'none'}`);
      break;
    }
    case 'fill': await field().fill(step.value); break;
    case 'select': await field().selectOption({ label: step.value }); break;
    case 'click':
      state.pathBefore = new URL(page.url()).pathname;
      state.status = null;
      await page.getByRole(step.role, { name: step.name, exact: true }).first().click();
      await page.waitForLoadState('load');
      break;
    case 'expectText':
      try { await page.getByText(step.text).first().waitFor({ state: 'visible' }); }
      catch { throw new CheckFailed('missing-text', `The page did not show "${step.text}"`); }
      break;
    case 'expectPath': {
      const want = new URL(step.path, origin).pathname;
      try { await page.waitForURL((u) => u.pathname === want); }
      catch { throw new CheckFailed('wrong-page', `Expected ${want} but was on ${new URL(page.url()).pathname}`); }
      break;
    }
    case 'expectSubmitted':
    case 'expectNotSubmitted': {
      const outcome = await submissionOutcome(page, state, step.action === 'expectSubmitted' ? 4000 : 1500);
      if (step.action === 'expectSubmitted' && outcome !== 'accepted')
        throw outcome === 'error'
          ? new CheckFailed('submit-error', `The site returned status ${state.status} after the form was sent`)
          : new CheckFailed('no-response', 'Nothing happened after the button was pressed');
      if (step.action === 'expectNotSubmitted') {
        if (outcome === 'accepted') throw new CheckFailed('bad-input-accepted', 'The form accepted details it should have refused');
        if (state.status >= 500) throw new CheckFailed('submit-error', `The site crashed with status ${state.status}`);
      }
    }
  }
}

// Accepted = moved to another page, or showed a status message, without an error.
async function submissionOutcome(page, state, wait) {
  const deadline = Date.now() + wait;
  do {
    if (state.status >= 400) return 'error';
    const moved = new URL(page.url()).pathname !== state.pathBefore;
    const message = await page.getByRole('status').first().innerText({ timeout: 100 }).catch(() => '');
    if (moved || message.trim()) return state.status >= 400 ? 'error' : 'accepted';
    await page.waitForTimeout(100);
  } while (Date.now() < deadline);
  return 'nothing';
}

export async function runTests(tests, { origin, allowForms, outDir }) {
  await mkdir(outDir, { recursive: true });
  const results = [];
  const browser = await chromium.launch();
  try {
  for (const [index, test] of tests.entries()) {
    const started = Date.now();
    // A clean session per test keeps one test from affecting the next.
    results.push(await withPage({ origin, allowForms, browser }, async (page) => {
      const state = { status: null, pathBefore: null };
      page.on('response', (r) => {
        if (r.request().isNavigationRequest() && r.frame() === page.mainFrame()) state.status = r.status();
      });
      let current;
      try {
        for (current of test.steps) {
          await runStep(page, current, state, origin);
          if (new URL(page.url()).origin !== origin) throw new CheckFailed('left-site', 'The page moved to another website');
        }
        return { ...test, passed: true, ms: Date.now() - started };
      } catch (error) {
        const screenshot = `failure-${index + 1}.png`;
        const saved = await page.screenshot({ path: path.join(outDir, screenshot) }).then(() => true, () => false);
        return { ...test, passed: false, ms: Date.now() - started, failedStep: current,
          kind: error.kind ?? 'step-failed', detail: error.message.split('\n')[0].slice(0, 300), screenshot: saved ? screenshot : null };
      }
    }));
  }
  } finally {
    await browser.close();
  }
  return results;
}
