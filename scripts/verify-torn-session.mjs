/**
 * Executable proof for the 2026-12-16 production failure: a new Google student
 * agreed to the AI sheet, pressed the sample button, and `POST /api/sample`
 * printed his whole session into the logs:
 * `TypeError: Cannot create property 'user' on string '<session JSON>'`.
 *
 * What is REAL here: `POST` of src/app/api/sample/route.ts, `createClient` of
 * src/lib/supabase/server.ts, `@supabase/ssr`, `auth-js`, the consent writer
 * and the log guard. Stubbed: `next/headers` (a cookie jar), `next/server`'s
 * NextResponse, and `fetch` (GoTrue's and PostgREST's answers). Every account,
 * token and address below is invented.
 *
 *  (a) THE PRECONDITION: a Google session is two cookies; an email one is one.
 *  (b) THE CONSENT WRITE touches no session cookie. On main it rewrites both.
 *  (c) A TORN SESSION (the new `.0` with the old `.1`) sent to /api/sample:
 *      a 401, with no token, email or session in any log line, and no cookie
 *      cleared. On main: the leak, and the student signed out. Where the
 *      cookies split depends on the account's lengths, and a split inside a
 *      long string still parses, so 60 name lengths are tried.
 *  (d) The same request with the cookies the consent write leaves behind
 *      passes the session and the permission and answers 200.
 *  (e) THE LOG GUARD: an auth error carrying a session, a nested error, a
 *      JWT, a Google token, a cookie, a one-time link and an email come out
 *      redacted on every console level; ordinary lines come out untouched.
 *  (f) The three server modules that create a session client install it, and
 *      no component saves the permission with `auth.updateUser`.
 *
 * Tier 0: no network, no credential, no database, no app.
 *
 * Usage: node --experimental-strip-types scripts/verify-torn-session.mjs
 */
import { registerHooks, createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, resolve as resolvePath } from 'node:path';
import { existsSync, readFileSync } from 'node:fs';
import { inspect } from 'node:util';
import { installTsxHooks } from './lib/tsx-hooks.mjs';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
const REF = 'abcdefghijklmnopqrst';
const BASE = `https://${REF}.supabase.co`;
const KEY = `sb-${REF}-auth-token`;
process.env.NEXT_PUBLIC_SUPABASE_URL = BASE;
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key-for-the-proof-only';

const out = (s) => process.stdout.write(s + '\n');
const failures = [];
const check = (label, ok, detail = '') => {
  out(`${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `  (${detail})` : ''}`);
  if (!ok) failures.push(label);
};

// Captured BEFORE the app's modules load, so it sees what would reach the log.
let logged = [];
const LEVELS = ['error', 'warn', 'log', 'info', 'debug'];
for (const l of LEVELS) console[l] = (...args) => { logged.push(args); };
const logText = () => logged.flat().map((a) => (typeof a === 'string' ? a : inspect(a, { depth: 8 }))).join('\n');

// `import x from '….json'` (src/lib/sample-file-data.ts), which Next bundles.
registerHooks({
  load(url, ctx, next) {
    if (url.startsWith('file:') && url.endsWith('.json')) {
      return { format: 'module', shortCircuit: true, source: `export default ${readFileSync(fileURLToPath(url), 'utf8')};` };
    }
    return next(url, ctx);
  },
});
const jar = { cookies: new Map(), set: [] };
globalThis.__tornJar = jar;
installTsxHooks(ROOT, {
  'next/headers': `export async function cookies() { const j = globalThis.__tornJar; return { getAll: () => [...j.cookies].map(([name, value]) => ({ name, value })), get: (n) => (j.cookies.has(n) ? { name: n, value: j.cookies.get(n) } : undefined), set: (n, v) => { j.set.push([n, v]); } }; }
export async function headers() { return new Headers(); }`,
  'next/server': `export const NextResponse = { json(body, init) { return new Response(JSON.stringify(body), { status: (init && init.status) || 200, headers: { 'content-type': 'application/json' } }); } };
export function after() {}`,
});

// ── Invented accounts.
const ssr = createRequire(import.meta.url)('@supabase/ssr');
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const uid = '9f1c2a3b-4d5e-4f60-8a71-2b3c4d5e6f70';
const t = '2026-01-02T03:04:05.678901Z';
const EMAIL = 'invented.student@example.com';
const REFRESH = 'rtfixture4k2j';
const PROVIDER = 'ya29.' + 'a0AfB_byC1d2E3f4G5h6'.repeat(11);
const pic = 'https://lh3.googleusercontent.com/a/ACg8ocJx7Kq2Lm9Np4Rs6Tu1Vw3Xy5Za8Bc0De2Fg4Hi6Jk=s96-c';
let NAME = 'Invented Student';
function userOf(google, consent) {
  const meta = google
    ? { avatar_url: pic, email: EMAIL, email_verified: true, full_name: NAME, iss: 'https://accounts.google.com', name: NAME, phone_verified: false, picture: pic, provider_id: '102938475610293847561', sub: '102938475610293847561' }
    : { email: EMAIL, email_verified: true, full_name: NAME, locale: 'ar', phone_verified: false, sub: uid };
  const p = google ? 'google' : 'email';
  return { id: uid, aud: 'authenticated', role: 'authenticated', email: EMAIL, email_confirmed_at: t, phone: '', confirmed_at: t, last_sign_in_at: t, app_metadata: { provider: p, providers: [p] }, user_metadata: { ...(consent ? { ai_consent: { at: '2026-01-02T03:05:06.789Z', version: 1 } } : {}), ...meta }, identities: [{ identity_id: uid, id: meta.sub, user_id: uid, identity_data: meta, provider: p, last_sign_in_at: t, created_at: t, updated_at: t, email: EMAIL }], created_at: t, updated_at: t, is_anonymous: false };
}
function sessionOf(google) {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const u = userOf(google, false);
  const access_token = [b64({ alg: 'HS256', kid: 'kfProof1', typ: 'JWT' }), b64({ iss: `${BASE}/auth/v1`, sub: uid, aud: 'authenticated', exp, iat: exp - 3600, email: EMAIL, phone: '', app_metadata: u.app_metadata, user_metadata: u.user_metadata, role: 'authenticated', aal: 'aal1', amr: [{ method: 'oauth', timestamp: exp - 3600 }], session_id: uid, is_anonymous: false }), 'Zk3'.repeat(14) + 'x'].join('.');
  return { access_token, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: REFRESH, user: u, ...(google ? { provider_token: PROVIDER } : {}) };
}
const cookiesOf = (s) => new Map(ssr.createChunks(KEY, 'base64-' + b64(s)).map((c) => [c.name, c.value]));
const LEAKS = [/eyJ[A-Za-z0-9_-]{8,}/, /ya29\./, new RegExp(REFRESH), /[\w.+-]+@example\.com/, /Invented Student/, /base64-[A-Za-z0-9_-]{16,}/];
const leaksIn = (text) => LEAKS.filter((r) => r.test(text)).map(String);

// ── The network: GoTrue's user, and one sample the student already has.
let puts = [];
let consented = false;
const answer = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
globalThis.fetch = async (url, init) => {
  const u = new URL(String(url));
  const method = init?.method ?? 'GET';
  if (u.pathname === '/auth/v1/user' && method === 'PUT') { puts.push(JSON.parse(init.body)); consented = true; return answer(userOf(true, true)); }
  if (u.pathname === '/auth/v1/user') return answer(userOf(true, consented));
  if (u.pathname === '/rest/v1/documents') return answer([{ kb_id: '0b1c2d3e-4f50-4617-8293-a4b5c6d7e8f9' }]);
  return answer({ message: `unexpected ${method} ${u.pathname}` }, 500);
};

const load = (p) => import(pathToFileURL(resolvePath(ROOT, p)).href);
const { POST } = await load('src/app/api/sample/route.ts');
const { aiConsentGrant } = await load('src/lib/ai-consent.ts');

// The browser's own session store over a jar, recording every cookie write in order.
function browser(cookies) {
  const writes = [];
  const client = ssr.createBrowserClient(BASE, 'anon-key-for-the-proof-only', {
    isSingleton: false,
    auth: { autoRefreshToken: false },
    cookies: {
      getAll: () => [...cookies].map(([name, value]) => ({ name, value })),
      setAll: (list) => { for (const { name, value } of list) { writes.push([name, value]); if (value) cookies.set(name, value); else cookies.delete(name); } },
    },
  });
  return { client, writes };
}
async function pressSample(cookies) {
  jar.cookies = cookies; jar.set = []; logged = [];
  const res = await POST(new Request('https://tryknowflow.com/api/sample', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ locale: 'ar' }) }));
  return { status: res.status, body: await res.json(), cleared: jar.set.filter(([, v]) => v === '').length, text: logText() };
}

// (a)
const before = cookiesOf(sessionOf(true));
check('(a) a Google session is two cookies, an email session one', before.size === 2 && cookiesOf(sessionOf(false)).size === 1, `${before.size} and ${cookiesOf(sessionOf(false)).size}`);

// (b) The permission, saved as the sheet saves it. On main that is auth.updateUser.
const grant = aiConsentGrant(new Date('2026-01-02T03:05:06.789Z'));
const after = new Map(before);
{
  const { client, writes } = browser(after);
  const saver = existsSync(resolvePath(ROOT, 'src/lib/ai-consent-save.ts')) ? (await load('src/lib/ai-consent-save.ts')).saveConsentToAccount : null;
  const ok = saver ? await saver(client, grant) : !(await client.auth.updateUser({ data: grant })).error;
  check('(b) the permission reaches the auth server', ok && puts.length === 1 && puts[0].data?.ai_consent?.version === 1, `${puts.length} PUT /auth/v1/user`);
  check('(b) saving it writes no session cookie', writes.length === 0, `${writes.length} cookie writes: ${writes.map(([n]) => n.slice(KEY.length)).join(' ')}`);
}

// (c) The torn pair: what auth.updateUser's rewrite leaves between its two writes.
{
  const seen = { tried: 0, broken: 0, not401: 0, leaked: 0, cleared: 0 };
  const isJson = (c) => { try { JSON.parse(Buffer.from([...c.values()].join('').slice('base64-'.length), 'base64url').toString('utf8')); return true; } catch { return false; } };
  for (let extra = 0; extra < 60; extra++) {
    NAME = 'Invented Student' + 'n'.repeat(extra);
    const start = cookiesOf(sessionOf(true));
    const { client, writes } = browser(new Map(start));
    await client.auth.updateUser({ data: grant });
    if (start.size !== 2 || writes.length !== 2) continue;
    seen.tried++;
    const torn = new Map(start);
    torn.set(...writes[0]);
    if (isJson(torn)) continue;
    seen.broken++;
    const r = await pressSample(torn);
    if (r.status !== 401) seen.not401++;
    if (leaksIn(r.text).length > 0) seen.leaked++;
    if (r.cleared > 0) seen.cleared++;
  }
  NAME = 'Invented Student';
  check('(c) the new .0 with the old .1 is broken JSON for some accounts', seen.broken > 0, `${seen.broken} of ${seen.tried} name lengths`);
  check('(c) /api/sample answers 401 to each, not a crash', seen.not401 === 0, `${seen.not401} other answers`);
  check('(c) no token, email, name or session in the logs', seen.leaked === 0, `${seen.leaked} of ${seen.broken} leaked`);
  check('(c) the student is not signed out: no session cookie cleared', seen.cleared === 0, `${seen.cleared} of ${seen.broken} cleared`);
}

// (d)
{
  const r = await pressSample(after);
  check('(d) the sample button works right after the permission', r.status === 200 && r.body.success === true, `status ${r.status} ${r.body.code ?? ''}`);
}

// (e) The guard, through the console the routes use.
{
  const s = sessionOf(true);
  const json = JSON.stringify(s);
  const nested = new Error('wrapped'); nested.cause = new TypeError(`bad ${json}`);
  const fields = Object.assign(new Error('request failed'), { config: { headers: { Authorization: `Bearer ${s.access_token}` } } });
  const cases = {
    'the production TypeError': [new TypeError(`Cannot create property 'user' on string '${json}'`)],
    'a session cut short': [`'${json.slice(0, 900)}`],
    'a session inside a JSON string': [JSON.stringify({ detail: json })],
    'a nested { error }': ['read failed', { kind: 'ask', error: new Error(`user ${EMAIL} refused ${s.access_token}`) }],
    'an error cause': [nested],
    'an error field': [fields],
    'a session object': [{ session: s }],
    'a cookie': [`cookie ${KEY}=${[...before.values()][0]}`],
    'a Google token': [PROVIDER],
  };
  for (const [label, args] of Object.entries(cases)) {
    const bad = LEVELS.filter((l) => { logged = []; console[l]('tag:', ...args); return leaksIn(logText()).length > 0 || !logText().includes('tag:'); });
    check(`(e) ${label} is redacted on every console level`, bad.length === 0, bad.join(','));
  }
  logged = [];
  console.error('[auth]', 'GET /api/auth/callback?token_hash=pkce_0a1b2c3d4e&type=signup');
  check('(e) a one-time link token is redacted', !logText().includes('pkce_0a1b2c3d4e') && logText().includes('type=signup'));
  logged = [];
  console.error('Sample: unexpected failure:', new TypeError(`Cannot create property 'user' on string '${json}'`));
  check('(e) the tag, the error name and the start of its message stay readable', /Sample: unexpected failure:/.test(logText()) && /TypeError: Cannot create property 'user' on string/.test(logText()));
  const usage = JSON.stringify({ tag: 'kf-usage', user_id: uid, input_tokens: 16945, output_tokens: 1841, usd: 0.002615 });
  const plain = new Error('connect ECONNREFUSED 127.0.0.1:5432');
  const obj = { kind: 'summary', error: { code: '42501', message: 'permission denied for table quizzes' } };
  logged = [];
  console.log(usage); console.error('x', plain, obj);
  check('(e) ordinary lines pass untouched', logged[0][0] === usage && logged[1][1] === plain && logged[1][2] === obj);
}

// (f)
{
  for (const f of ['server', 'middleware', 'route']) {
    check(`(f) src/lib/supabase/${f}.ts installs the log guard`, /^installLogGuard\(\);$/m.test(readFileSync(resolvePath(ROOT, `src/lib/supabase/${f}.ts`), 'utf8').replace(/\r/g, '')));
  }
  const sheet = readFileSync(resolvePath(ROOT, 'src/components/ai-consent/AiConsentProvider.tsx'), 'utf8');
  // Commercial gap, step 3: the sheet calls saveConsent (the same cookie-safe
  // PUT, which also says why it failed); saveConsentToAccount is its boolean face.
  const save = readFileSync(resolvePath(ROOT, 'src/lib/ai-consent-save.ts'), 'utf8');
  check('(f) the sheet saves through saveConsent, the cookie-safe PUT (saveConsentToAccount is its boolean face)', /saveConsent\(createClient\(\), data\)/.test(sheet) && !/\.updateUser\(/.test(sheet) && !/\.updateUser\(/.test(save) && /return \(await saveConsent\(supabase, data\)\) === 'ok';/.test(save) && /method: 'PUT'/.test(save));
}

if (failures.length === 0) {
  out('PASS: a torn session leaks nothing, signs nobody out, and the permission no longer tears one.');
  process.exit(0);
}
out(`FAIL: ${failures.length} problem(s)`);
for (const f of failures) out('  ! ' + f);
process.exit(1);
