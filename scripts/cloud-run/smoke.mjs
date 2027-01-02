/**
 * What a visitor meets on the container, read with GET only: nothing signs in
 * and nothing is written. One list for the image on this machine
 * (verify-image.mjs) and for each deploy before it gets traffic
 * (.github/workflows/cloud-run-deploy.yml).
 *
 *   node smoke.mjs <base url> <the address sign-in must return to> [host]
 *
 * `host` is sent in place of the base url's own, for an image that has no
 * public address yet.
 */
import { request as http } from 'node:http';
import { request as https } from 'node:https';

const [base, site, host] = process.argv.slice(2);
if (!base || !site) { console.error('usage: node smoke.mjs <base url> <site origin> [host]'); process.exit(2); }

const IOS_APP = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KnowFlowApp/2';
const PREVIEWS = ['ai-consent', 'ask', 'camera', 'mistakes', 'new-subject', 'practice', 'pricing', 'pro', 'settings', 'skeleton', 'student-home', 'subject', 'subjects', 'upload'];

function get(path, headers = {}) {
  const url = new URL(base + path);
  return new Promise((ok, no) => {
    const req = (url.protocol === 'https:' ? https : http)(url, { headers: { ...(host ? { host, 'x-forwarded-proto': 'https' } : {}), ...headers }, timeout: 30_000 }, (res) => {
      const parts = [];
      res.on('data', (d) => parts.push(d));
      res.on('end', () => ok({ status: res.statusCode, h: res.headers, body: Buffer.concat(parts) }));
      res.on('error', no);
    });
    req.on('timeout', () => req.destroy(new Error(`no answer in 30 s: ${path}`)));
    req.on('error', no);
    req.end();
  });
}

let pass = 0;
const failures = [];
function check(name, ok, seen = '') {
  if (ok) pass += 1; else failures.push(name);
  console.log(`  ${ok ? 'OK  ' : 'FAIL'}  ${name}${ok ? '' : `\n        ${JSON.stringify(seen)?.slice(0, 400)}`}`);
}
const FRESH = 'public, max-age=0, must-revalidate';
const goes = (r, to) => [307, 308].includes(r.status) && r.h.location === to;

let r = await get('/api/auth/callback?error=access_denied');
check(`sign-in's callback returns to ${site}, not to the address the server listens on`, goes(r, `${site}/login`), [r.status, r.h.location]);
r = await get('/api/auth/callback?error=access_denied&locale=en', { 'x-forwarded-host': 'evil.example' });
check('  and a header a visitor can write does not change it', goes(r, `${site}/en/login`), [r.status, r.h.location]);
r = await get('/');
check('/ goes to /ar on the same address', goes(r, '/ar'), [r.status, r.h.location]);
r = await get('/en/dashboard');
check('a signed-out dashboard goes to the login page on the same address', goes(r, '/en/login'), [r.status, r.h.location]);

const login = await get('/en/login');
check('the login page is served, asked about again each time, over HTTPS only', login.status === 200 && login.h['cache-control'] === FRESH && login.h['strict-transport-security'] === 'max-age=63072000', [login.status, login.h]);
const onRunApp = /\.run\.app$/.test(host ?? new URL(base).host);
check('noindex on a run.app address and nowhere else', (login.h['x-robots-tag'] === 'noindex, nofollow') === onRunApp, login.h['x-robots-tag'] ?? null);
const inApp = await get('/en/login', { 'user-agent': IOS_APP });
check('the app gets its own login page at that address', inApp.status === 200 && !inApp.body.equals(login.body), inApp.status);
const chunk = /\/_next\/static\/chunks\/[^"]+\.js/.exec(login.body.toString())?.[0];
r = await get(chunk ?? '/none');
check('its scripts are served, and kept for a year', r.status === 200 && /immutable/.test(r.h['cache-control']), [chunk, r.status, r.h['cache-control']]);

for (const [path, type] of [['/ar', 'text/html'], ['/en/pricing', 'text/html'], ['/app', 'text/html'], ['/.well-known/apple-app-site-association', 'application/json']]) {
  r = await get(path);
  check(`${path} is served and asked about again each time`, r.status === 200 && r.h['content-type']?.startsWith(type) && r.h['cache-control'] === FRESH, [r.status, r.h['content-type'], r.h['cache-control']]);
}
for (const [path, type] of [['/en/opengraph-image', 'image/png'], ['/icon.png', 'image/png'], ['/favicon.ico', 'image/x-icon'], ['/sitemap.xml', 'application/xml'], ['/robots.txt', 'text/plain']]) {
  r = await get(path);
  check(`${path} is served`, r.status === 200 && r.h['content-type']?.startsWith(type) && r.body.length > 50, [r.status, r.h['content-type'], r.body.length]);
}
const open = [];
for (const p of PREVIEWS) for (const l of ['en', 'ar']) { const x = await get(`/${l}/preview/${p}`); if (x.status !== 404) open.push(`${l}/${p} ${x.status}`); }
check(`the ${PREVIEWS.length} preview pages are closed in both languages`, open.length === 0, open);
r = await get('/_next/image?url=%2Ficon.png&w=64&q=75');
check('nobody can make the server resize pictures', r.status === 404, r.status);
// Google keeps "some paths ending with z" for itself. Our answers carry HSTS.
r = await get('/api/quiz');
check('/api/quiz reaches our own server', !!r.h['strict-transport-security'], [r.status, r.h]);

console.log(failures.length ? `\nFAIL: ${failures.length} of ${pass + failures.length}` : `\nPASS: ${pass} checks`);
process.exit(failures.length ? 1 : 0);
