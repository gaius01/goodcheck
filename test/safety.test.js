import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { withPage } from '../src/browser.js';
import { crawl } from '../src/crawl.js';

async function serve(handler) {
  const hits = [];
  const server = http.createServer((req, res) => {
    hits.push(`${req.method} ${req.url}`);
    req.resume();
    res.setHeader('content-type', 'text/html');
    handler(req, res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { hits, url: `http://127.0.0.1:${server.address().port}`, close: () => { server.closeAllConnections(); server.close(); } };
}
const form = (action) => `<form method="post" action="${action}"><button>Send</button></form>`;
const press = (site, allowForms) => withPage({ origin: site.url, allowForms }, async (page) => {
  await page.goto(site.url);
  await page.getByRole('button').click();
  await page.waitForTimeout(500);
});

describe('browser safety limits', { concurrency: 2 }, () => {
  test('forms are only sent when allowed', async () => {
    const site = await serve((req, res) => res.end(form('/send')));
    try {
      await press(site, false);
      assert.ok(!site.hits.includes('POST /send'));
      await press(site, true);
      assert.ok(site.hits.includes('POST /send'));
    } finally { site.close(); }
  });

  test('forms are never sent to another site', async () => {
    const other = await serve((req, res) => res.end('other'));
    const site = await serve((req, res) => res.end(form(`${other.url}/send`)));
    try {
      await press(site, true);
      assert.deepEqual(other.hits, []);
    } finally { site.close(); other.close(); }
  });

  test('reading a site skips other sites and log-out links', async () => {
    const other = await serve((req, res) => res.end('other'));
    const site = await serve((req, res) => res.end(`<a href="${other.url}/x">Other</a><a href="/logout">Log out</a><a href="/about">About</a>`));
    try {
      const { pages } = await crawl(site.url);
      assert.deepEqual(pages.map((p) => p.path), ['/', '/about']);
      assert.deepEqual(other.hits, []);
      assert.ok(!site.hits.includes('GET /logout'));
    } finally { site.close(); other.close(); }
  });
});
