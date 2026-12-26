import { chromium } from 'playwright';

export const isLocal = (url) => ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname);

// Opens a page that cannot leave the site, or send data unless forms are allowed.
// Each call gets a clean session (cookies, storage), even when the browser is shared.
export async function withPage({ origin, allowForms, browser: shared }, work) {
  const browser = shared ?? await chromium.launch();
  let context;
  try {
    context = await browser.newContext({ serviceWorkers: 'block' });
    await context.route('**/*', (route) => {
      const request = route.request();
      const sameSite = new URL(request.url()).origin === origin;
      const sendsData = !['GET', 'HEAD', 'OPTIONS'].includes(request.method());
      const leaves = request.isNavigationRequest() && !sameSite;
      return leaves || (sendsData && !(sameSite && allowForms)) ? route.abort() : route.continue();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(4000);
    page.setDefaultNavigationTimeout(15_000);
    return await work(page);
  } finally {
    await context?.close();
    if (!shared) await browser.close();
  }
}
