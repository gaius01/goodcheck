import { withPage } from './browser.js';

const readPage = () => {
  const text = (el) => (el?.innerText ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
  const label = (el) => text(el.labels?.[0]) || el.getAttribute('aria-label') || '';
  return {
    title: document.title.slice(0, 200),
    headings: [...document.querySelectorAll('h1,h2')].slice(0, 20).map(text).filter(Boolean),
    links: [...document.querySelectorAll('a[href]')].slice(0, 200).map((a) => ({ text: text(a), href: a.href })),
    forms: [...document.forms].slice(0, 10).map((form) => ({
      name: form.getAttribute('aria-label') || text(form.querySelector('h1,h2,h3,legend')) || 'Form',
      fields: [...form.elements]
        .filter((el) => /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) && !['hidden', 'submit', 'button', 'reset', 'image'].includes(el.type))
        .map((el) => ({ label: label(el), type: el.type, required: el.required, min: el.min || undefined,
          options: el.tagName === 'SELECT' ? [...el.options].slice(0, 50).map((o) => o.label) : undefined })),
      buttons: [...form.querySelectorAll('button,input[type=submit]')].map((b) => text(b) || b.value || '').filter(Boolean),
    })),
  };
};

export async function crawl(startUrl, { maxPages = 15 } = {}) {
  const start = new URL(startUrl);
  const origin = start.origin;
  const queue = [{ path: start.pathname + start.search, from: null }];
  const seen = new Set([queue[0].path]);
  const pages = [];
  await withPage({ origin, allowForms: false }, async (page) => {
    while (queue.length && pages.length < maxPages) {
      const { path, from } = queue.shift();
      let response;
      try {
        response = await page.goto(origin + path, { waitUntil: 'load' });
      } catch (error) {
        if (!from) throw new Error(`Could not open ${startUrl}: ${error.message.split('\n')[0]}`);
        pages.push({ path, from, status: 0, title: '', headings: [], links: [], forms: [] });
        continue;
      }
      // Downloads and off-site redirects are not pages of this site.
      if (new URL(page.url()).origin !== origin) {
        if (!from) throw new Error(`${startUrl} redirects to ${new URL(page.url()).origin}. Use that address instead.`);
        continue;
      }
      const info = await page.evaluate(readPage);
      info.links = info.links.flatMap(({ text, href }) => {
        const url = URL.parse(href);
        return url?.origin === origin ? [{ text, path: url.pathname + url.search }] : [];
      });
      pages.push({ path, from, status: response?.status() ?? 0, ...info });
      for (const link of info.links) {
        if (seen.has(link.path) || /log-?out|sign-?out|delete|unsubscribe/i.test(link.path)) continue;
        seen.add(link.path);
        queue.push({ path: link.path, from: path });
      }
    }
  });
  return { origin, pages, truncated: queue.length > 0 };
}
