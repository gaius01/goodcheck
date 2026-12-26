# GoodCheck

GoodCheck is an AI test assistant for nonprofits that have a website but no tester. It reads the site, proposes tests, runs them in a real browser and explains failures in plain language.

This is an early version, built with help from AI coding tools.

## Try it

You need Node.js 22.

```sh
npm install
npx playwright install chromium
BUGS=signup-error npm run demo
```

In a second terminal:

```sh
npm run check -- http://127.0.0.1:4173
```

Open `reports/latest/index.html` to see the report. The practice charity is fictional. Its bugs are listed in `demo/server.js`.

## Connect an AI service

Without a key, GoodCheck uses built-in rules. To use AI, set these for a service with an OpenAI-compatible chat completions endpoint:

```sh
export GOODCHECK_AI_URL=...    # base address, without /chat/completions
export GOODCHECK_AI_KEY=...
export GOODCHECK_AI_MODEL=...
```

The text and form labels of the pages it reads are sent to that service. Never commit the key.

## How it works

1. `crawl.js` reads pages, links and forms on one site.
2. `plan.js` asks the AI, or the built-in rules, for tests.
3. `validate.js` blocks any action, page or field that is not allowed.
4. `run.js` runs the tests with Playwright. Code, not AI, decides pass or fail.
5. `explain.js` and `report.js` write the plain-language report.

## Permission

Only test sites you own or have written permission to test. On any site that is not on your own computer, forms are not submitted unless you add `--i-have-permission-to-submit-forms`. Use a test copy, because submissions create real records.

## Tests and results

`npm test` runs the automated tests. `npm run evaluate` plants one bug at a time in the demo site and shows which are caught.

With built-in rules, 4 of 5 planted bugs are caught, with no false alarms on the healthy site. The missed one is a wrong donation total. The rules were written alongside this demo, so this does not predict results on other sites. The AI planner has only been tested against a stand-in service, not a live model.

## Limits

No logins, Chromium only, up to 15 pages, and simple forms only. Passing checks do not prove a site is free of problems.
