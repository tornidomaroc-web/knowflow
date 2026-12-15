/**
 * Executable proof: a signed-out request for the dashboard is sent to login
 * WITH the cookies the session read wrote, so a dead session is cleared on
 * the redirect itself.
 *
 * THE DEFECT (found in #381, open since 2026-12-12). `updateSession` in
 * `src/lib/supabase/middleware.ts` reads the session with
 * `supabase.auth.getUser()`. When the refresh token is dead (GoTrue answers
 * `refresh_token_not_found`), or the session is gone (`session_not_found`),
 * auth-js removes the session and @supabase/ssr calls our `setAll` with every
 * `sb-<ref>-auth-token` chunk the request carried, value '' and `Max-Age=0`.
 * `setAll` puts them on `supabaseResponse`. The signed-out dashboard branch
 * then returned a NEW `NextResponse.redirect(url)`, so those clearing cookies
 * never left the server. The browser sent the dead token again on the next
 * request, and GoTrue was asked once more to refresh it.
 *
 * The REAL things under test: `middleware` in `src/middleware.ts` and, through
 * it, `updateSession`, the REAL `@supabase/ssr` and the REAL `auth-js`. Only
 * the network is stubbed: `globalThis.fetch` answers GoTrue the way it answers
 * production.
 *
 * Held:
 *   1. A dead refresh token on `/en/dashboard` (web) and on `/ar/dashboard`
 *      (the app, shell 2): still 307 to the same `/<locale>/login`, and the
 *      redirect now carries one clearing `Set-Cookie` for EVERY chunk the
 *      request sent, with exactly the attributes the same read writes on a page
 *      that is not redirected (`/<locale>/login`), which are @supabase/ssr's
 *      own: empty value, `Max-Age=0`, `Path=/`, `SameSite=Lax`, `Secure`, not
 *      `HttpOnly`. Red on main.
 *   2. A session GoTrue no longer knows (`GET /user` answers 403
 *      `session_not_found`): the same. Red on main.
 *   3. A refresh that succeeded before `GET /user` failed: the rotated session
 *      auth-js wrote rides on the redirect too, so the browser is not left
 *      holding the refresh token it just spent. Red on main.
 *   4. Unchanged, and green on main as well: who is redirected and where (query
 *      kept, status 307), `kf-locale` still written on a page load, a fresh
 *      visitor gets no auth cookie, a signed-in visitor is served (200) with no
 *      auth cookie, and every redirect in `src/middleware.ts` comes before the
 *      session read (so none of them can drop what it writes).
 *
 * Tier 0: no network, no credential, no database, no app, no mail.
 *
 * Usage: node --experimental-strip-types scripts/verify-middleware-cookies.mjs
 */
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, resolve as resolvePath } from 'node:path';
import { readFileSync } from 'node:fs';
import { installTsxHooks } from './lib/tsx-hooks.mjs';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
const REF = 'abcdefghijklmnopqrst';
process.env.NEXT_PUBLIC_SUPABASE_URL = `https://${REF}.supabase.co`;
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key-for-the-proof-only';
installTsxHooks(ROOT, { 'next/server': `export * from 'next/server.js';` });

const failures = [];
let passed = 0;
const check = (ok, msg) => { if (ok) passed++; else failures.push(msg); };
const load = async (p) => import(pathToFileURL(resolvePath(ROOT, p)).href);

// ── A session of a real account's shape, padded so it is stored in TWO chunks.
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const uid = '9f1c2a3b-4d5e-4f60-8a71-2b3c4d5e6f70';
const t = '2026-12-12T09:00:00.000Z';
const meta = { email: 'student.name+kf1212@example.com', email_verified: true, full_name: 'Student Example', locale: 'en', phone_verified: false, sub: uid, note: 'n'.repeat(1800) };
function session(expiresAt, refresh = 'rt-dead-1234') {
  const iat = expiresAt - 3600;
  const jwt = [
    b64({ alg: 'HS256', typ: 'JWT' }),
    b64({ iss: `${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1`, sub: uid, aud: 'authenticated', exp: expiresAt, iat, email: meta.email, role: 'authenticated', aal: 'aal1', session_id: '7c8d9e0f-1a2b-4c3d-8e4f-5a6b7c8d9e0f', is_anonymous: false }),
    'x'.repeat(43),
  ].join('.');
  const user = { id: uid, aud: 'authenticated', role: 'authenticated', email: meta.email, email_confirmed_at: t, confirmed_at: t, last_sign_in_at: t, app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: meta, created_at: t, updated_at: t, is_anonymous: false };
  return { access_token: jwt, token_type: 'bearer', expires_in: 3600, expires_at: expiresAt, refresh_token: refresh, user };
}
const now = () => Math.floor(Date.now() / 1000);

// auth-js prints every refusal it meets while emitting INITIAL_SESSION
// (`_emitInitialSession`: `console.error(err)`): that is the "Invalid Refresh
// Token" line production logs on /middleware. Counted here, not printed.
let refusalsLogged = 0;
const consoleError = console.error;
console.error = (...a) => { if (a[0]?.__isAuthError) refusalsLogged++; else consoleError(...a); };

// ── The network, and nothing else: what GoTrue answers.
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
let answers = {};
let calls = [];
globalThis.fetch = async (url, init) => {
  const u = new URL(String(url));
  const key = `${init?.method ?? 'GET'} ${u.pathname}${u.search}`;
  calls.push(key);
  const answer = answers[key] ?? answers[`${init?.method ?? 'GET'} ${u.pathname}`];
  return answer ? answer() : json({ message: `unexpected call ${key}` }, 500);
};
// GoTrue's own refusals, as production sends them.
const DEAD_REFRESH = () => json({ code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token: Refresh Token Not Found' }, 400);
const SESSION_GONE = () => json({ code: 403, error_code: 'session_not_found', msg: 'Session from session_id claim in JWT does not exist' }, 403);

const { NextRequest } = await import('next/server.js');
const { middleware } = await load('src/middleware.ts');
const ssr = await import('@supabase/ssr');

const ORIGIN = 'https://tryknowflow.com';
const COOKIE_NAME = `sb-${REF}-auth-token`;
const WEB = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1';
const APP2 = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KnowFlowApp/2';

const cookieName = (sc) => sc.slice(0, sc.indexOf('='));
const cookieValue = (sc) => sc.slice(sc.indexOf('=') + 1, sc.indexOf(';') > -1 ? sc.indexOf(';') : undefined);
// The attributes, normalised: lower-case, sorted, without `Expires` (a clock reading).
const attrs = (sc) => sc.split(';').slice(1).map((a) => a.trim().toLowerCase()).filter((a) => a && !a.startsWith('expires=')).sort().join('; ');
const authCookies = (res) => res.headers.getSetCookie().filter((c) => cookieName(c).startsWith(COOKIE_NAME));
const jar = (s) => ssr.createChunks(COOKIE_NAME, 'base64-' + Buffer.from(JSON.stringify(s)).toString('base64url'));

async function ask(path, ua, sent, answer) {
  answers = answer;
  calls = [];
  const headers = { 'user-agent': ua, accept: 'text/html', 'sec-fetch-dest': 'document' };
  if (sent.length) headers.cookie = sent.map((c) => `${c.name}=${c.value}`).join('; ');
  const res = await middleware(new NextRequest(`${ORIGIN}${path}`, { headers }));
  const loc = res.headers.get('location');
  return { res, status: res.status, to: loc ? new URL(loc).pathname + new URL(loc).search : null, auth: authCookies(res), calls: [...calls] };
}

const DEAD_ATTRS = 'max-age=0; path=/; samesite=lax; secure';
let showed = false;

// ── 1. and 2. A dead session on the dashboard: the redirect clears it.
const CASES = [
  ['a dead refresh token, web', '/en/dashboard', WEB, () => jar(session(now() - 60)), { 'POST /auth/v1/token?grant_type=refresh_token': DEAD_REFRESH }, '/en/login', 'POST /auth/v1/token'],
  ['a dead refresh token, the app (shell 2), Arabic', '/ar/dashboard', APP2, () => jar(session(now() - 60)), { 'POST /auth/v1/token?grant_type=refresh_token': DEAD_REFRESH }, '/ar/login', 'POST /auth/v1/token'],
  ['a session GoTrue no longer knows', '/en/dashboard/settings', WEB, () => jar(session(now() + 3600)), { 'GET /auth/v1/user': SESSION_GONE }, '/en/login', 'GET /auth/v1/user'],
];
for (const [why, path, ua, makeJar, answer, want, gotrue] of CASES) {
  const sent = makeJar();
  check(sent.length === 2, `${why}: the fixture session is in two chunks (${sent.length})`);
  const r = await ask(path, ua, sent, answer);
  const locale = want.slice(1, 3);
  // The control: the same cookies on a page that is not redirected. The
  // middleware returns the response `setAll` wrote to (or a rewrite that
  // copies its cookies), so this is what the library itself sends.
  const control = await ask(`/${locale}/login`, ua, sent, answer);
  check(r.calls.some((c) => c.startsWith(gotrue)), `${why}: GoTrue was asked (${r.calls})`);
  check(r.status === 307 && r.to === want, `${why}: ${path} -> ${r.status} ${r.to}, want 307 ${want} (unchanged)`);
  check(control.status === 200 && control.auth.length === sent.length, `${why}: the control ${locale}/login clears ${control.auth.length} of ${sent.length} chunks`);
  for (const { name } of sent) {
    const got = r.auth.find((c) => cookieName(c) === name);
    const ref = control.auth.find((c) => cookieName(c) === name);
    check(!!got, `${why}: the redirect carries no Set-Cookie for ${name} (the dead session stays in the browser)`);
    if (!got) continue;
    check(cookieValue(got) === '', `${why}: ${name} is not emptied on the redirect (${cookieValue(got).slice(0, 20)}...)`);
    check(attrs(got) === DEAD_ATTRS, `${why}: ${name} on the redirect has [${attrs(got)}], want [${DEAD_ATTRS}]`);
    check(!!ref && attrs(got) === attrs(ref), `${why}: ${name} on the redirect [${attrs(got)}] differs from the same read on ${locale}/login [${ref && attrs(ref)}]`);
  }
  check(r.auth.length === sent.length, `${why}: the redirect has ${r.auth.length} auth Set-Cookie, want ${sent.length}`);
  check(r.res.headers.getSetCookie().some((c) => c.startsWith(`kf-locale=${locale};`)), `${why}: kf-locale is still written on the redirect (unchanged)`);
  if (!showed) { console.error(`${why}: ${r.status} ${r.to}; GoTrue ${JSON.stringify(r.calls)}; auth Set-Cookie: ${r.auth.map((c) => `${cookieName(c)}=[${attrs(c)}]`).join(', ') || 'none'}`); showed = true; }
}

// ── 3. A refresh that succeeded, then GET /user failed: the rotated session rides along.
{
  const sent = jar(session(now() - 60, 'rt-spent-1234'));
  const r = await ask('/en/dashboard', WEB, sent, {
    'POST /auth/v1/token?grant_type=refresh_token': () => json(session(now() + 3600, 'rt-rotated-5678')),
    'GET /auth/v1/user': () => json({ code: 500, error_code: 'unexpected_failure', msg: 'Internal Server Error' }, 500),
  });
  check(r.status === 307 && r.to === '/en/login', `rotated: ${r.status} ${r.to}, want 307 /en/login (unchanged: no user, so login)`);
  const value = r.auth.filter((c) => cookieValue(c) !== '').sort().map(cookieValue).join('');
  let stored = null;
  try { stored = JSON.parse(Buffer.from(value.replace(/^base64-/, ''), 'base64url').toString()); } catch { /* checked below */ }
  check(stored?.refresh_token === 'rt-rotated-5678', `rotated: the redirect does not carry the rotated session (refresh token ${stored?.refresh_token ?? 'none'}); the browser keeps the spent one`);
}

// ── 4. Unchanged.
{
  const r = await ask('/en/dashboard/settings?tab=account', WEB, [], {});
  check(r.status === 307 && r.to === '/en/login?tab=account', `fresh visitor: ${r.status} ${r.to}, want 307 /en/login?tab=account (unchanged)`);
  check(r.auth.length === 0 && r.calls.length === 0, `fresh visitor: no auth cookie and no GoTrue call (${r.auth.length}, ${r.calls})`);
}
{
  const s = session(now() + 3600);
  const r = await ask('/en/dashboard', WEB, jar(s), { 'GET /auth/v1/user': () => json(s.user) });
  check(r.status === 200 && r.to === null, `signed in: ${r.status} ${r.to}, want 200 served (unchanged)`);
  check(r.auth.length === 0, `signed in: ${r.auth.length} auth Set-Cookie, want none`);
}
{
  const code = readFileSync(resolvePath(ROOT, 'src/middleware.ts'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const read = code.indexOf('await updateSession(');
  check(read > 0, 'src/middleware.ts: the session read is found');
  check(!/NextResponse\.redirect\(/.test(code.slice(read)), 'src/middleware.ts: a redirect after the session read would drop the cookies it writes');
}

console.log(`auth-js logged ${refusalsLogged} GoTrue refusal(s) on the way (expected: the dead sessions above).`);
if (failures.length === 0) {
  console.log(`PASS: ${passed} checks. A signed-out dashboard request goes to the same login page and carries the cookies the session read wrote.`);
  process.exit(0);
}
console.log(`FAIL: ${failures.length} problem(s), ${passed} passed`);
for (const f of failures) console.log('  ! ' + f);
process.exit(1);
