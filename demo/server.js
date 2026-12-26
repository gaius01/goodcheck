// A fictional charity site with bugs that can be switched on:
//   BUGS=signup-error,broken-link npm run demo
import http from 'node:http';
import { pathToFileURL } from 'node:url';

export const BUGS = {
  'broken-link': 'The Events page is missing',
  'signup-error': 'The volunteer form crashes on submit',
  'email-validation': 'The volunteer form accepts an invalid email',
  'donate-button': 'The donate button does nothing',
  'wrong-total': 'The donation confirmation shows ten times the amount',
};

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const layout = (title, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width"><title>${title} | Bright Path (demo)</title>
<style>body{font:17px/1.6 system-ui;max-width:720px;margin:auto;padding:24px;color:#17322b}
nav a{margin-right:18px}a{color:#07614b}label{display:block;margin:14px 0 4px}
input,select{font:inherit;padding:8px;width:100%;box-sizing:border-box}
button{font:inherit;margin-top:18px;padding:10px 20px;background:#07614b;color:#fff;border:0;border-radius:6px}</style>
</head><body><nav><a href="/">Home</a><a href="/volunteer">Volunteer</a><a href="/donate">Donate</a><a href="/events">Events</a></nav>
<main><h1>${title}</h1>${body}</main><footer><small>Fictional charity for software testing. No real payments.</small></footer></body></html>`;

export function createDemo(bugs = []) {
  const has = (b) => bugs.includes(b);
  return http.createServer(async (req, res) => {
    const send = (status, title, body) => {
      res.writeHead(status, { 'content-type': 'text/html; charset=utf-8' });
      res.end(layout(title, body));
    };
    const redirect = (to) => { res.writeHead(303, { location: to }); res.end(); };
    const url = new URL(req.url, 'http://localhost');
    const route = `${req.method} ${url.pathname}`;
    let form = new URLSearchParams();
    if (req.method === 'POST') {
      let raw = '';
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 10_000) { res.writeHead(413); return res.end(); }
      }
      form = new URLSearchParams(raw);
    }
    switch (route) {
      case 'GET /':
        return send(200, 'Bright Path', '<p>We run free after-school classes. Volunteer your time or make a donation.</p>');
      case 'GET /volunteer':
        return send(200, 'Volunteer with us', `<form method="post" action="/volunteer" aria-label="Volunteer form">
<label for="name">Full name</label><input id="name" name="name" required>
<label for="email">Email address</label><input id="email" name="email" type="${has('email-validation') ? 'text' : 'email'}" required>
<label for="role">Role</label><select id="role" name="role"><option>Tutor</option><option>Event helper</option></select>
<button>Sign up</button></form>`);
      case 'POST /volunteer':
        if (has('signup-error')) return send(500, 'Something went wrong', '<p>Internal error.</p>');
        if (!form.get('name') || (!has('email-validation') && !/^\S+@\S+\.\S+$/.test(form.get('email') ?? '')))
          return send(400, 'Check your details', '<p>Enter your name and a valid email address.</p>');
        return redirect('/volunteer/thanks');
      case 'GET /volunteer/thanks':
        return send(200, 'Thank you for volunteering', '<p role="status">Your sign-up was received.</p>');
      case 'GET /donate':
        return send(200, 'Make a donation', `<form method="post" action="/donate" aria-label="Donation form">
<label for="amount">Amount in naira</label><input id="amount" name="amount" type="number" min="100" required>
<label for="donor">Email address</label><input id="donor" name="email" type="email" required>
<button type="${has('donate-button') ? 'button' : 'submit'}">Donate</button></form>`);
      case 'POST /donate': {
        const amount = Number(form.get('amount'));
        if (!(amount >= 100)) return send(400, 'Check your details', '<p>The minimum is 100 naira.</p>');
        return redirect(`/donate/thanks?amount=${has('wrong-total') ? amount * 10 : amount}`);
      }
      case 'GET /donate/thanks':
        return send(200, 'Thank you for your donation', `<p role="status">You donated ${esc(url.searchParams.get('amount') ?? '')} naira.</p>`);
      case 'GET /events':
        if (!has('broken-link')) return send(200, 'Events', '<p>Reading day: every Saturday at 10 a.m.</p>');
    }
    send(404, 'Page not found', '<p>This page does not exist.</p>');
  });
}

export async function startDemo(bugs = [], port = 0) {
  const server = createDemo(bugs);
  await new Promise((ok, fail) => { server.once('error', fail); server.listen(port, '127.0.0.1', ok); });
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((r) => { server.close(r); server.closeAllConnections(); }) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const bugs = (process.env.BUGS ?? '').split(',').filter(Boolean);
  const unknown = bugs.filter((b) => !BUGS[b]);
  if (unknown.length) { console.error(`Unknown bugs: ${unknown}. Choose from: ${Object.keys(BUGS).join(', ')}`); process.exit(2); }
  const site = await startDemo(bugs, Number(process.env.PORT ?? 4173));
  console.log(`Demo charity site: ${site.url}  bugs: ${bugs.join(', ') || 'none'}`);
}
