/**
 * Executable proof for sign-up with Supabase's "Confirm email" ON and OFF, one
 * build for both, and for the lock-out of whoever signed up first with a
 * student's address (src/lib/auth/claim-account.ts).
 *
 * THE REAL THINGS: Supabase's auth server at production's version (v2.200.0),
 * once with the setting ON and once OFF, on one throwaway Postgres;
 * @supabase/supabase-js and @supabase/ssr; `GET` of api/auth/callback;
 * `claimOnDashboard`, which the dashboard layout calls; `signupOutcome`, which
 * the sign-up page calls. STAND-INS: a mail server that keeps the mails, and a
 * generic OAuth provider in Google's place (the auth server links every
 * provider through the same code). Everything is on 127.0.0.1, every address
 * is invented, no mail leaves the machine.
 *
 *   KF_SIGNUP_PLANT=<name> breaks one rule in memory (PLANTS below); the run
 *   must then fail. `--plants` runs each of them and checks that it does.
 *
 * KF_SIGNUP_HOOK=1 runs all of it again with the human check on (the "Before
 * User Created" hook of 20261229_signup_pass.sql), each sign-up of the form
 * getting its pass first, as our route gives it: nothing above may change.
 *
 * Requires Docker on Linux (host networking).
 * Usage: node --experimental-strip-types scripts/verify-signup-confirm.mjs [--plants]
 */
import { createHmac, createSign, generateKeyPairSync, randomBytes } from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import { availableParallelism } from 'node:os';
import { dirname, resolve as resolvePath } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { installTsxHooks } from './lib/tsx-hooks.mjs';
import { pullPinned } from './lib/pinned-image.mjs';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
const SELF = fileURLToPath(import.meta.url);
const CLAIM = 'src/lib/auth/claim-account.ts';
const LAYOUT = 'src/app/[locale]/dashboard/layout.tsx';
const PLANTS = {
  'no-guard': [CLAIM, `return mayNeedClaim(user) && sessionMethods(accessToken).includes('oauth');`, 'return false;'],
  'any-session': [CLAIM, `return mayNeedClaim(user) && sessionMethods(accessToken).includes('oauth');`, 'return mayNeedClaim(user);'],
  'forgeable-proof': [CLAIM, `mailIdentity(user)?.identity_data?.email_verified !== true`, `user.user_metadata?.email_verified !== true`],
  'forgeable-mark': [CLAIM, `!!user.app_metadata?.[CLAIMED_KEY]`, `!!user.user_metadata?.[CLAIMED_KEY]`],
  'no-mark': [CLAIM, `const mark = { app_metadata: { [CLAIMED_KEY]: new Date().toISOString() } };`, 'const mark = {};'],
  'factors-kept': [CLAIM, `for (const f of data?.factors ?? [])`, 'for (const f of [])'],
  'reset-blocked': [CLAIM, `return (user.factors?.length ?? 0) > 0 || isTampered(user) || (!settled(user) && !!mailIdentity(user) && unproven(user));`, 'return false;'],
  'reset-plain': [CLAIM, ` || (!settled(user) && !!mailIdentity(user) && unproven(user))`, ''],
  'no-fallback': [CLAIM, `      kept = false;\n`, `      return error;\n`],
  'tampered-kept': [CLAIM, `  if (!user || settled(user) || !mailIdentity(user)) return false;\n  const own`, `  return false;\n  const own`],
  'moved-address': [CLAIM, `(unproven(user) || bornConfirmed(user))`, 'unproven(user)'],
  'one-pass': [CLAIM, `  error = await pass();\n`, ''],
  'deletes-older': [CLAIM, `bornConfirmed(user) && (await`, `(await`],
  'honest-older': [CLAIM, `(unproven(user) || bornConfirmed(user))`, 'true'],
  'change-pending': [CLAIM, `{ email: before.email }`, '{}'],
  'layout-unwired': [LAYOUT, `const claim = await claimOnDashboard(user);`, `const claim = null as Awaited<ReturnType<typeof claimOnDashboard>>;`],
  'consent-kept': [CLAIM, `{ password: randomPassword(), data: AI_CONSENT_WITHDRAWN }`, '{ password: randomPassword() }'],
  'false-mail': ['src/lib/auth/signup-outcome.ts', `return 'accountExists';`, `return 'check-inbox';`],
};

const HOOK = process.env.KF_SIGNUP_HOOK === '1';
const BASE = Number(process.env.KF_SIGNUP_PORT ?? 4310);

if (process.argv.includes('--plants')) {
  // Up to eight at a time, each on its own ports and containers: they mostly wait.
  const queue = Object.keys(PLANTS).map((name, i) => [name, 4400 + i * 20]);
  const bad = [];
  await Promise.all(Array.from({ length: Math.min(8, availableParallelism() * 2) }, async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      const [name, port] = job;
      const out = await new Promise((done) => {
        const p = spawn(process.execPath, ['--experimental-strip-types', SELF], { env: { ...process.env, KF_SIGNUP_PLANT: name, KF_SIGNUP_PORT: String(port) } });
        let text = '';
        p.stdout.on('data', (d) => (text += d));
        p.stderr.on('data', (d) => (text += d));
        p.on('close', (code) => done({ code, text }));
      });
      const fails = out.text.split('\n').filter((l) => l.startsWith('FAIL '));
      // Red for its reason: a check failed. A crash or a server that never started is not proof.
      const ok = out.code === 1 && fails.length > 0 && /^\d+ passed, \d+ failed/m.test(out.text);
      console.log(`${ok ? 'ok  ' : 'BAD '} plant ${name}: ${fails.length} check(s) failed${fails[0] ? `, first: ${fails[0].slice(5, 150)}` : `\n${out.text.slice(-800)}`}`);
      if (!ok) bad.push(name);
    }
  }));
  if (bad.length) { console.log(`FAIL: not caught: ${bad.join(', ')}`); process.exit(1); }
  console.log(`PASS: all ${Object.keys(PLANTS).length} planted faults are caught.`);
  process.exit(0);
}

const PLANT = process.env.KF_SIGNUP_PLANT ?? '';
let planted = (file, text) => text;
if (PLANT) {
  const [file, from, to] = PLANTS[PLANT] ?? [];
  if (!file) throw new Error(`unknown plant ${PLANT}`);
  const url = pathToFileURL(resolvePath(ROOT, file)).href;
  const text = readFileSync(resolvePath(ROOT, file), 'utf8').replace(/\r\n/g, '\n');
  planted = (f, t) => (f === file ? t.replace(from, () => to) : t);
  if (text.split(from).length !== 2) throw new Error(`plant ${PLANT}: its text is not in ${file} exactly once`);
  registerHooks({ load: (u, ctx, next) => (u === url ? { format: 'module-typescript', source: text.replace(from, () => to), shortCircuit: true } : next(u, ctx)) });
}
installTsxHooks(ROOT, {
  'next/server': `export * from 'next/server.js';`,
  'next/headers': `export async function cookies() { const jar = globalThis.__kfJar; return { getAll: () => [...jar].map(([name, value]) => ({ name, value })), set: (name, value) => { if (value) jar.set(name, value); else jar.delete(name); } }; }`,
});

const failures = [];
let passed = 0;
const check = (ok, msg) => { if (ok) { passed++; console.log(`ok   ${msg}`); } else { failures.push(msg); console.log(`FAIL ${msg}`); } };
const quietLog = console.log;

// --- the stack ---------------------------------------------------------------
const PG_IMAGE = 'postgres:16.15-alpine@sha256:721873c34ceb9f8d8fc265984940dc982404c105f19ad51be9fdc5970a6080ea';
const AUTH_IMAGE = 'supabase/gotrue:v2.200.0@sha256:d802683e59043f37d2e08be01cdbdc496f0003d971b0baff6963060180cc601e';
const P = { pg: BASE, on: BASE + 1, off: BASE + 2, strict: BASE + 3, idp: BASE + 4, smtp: BASE + 5, api: BASE + 6, loose: BASE + 7 };
const APP = 'http://127.0.0.1:3000';
process.env.SITE_ORIGIN = APP; // the callback answers at the configured address (src/lib/site-origin.ts)
const NAME = (n) => `kf-signup-verify-${BASE}-${n}`;
const docker = (...a) => execFileSync('docker', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const teardown = () => { for (const n of ['pg', 'on', 'off', 'strict', 'loose']) try { docker('rm', '-f', NAME(n)); } catch { /* not there */ } };
process.on('exit', teardown);
const until = async (label, probe) => {
  for (let i = 0; i < 150; i++) { try { if (await probe()) return; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 200)); }
  throw new Error(`${label} did not start`);
};

const mails = [];
const smtp = net.createServer((s) => {
  let inData = false; let buf = ''; let to = ''; let body = '';
  const say = (l) => s.write(`${l}\r\n`);
  s.on('error', () => {});
  say('220 local');
  s.on('data', (d) => {
    buf += d;
    for (let i = buf.indexOf('\r\n'); i >= 0; i = buf.indexOf('\r\n')) {
      const l = buf.slice(0, i); buf = buf.slice(i + 2);
      if (inData) { if (l === '.') { inData = false; mails.push({ to, body }); say('250 ok'); } else body += `${l}\n`; continue; }
      if (/^RCPT/i.test(l)) to = l.match(/<(.*?)>/)[1];
      if (/^DATA/i.test(l)) { inData = true; body = ''; say('354 go'); } else if (/^QUIT/i.test(l)) { say('221 bye'); s.end(); } else say('250 ok');
    }
  });
});
// The provider: the "code" is the address the person proved to it. It also signs identity tokens, as Google and Apple do.
const signing = generateKeyPairSync('rsa', { modulusLength: 2048 });
const idToken = (email) => {
  const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const body = `${enc({ alg: 'RS256', kid: 'k', typ: 'JWT' })}.${enc({ iss: `http://127.0.0.1:${P.idp}`, aud: 'a', sub: `idp-${email}`, email, email_verified: true, iat: now, exp: now + 600 })}`;
  return `${body}.${createSign('RSA-SHA256').update(body).sign(signing.privateKey).toString('base64url')}`;
};
const idp = http.createServer((q, r) => {
  let b = '';
  q.on('data', (d) => (b += d)).on('end', () => {
    r.setHeader('content-type', 'application/json');
    const me = `http://127.0.0.1:${P.idp}`;
    if (q.url.includes('/.well-known/')) return r.end(JSON.stringify({ issuer: me, authorization_endpoint: `${me}/a`, token_endpoint: `${me}/t`, jwks_uri: `${me}/jwks`, id_token_signing_alg_values_supported: ['RS256'] }));
    if (q.url.endsWith('/jwks')) return r.end(JSON.stringify({ keys: [{ ...signing.publicKey.export({ format: 'jwk' }), kid: 'k', alg: 'RS256', use: 'sig' }] }));
    if (q.url.endsWith('/token')) return r.end(JSON.stringify({ access_token: new URLSearchParams(b).get('code'), token_type: 'bearer', expires_in: 3600 }));
    const email = (q.headers.authorization ?? '').replace(/^bearer /i, '');
    r.end(JSON.stringify({ sub: `idp-${email}`, email, email_verified: true, name: 'Student' }));
  });
});
// The project's address: /auth/v1 goes to the server whose setting is under test.
let mode = 'on';
// What the app's account deletion asks outside /auth/v1 is answered as for an account with no file and no plan.
let afterPut = null;
const api = http.createServer((q, r) => {
  if (!q.url.startsWith('/auth/v1')) { q.resume(); r.writeHead(200, { 'content-type': 'application/json', 'content-range': '*/0' }); return r.end('[]'); }
  const late = q.method === 'PUT' && /\/user$/.test(q.url) && afterPut;
  const up = http.request({ host: '127.0.0.1', port: P[mode], path: q.url.replace(/^\/auth\/v1/, ''), method: q.method, headers: q.headers }, (a) => {
    if (late) { afterPut = null; late(); }
    r.writeHead(a.statusCode, a.headers); a.pipe(r);
  });
  up.on('error', () => { r.writeHead(502); r.end(); });
  q.pipe(up);
});

const SECRET = randomBytes(32).toString('hex');
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (role) => { const h = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ role, aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })}`; return `${h}.${createHmac('sha256', SECRET).update(h).digest('base64url')}`; };
const env = (port, x) => Object.entries({
  GOTRUE_API_HOST: '127.0.0.1', PORT: port, GOTRUE_API_PORT: port, GOTRUE_DB_DRIVER: 'postgres',
  GOTRUE_DB_DATABASE_URL: `postgres://supabase_auth_admin:x@127.0.0.1:${P.pg}/postgres?sslmode=disable`,
  GOTRUE_SITE_URL: APP, GOTRUE_URI_ALLOW_LIST: `${APP}/**`, API_EXTERNAL_URL: `http://127.0.0.1:${port}`,
  GOTRUE_JWT_SECRET: SECRET, GOTRUE_JWT_AUD: 'authenticated', GOTRUE_JWT_ADMIN_ROLES: 'service_role', GOTRUE_JWT_DEFAULT_GROUP_NAME: 'authenticated', GOTRUE_JWT_EXP: 3600,
  GOTRUE_EXTERNAL_EMAIL_ENABLED: true, GOTRUE_SMTP_HOST: '127.0.0.1', GOTRUE_SMTP_PORT: P.smtp, GOTRUE_SMTP_ADMIN_EMAIL: 'lab@example.test', GOTRUE_SMTP_MAX_FREQUENCY: '1s', GOTRUE_RATE_LIMIT_EMAIL_SENT: 1000,
  GOTRUE_EXTERNAL_KEYCLOAK_ENABLED: true, GOTRUE_EXTERNAL_KEYCLOAK_CLIENT_ID: 'a', GOTRUE_EXTERNAL_KEYCLOAK_SECRET: 'b', GOTRUE_EXTERNAL_KEYCLOAK_URL: `http://127.0.0.1:${P.idp}`, GOTRUE_EXTERNAL_KEYCLOAK_REDIRECT_URI: `http://127.0.0.1:${port}/callback`,
  ...(HOOK ? { GOTRUE_HOOK_BEFORE_USER_CREATED_ENABLED: true, GOTRUE_HOOK_BEFORE_USER_CREATED_URI: 'pg-functions://postgres/public/kf_signup_pass_hook' } : {}),
  GOTRUE_LOG_LEVEL: 'error', ...x,
}).flatMap(([k, v]) => ['-e', `${k}=${v}`]);

teardown();
const pgImage = pullPinned(PG_IMAGE);
const authImage = pullPinned(AUTH_IMAGE);
smtp.listen(P.smtp, '127.0.0.1'); idp.listen(P.idp, '127.0.0.1'); api.listen(P.api, '127.0.0.1');
docker('run', '-d', '--name', NAME('pg'), '--network', 'host', '-e', 'POSTGRES_HOST_AUTH_METHOD=trust', pgImage, '-p', String(P.pg), '-c', 'fsync=off');
const psql = (sql) => docker('exec', NAME('pg'), 'psql', '-h', '127.0.0.1', '-p', String(P.pg), '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-tAc', sql);
await until('postgres', () => psql('select 1') === '1');
psql(`create role supabase_auth_admin superuser login password 'x'; create role anon; create role authenticated; create role service_role; create schema auth authorization supabase_auth_admin; alter role supabase_auth_admin set search_path = auth;`);
docker('run', '--rm', '--network', 'host', ...env(P.on, { GOTRUE_MAILER_AUTOCONFIRM: false }), authImage, 'auth', 'migrate');
if (HOOK) psql(readFileSync(resolvePath(ROOT, 'supabase/migrations/20261229_signup_pass.sql'), 'utf8'));
const OFF = { GOTRUE_MAILER_AUTOCONFIRM: true, GOTRUE_MAILER_SECURE_EMAIL_CHANGE_ENABLED: false };
for (const [n, x] of [['on', { GOTRUE_MAILER_AUTOCONFIRM: false }], ['off', OFF],
  // As "off", with "Secure email change" left ON: the setting that must go first.
  ['loose', { GOTRUE_MAILER_AUTOCONFIRM: true, GOTRUE_MAILER_SECURE_EMAIL_CHANGE_ENABLED: true }],
  // A project setting we cannot read on production: a new password needs the current one.
  ['strict', { ...OFF, GOTRUE_SECURITY_UPDATE_PASSWORD_REQUIRE_CURRENT_PASSWORD: true }]]) {
  docker('run', '-d', '--name', NAME(n), '--network', 'host', ...env(P[n], x), authImage);
}
for (const n of ['on', 'off', 'loose', 'strict']) await until(n, async () => (await fetch(`http://127.0.0.1:${P[n]}/health`)).ok);
const version = (await (await fetch(`http://127.0.0.1:${P.off}/health`)).json()).version;
check(version === 'v2.200.0', `the auth server is production's version (${version})`);
const setting = async (n) => (await (await fetch(`http://127.0.0.1:${P[n]}/settings`)).json()).mailer_autoconfirm;
check((await setting('on')) === false && (await setting('off')) === true, 'one server has "Confirm email" ON, the other OFF');

// --- the app's own code ---------------------------------------------------------
const API = `http://127.0.0.1:${P.api}`;
const SERVICE = jwt('service_role');
process.env.NEXT_PUBLIC_SUPABASE_URL = API;
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'local-only';
process.env.SUPABASE_SERVICE_ROLE_KEY = SERVICE;
process.env.PADDLE_API_KEY = 'local-only';
const load = (p) => import(pathToFileURL(resolvePath(ROOT, p)).href);
const { createClient } = await import('@supabase/supabase-js');
const { createServerClient } = await import('@supabase/ssr');
const { NextRequest } = await import('next/server.js');
const { GET } = await load('src/app/api/auth/callback/route.ts');
const { claimOnDashboard } = await load('src/lib/auth/claim-account-server.ts');
const { signupOutcome } = await load('src/lib/auth/signup-outcome.ts');
const { suggestedDomain, withDomain } = await load('src/lib/auth/email-hint.ts');
// The routes log each refusal; the expected ones would bury the results.
console.error = () => {};
console.warn = () => {};
const silent = async (f) => { console.log = () => {}; try { return await f(); } finally { console.log = quietLog; } };

const FIRST = 'First-pass-1';
const OWN = 'Students-own-2';
const person = () => createClient(API, 'local-only', { auth: { persistSession: false, autoRefreshToken: false } });
const signUp = async (email, password = FIRST, data = {}) => { if (HOOK) psql(`select public.kf_signup_pass_give('${email}', '${randomBytes(8).toString('hex')}')`); const c = person(); const a = await c.auth.signUp({ email, password, options: { data } }); return { c, a, outcome: signupOutcome(a) }; };
const canSignIn = async (email, password) => !(await person().auth.signInWithPassword({ email, password })).error;
const refreshes = async (session) => !(await person().auth.refreshSession({ refresh_token: session.refresh_token })).error;
const accepted = async (session) => !(await person().auth.getUser(session.access_token)).error;
const sent = (email) => mails.filter((m) => m.to === email).length;
const tokenOf = (email) => mails.filter((m) => m.to === email).at(-1).body.replace(/=\n/g, '').replace(/=3D/g, '=').replace(/&amp;/g, '&').match(/token=([\w-]+)/)[1];
const admin = createClient(API, SERVICE, { auth: { persistSession: false } });
const row = async (id) => (await admin.auth.admin.getUserById(id)).data.user;

/** A browser: a cookie jar, and the ssr client the pages use over it. */
const browser = () => {
  const jar = new Map();
  const client = () => createServerClient(API, 'local-only', { cookies: { getAll: () => [...jar].map(([name, value]) => ({ name, value })), setAll: (cs) => cs.forEach(({ name, value }) => (value ? jar.set(name, value) : jar.delete(name))) } });
  return { jar, client };
};
const visit = async (b, url) => {
  const res = await silent(() => GET(new NextRequest(url, { headers: { cookie: [...b.jar].map(([n, v]) => `${n}=${v}`).join('; ') } })));
  for (const c of res.cookies.getAll()) if (c.value) b.jar.set(c.name, c.value); else b.jar.delete(c.name);
  return new URL(res.headers.get('location'));
};
/** The provider's round trip, up to the address our callback is opened at. */
const provider = async (b, email) => {
  const { data } = await b.client().auth.signInWithOAuth({ provider: 'keycloak', options: { redirectTo: `${APP}/api/auth/callback`, skipBrowserRedirect: true } });
  const go = (u) => fetch(u, { redirect: 'manual' });
  const state = new URL((await go(data.url)).headers.get('location')).searchParams.get('state');
  return (await go(`${API}/auth/v1/callback?code=${encodeURIComponent(email)}&state=${encodeURIComponent(state)}`)).headers.get('location');
};
const viaCallback = async (b, email) => visit(b, await provider(b, email));
/** Sign in with Apple in the app: a session with no visit to our callback. */
const viaApp = async (b, email) => b.client().auth.exchangeCodeForSession(new URL(await provider(b, email)).searchParams.get('code'));
const dashboard = async (b) => { globalThis.__kfJar = b.jar; const { data } = await b.client().auth.getUser(); return data.user ? silent(() => claimOnDashboard(data.user)) : 'signed out'; };
const session = async (b) => (await b.client().auth.getSession()).data.session;

const totp = (secret) => {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const key = Buffer.from([...secret.replace(/=/g, '')].map((c) => A.indexOf(c).toString(2).padStart(5, '0')).join('').match(/.{8}/g).map((x) => parseInt(x, 2)));
  const t = Buffer.alloc(8); t.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const h = createHmac('sha1', key).update(t).digest();
  return String((h.readUInt32BE(h[19] & 15) & 0x7fffffff) % 1e6).padStart(6, '0');
};
const enrol = async (c) => { const f = await c.auth.mfa.enroll({ factorType: 'totp' }); return (await c.auth.mfa.challengeAndVerify({ factorId: f.data.id, code: totp(f.data.totp.secret) })).error; };

const lockedOut = async (label, email, intruder) => {
  check(!(await canSignIn(email, FIRST)), `${label}: the first person's password is refused`);
  check(!(await refreshes(intruder)), `${label}: their session cannot be renewed`);
  check(!(await accepted(intruder)), `${label}: the auth server refuses their token`);
};
const staysIn = async (label, b) => {
  const s = await session(b);
  check(!!s && (await accepted(s)) && (await refreshes(s)), `${label}: the student is signed in and their session renews`);
};

if (HOOK) for (mode of ['on', 'off']) {
  const a = await person().auth.signUp({ email: 'nopass@example.test', password: FIRST });
  check(a.error?.status === 403 && signupOutcome(a) === 'check', `the hook is on, "Confirm email" ${mode.toUpperCase()}: no pass, no account (${a.error?.status})`);
}

// --- 1. The sign-up form's answer, both settings -------------------------------------
console.log('\n1. what the sign-up page says');
{
  mode = 'on';
  let r = await signUp('on1@example.test');
  check(r.outcome === 'check-inbox' && sent('on1@example.test') === 1, 'ON, new address: "check your inbox", and one mail was sent');
  await new Promise((s) => setTimeout(s, 1100));
  r = await signUp('on1@example.test', 'Another-pass-9');
  check(r.outcome === 'check-inbox' && sent('on1@example.test') === 2, 'ON, again before confirming: "check your inbox", and a new mail was sent');
  const b = browser();
  const at = await visit(b, `${APP}/api/auth/callback?token_hash=${tokenOf('on1@example.test')}&type=signup`);
  check(at.pathname.endsWith('/dashboard'), `ON, the mail's link signs in (${at.pathname})`);
  check((await canSignIn('on1@example.test', FIRST)) && !(await canSignIn('on1@example.test', 'Another-pass-9')), 'ON: "your first password stays" is true');
  r = await signUp('on1@example.test');
  check(r.outcome === 'accountExists' && sent('on1@example.test') === 2, `ON, an address with an account: "already has an account", and no mail (${r.outcome})`);

  mode = 'off';
  r = await signUp('off1@example.test');
  check(r.outcome === 'signed-in' && sent('off1@example.test') === 0, 'OFF, new address: signed in at once, no mail');
  r = await signUp('off1@example.test', 'Another-pass-9');
  check(r.outcome === 'accountExists' && !r.a.data.session, 'OFF, an address with an account: "already has an account"');
  check((await canSignIn('off1@example.test', FIRST)) && !(await canSignIn('off1@example.test', 'Another-pass-9')), 'OFF: "your first password stays" is true');
  r = await signUp('on1@example.test');
  check(r.outcome === 'accountExists', 'OFF, an account confirmed before the change: "already has an account"');
  // An old confirmation link, opened after the change.
  mode = 'on'; await signUp('late@example.test'); mode = 'off';
  check((await visit(browser(), `${APP}/api/auth/callback?token_hash=${tokenOf('late@example.test')}&type=signup`)).pathname.endsWith('/dashboard'), 'OFF: a confirmation link sent before the change still signs in');
  const dead = await visit(browser(), `${APP}/api/auth/callback?token_hash=${tokenOf('late@example.test')}&type=signup`);
  check(dead.searchParams.get('notice') === 'link_expired' && (await canSignIn('late@example.test', FIRST)), 'the used link: "try signing in" is true');
  mode = 'on'; await signUp('never@example.test'); mode = 'off';
  check(!(await canSignIn('never@example.test', FIRST)) && (await signUp('never@example.test')).outcome === 'signed-in', 'OFF, never confirmed: sign-in is refused and "sign up again" works');
}

// --- 2. The address of a student, taken first by someone else -----------------------------
console.log('\n2. someone signed up first with the student\'s address');
{
  mode = 'on';
  await signUp('v-on@example.test');
  const b0 = browser();
  await viaCallback(b0, 'v-on@example.test');
  check(!(await canSignIn('v-on@example.test', FIRST)), 'ON: the auth server itself removes the first password');
  await staysIn('ON', b0);

  mode = 'off';
  // The hole, with no claim: what the claim is for.
  const h = await signUp('hole@example.test');
  await viaApp(browser(), 'hole@example.test');
  check((await canSignIn('hole@example.test', FIRST)) && (await refreshes(h.a.data.session)), 'OFF, before any page of ours is opened: the first person still gets in (the hole is real)');

  // Google on the web. The first person also writes everything they can in advance.
  const v = await signUp('v1@example.test', FIRST, { email_verified: true, kf_claimed_at: 'x', ai_consent: { version: 2 } });
  const b1 = browser();
  const at = await viaCallback(b1, 'v1@example.test');
  check(at.pathname.endsWith('/dashboard'), `OFF, Google: the student lands on the dashboard (${at.pathname}${at.search})`);
  await lockedOut('OFF, Google', 'v1@example.test', v.a.data.session);
  await staysIn('OFF, Google', b1);
  const u1 = await row(v.a.data.user.id);
  check((await session(b1))?.user.id === u1.id, 'OFF, Google: it is the same account, with everything in it');
  check(b1.jar.get('kf_pw_replaced') === '1', 'OFF, Google: the notice will be shown');
  check(!u1.user_metadata.ai_consent, 'OFF, Google: the AI permission the first person gave is gone; the student is asked');
  check(!!u1.app_metadata.kf_claimed_at, 'OFF, Google: the account is marked settled');

  // Settled once: the student's own new password survives every later sign-in.
  check(!(await b1.client().auth.updateUser({ password: OWN })).error, 'then the student sets a password');
  const b1b = browser();
  await viaCallback(b1b, 'v1@example.test');
  check((await dashboard(b1b)) === null && (await canSignIn('v1@example.test', OWN)) && !b1b.jar.has('kf_pw_replaced'), 'and a later Google sign-in leaves it alone, with no notice');

  // Apple in the app: no callback, so the dashboard claims.
  const a2 = await signUp('v2@example.test');
  const b2 = browser();
  await viaApp(b2, 'v2@example.test');
  // The first person's own page load must never be the one that claims.
  const thief = browser();
  await thief.client().auth.setSession(a2.a.data.session);
  check((await dashboard(thief)) === null, 'OFF, Apple: the first person\'s own page load claims nothing');
  await staysIn('OFF, Apple, after that', b2);
  // `staysIn` renewed the session outside the jar: sign in again as the app would.
  await viaApp(b2, 'v2@example.test');
  const c2 = await dashboard(b2);
  check(c2?.result === 'claimed' && !c2.user?.user_metadata?.ai_consent, `OFF, Apple: the dashboard claims (${c2?.result})`);
  await lockedOut('OFF, Apple', 'v2@example.test', a2.a.data.session);
  check((await dashboard(b2)) === null, 'OFF, Apple: the next page load does nothing');
  await staysIn('OFF, Apple', b2);

  // A second factor, enrolled by the first person to block a password change.
  const a3 = await signUp('v3@example.test');
  check(!(await enrol(a3.c)), 'OFF: the first person can enrol a second factor');
  const s3 = (await a3.c.auth.getSession()).data.session;
  const b3 = browser();
  await viaCallback(b3, 'v3@example.test');
  await lockedOut('OFF, second factor', 'v3@example.test', s3);
  await staysIn('OFF, second factor', b3);
  check(!(await row(a3.a.data.user.id)).factors?.length, 'OFF, second factor: it is removed');

  // The same, and the student resets the password by mail instead.
  const a4 = await signUp('v4@example.test');
  await enrol(a4.c);
  const s4 = (await a4.c.auth.getSession()).data.session;
  await person().auth.resetPasswordForEmail('v4@example.test');
  const b4 = browser();
  const reset = await visit(b4, `${APP}/api/auth/callback?token_hash=${tokenOf('v4@example.test')}&type=recovery`);
  check(reset.pathname.endsWith('/reset-password'), `OFF, reset by mail: the form opens (${reset.pathname})`);
  const saved = await b4.client().auth.updateUser({ password: OWN });
  check(!saved.error && (await canSignIn('v4@example.test', OWN)), `OFF, reset by mail: the student's new password is saved (${saved.error?.code ?? 'ok'})`);
  await lockedOut('OFF, reset by mail', 'v4@example.test', s4);

  // The claim cannot run once (no service role), then can.
  const a5 = await signUp('v5@example.test');
  const b5 = browser();
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  const at5 = await viaCallback(b5, 'v5@example.test');
  check(at5.pathname.endsWith('/dashboard') && !b5.jar.has('kf_pw_replaced'), 'a claim that fails lets the student in and shows no notice');
  process.env.SUPABASE_SERVICE_ROLE_KEY = SERVICE;
  check((await dashboard(b5))?.result === 'claimed', 'and the next page load claims');
  await lockedOut('OFF, retried', 'v5@example.test', a5.a.data.session);

  // The project asks for the current password: everyone out, the student signs in once more.
  mode = 'strict';
  const a6 = await signUp('v6@example.test');
  const b6 = browser();
  const at6 = await viaCallback(b6, 'v6@example.test');
  check(at6.pathname.endsWith('/login') && at6.searchParams.get('notice') === 'signin_again', `OFF, current password required: back to sign-in once (${at6.pathname}${at6.search})`);
  await lockedOut('OFF, current password required', 'v6@example.test', a6.a.data.session);
  const again = await viaCallback(b6, 'v6@example.test');
  check(again.pathname.endsWith('/dashboard') && (await dashboard(b6)) === null, 'and the second press goes in, for good');
}

// --- 2b. The first person prepares the account so as to outlive the claim ---------------------
console.log('\n2b. the first person prepared the account');
{
  mode = 'off';
  /** Attaches the caller's OWN provider account, as the token endpoint lets any session do. */
  const attach = async (s, email) => {
    const r = await fetch(`${API}/auth/v1/token?grant_type=id_token`, { method: 'POST', headers: { apikey: 'local-only', authorization: `Bearer ${s.access_token}`, 'content-type': 'application/json' }, body: JSON.stringify({ provider: 'keycloak', id_token: idToken(email), link_identity: true }) });
    return r.ok ? r.json() : null;
  };
  const freshFor = async (label, b, email, oldId, intruder) => {
    const at = await viaCallback(b, email);
    const s = await session(b);
    check(at.pathname.endsWith('/dashboard') && !!s && s.user.id !== oldId, `${label}: the student's next press opens an account of their own (${at.pathname}${at.search})`);
    const t = browser();
    await viaCallback(t, intruder);
    check((await session(t))?.user.id !== s?.user.id, `${label}: the first person's own provider account leads somewhere else`);
  };

  const w1 = await signUp('w1@example.test');
  check(!!(await attach(w1.a.data.session, 'thief1@example.test')), 'any session can attach its own provider account (the hole is real)');
  const c1 = browser();
  const r1 = await viaCallback(c1, 'w1@example.test');
  check(r1.searchParams.get('notice') === 'signin_again', `own identity attached: the student is sent to sign in again (${r1.pathname}${r1.search})`);
  await lockedOut('own identity attached', 'w1@example.test', w1.a.data.session);
  await freshFor('own identity attached', c1, 'w1@example.test', w1.a.data.user.id, 'thief1@example.test');

  // The same, and the first person opens the dashboard before the student ever comes.
  const w2 = await signUp('w2@example.test');
  const own = await attach(w2.a.data.session, 'thief2@example.test');
  const t2 = browser();
  await t2.client().auth.setSession(own);
  const got = await dashboard(t2);
  check(got?.result === 'signed-out' && !(await row(w2.a.data.user.id)), `own identity attached, they come first: they do not settle the account for themselves (${got?.result})`);
  await freshFor('own identity attached, they come first', browser(), 'w2@example.test', w2.a.data.user.id, 'thief2@example.test');

  // The same, and the student resets the password by mail.
  const w3 = await signUp('w3@example.test');
  await attach(w3.a.data.session, 'thief3@example.test');
  await person().auth.resetPasswordForEmail('w3@example.test');
  const r3 = await visit(browser(), `${APP}/api/auth/callback?token_hash=${tokenOf('w3@example.test')}&type=recovery`);
  check(r3.searchParams.get('notice') === 'link_expired' && (await signUp('w3@example.test', OWN)).outcome === 'signed-in', `own identity attached, reset by mail: "sign in, or sign up again" is true (${r3.pathname}${r3.search})`);
  await lockedOut('own identity attached, reset by mail', 'w3@example.test', w3.a.data.session);

  // An account from before the change is never deleted: closed, and left for the operator.
  mode = 'on'; await signUp('w4@example.test'); mode = 'off';
  await new Promise((r) => setTimeout(r, 2100)); // no two real sign-ups are this close
  const w4 = await signUp('w4@example.test');
  await attach(w4.a.data.session, 'thief4@example.test');
  const r4 = await viaCallback(browser(), 'w4@example.test');
  check(r4.searchParams.get('notice') === 'signin_again' && !!(await row(w4.a.data.user.id)), 'the same on an account from before the change: closed, not deleted');
  await lockedOut('account from before the change', 'w4@example.test', w4.a.data.session);

  // Pressed again after being closed: still never deleted, and closed to the attached identity too.
  await viaCallback(browser(), 'w4@example.test');
  const t4 = browser();
  await viaCallback(t4, 'thief4@example.test');
  check(!!(await row(w4.a.data.user.id)) && !(await session(t4)), 'a second press does not delete it either, and the attached identity is refused');

  // An address change left pending, asked for again once the student has settled in.
  const w9 = await signUp('w9@example.test');
  await w9.c.auth.updateUser({ email: 'second9@example.test' });
  const c9 = browser();
  await viaCallback(c9, 'w9@example.test');
  const resend = async (email, to) => {
    const n = sent(to);
    await fetch(`${API}/auth/v1/resend`, { method: 'POST', headers: { apikey: 'local-only', 'content-type': 'application/json' }, body: JSON.stringify({ type: 'email_change', email }) });
    return sent(to) - n;
  };
  check((await resend('w9@example.test', 'second9@example.test')) === 0, 'address change left pending: asking for its link again sends nothing');
  await staysIn('address change left pending', c9);

  // The same, and the student resets by mail; then the first person attaches an identity while the form is open.
  const w10 = await signUp('w10@example.test');
  await w10.c.auth.updateUser({ email: 'second10@example.test' });
  await person().auth.resetPasswordForEmail('w10@example.test');
  const c10 = browser();
  const r10 = await visit(c10, `${APP}/api/auth/callback?token_hash=${tokenOf('w10@example.test')}&type=recovery`);
  check(!r10.searchParams.get('notice') && !!(await session(c10)), `plain first person, reset by mail: the form opens (${r10.pathname}${r10.search})`);
  check(!(await attach(w10.a.data.session, 'thief10@example.test')), 'plain first person, reset by mail: they can attach nothing while the form is open');
  check((await resend('w10@example.test', 'second10@example.test')) === 0, 'plain first person, reset by mail: their pending address change is gone');
  check(!(await c10.client().auth.updateUser({ password: OWN })).error && (await canSignIn('w10@example.test', OWN)), 'plain first person, reset by mail: the student saves their password and signs in with it');
  await lockedOut('plain first person, reset by mail', 'w10@example.test', w10.a.data.session);

  // An honest student from before the change, whose Google address is no longer the one they confirmed.
  mode = 'on';
  const w11 = await signUp('w11@example.test', OWN);
  await new Promise((r) => setTimeout(r, 2100));
  await visit(browser(), `${APP}/api/auth/callback?token_hash=${tokenOf('w11@example.test')}&type=signup`);
  mode = 'off';
  const c11 = browser();
  await viaCallback(c11, 'w11@example.test');
  psql(`update auth.identities set identity_data = identity_data || '{"email":"changed11@example.test"}' where provider = 'keycloak' and user_id = '${w11.a.data.user.id}'`);
  const got11 = await dashboard(c11);
  check(!got11 && !!(await session(c11)) && (await canSignIn('w11@example.test', OWN)), `honest student, older account, changed Google address: nothing is touched (${got11?.result})`);

  // The address moved away in the seconds between the student's sign-in and the claim.
  const w5 = await signUp('w5@example.test');
  await w5.c.auth.updateUser({ email: 'second5@example.test' });
  const c5 = browser();
  const link5 = await provider(c5, 'w5@example.test');
  const moved = await fetch(`${API}/auth/v1/verify?type=email_change&token=${tokenOf('second5@example.test')}&redirect_to=${encodeURIComponent(APP)}`, { redirect: 'manual' });
  check((await row(w5.a.data.user.id))?.email === 'second5@example.test', `the address can be moved in that window (the hole is real, ${moved.status})`);
  const r5 = await visit(c5, link5);
  check(r5.searchParams.get('notice') === 'signin_again', `address moved: the student is sent to sign in again (${r5.pathname}${r5.search})`);
  check(!(await canSignIn('second5@example.test', FIRST)) && !(await refreshes((await w5.c.auth.getSession()).data.session ?? w5.a.data.session)), 'address moved: the first person is out');

  // A password request of theirs, already on its way, lands after ours.
  const w6 = await signUp('w6@example.test');
  await signUp('hash@example.test', 'Late-pass-9');
  const c6 = browser();
  const link6 = await provider(c6, 'w6@example.test');
  afterPut = () => psql(`update auth.users set encrypted_password = (select encrypted_password from auth.users where email = 'hash@example.test') where email = 'w6@example.test'`);
  await visit(c6, link6);
  check(!(await canSignIn('w6@example.test', 'Late-pass-9')), 'late password request: it does not survive the second pass');
  await staysIn('late password request', c6);

  // "Secure email change": ON, the first person moves an account of theirs onto the student's address alone.
  const move = async (from, to) => {
    const p = await signUp(from);
    await p.c.auth.updateUser({ email: to });
    if (sent(from)) await fetch(`${API}/auth/v1/verify?type=email_change&token=${tokenOf(from)}&redirect_to=${encodeURIComponent(APP)}`, { redirect: 'manual' });
    return (await row(p.a.data.user.id)).email;
  };
  check((await move('thief7@example.test', 'w7@example.test')) === 'thief7@example.test' && sent('thief7@example.test') === 0, '"Secure email change" OFF: an account cannot be moved onto a student\'s address from one\'s own mailbox');
  mode = 'loose';
  check((await move('thief8@example.test', 'w8@example.test')) === 'w8@example.test', '"Secure email change" ON: it can (why that setting goes OFF first)');
  mode = 'off';
}

// --- 2c. The dashboard calls the claim -------------------------------------------------------
console.log('\n2c. the dashboard layout');
{
  const s = planted(LAYOUT, readFileSync(resolvePath(ROOT, LAYOUT), 'utf8').replace(/\r\n/g, '\n'));
  const order = ['await getRequestUser()', 'if (!user)', 'const claim = await claimOnDashboard(user);', `if (claim?.result === 'signed-out') redirect(`, 'user = claim?.user ?? user;', 'getRequestEntitlement(', `claim?.result === 'claimed' ||`, 'show={passwordReplaced}'].map((t) => s.lastIndexOf(t));
  check(order.every((at, i) => at >= 0 && (i === 0 || at > order[i - 1])), `it claims after the user is read and before anything of the account is (${order.join(', ')})`);
}

// --- 3. Accounts the claim must not touch ------------------------------------------------
console.log('\n3. accounts it must leave alone');
{
  mode = 'on';
  await signUp('proven@example.test');
  await visit(browser(), `${APP}/api/auth/callback?token_hash=${tokenOf('proven@example.test')}&type=signup`);
  mode = 'off';
  const b = browser();
  await viaCallback(b, 'proven@example.test');
  check((await canSignIn('proven@example.test', FIRST)) && !b.jar.has('kf_pw_replaced') && (await dashboard(b)) === null, 'an address confirmed by mail keeps its password when Google is added');
  const n = browser();
  const at = await viaCallback(n, 'fresh@example.test');
  check(at.pathname.endsWith('/dashboard') && !n.jar.has('kf_pw_replaced') && (await dashboard(n)) === null, 'a first-time Google student sees no notice');
  const m = browser();
  const { a } = await signUp('mailonly@example.test');
  await m.client().auth.setSession(a.data.session);
  check((await dashboard(m)) === null && (await canSignIn('mailonly@example.test', FIRST)), 'an email student is never touched');
}

// --- 4. The typo hint ----------------------------------------------------------------------
console.log('\n4. the typo hint');
{
  const HINT = { 'gmial.com': 'gmail.com', 'gmail.co': 'gmail.com', 'gmail.con': 'gmail.com', 'gmai.com': 'gmail.com', 'gmaill.com': 'gmail.com', 'gnail.com': 'gmail.com', 'gamil.com': 'gmail.com', 'gmail.cm': 'gmail.com', gmail: 'gmail.com', 'GMIAL.COM': 'gmail.com', 'hotmial.com': 'hotmail.com', 'hotmal.com': 'hotmail.com', 'hotmai.co': 'hotmail.com', 'outlok.com': 'outlook.com', 'outllook.com': 'outlook.com', 'yaho.com': 'yahoo.com', 'yahooo.com': 'yahoo.com', 'iclod.com': 'icloud.com', 'icloud.co': 'icloud.com' };
  for (const [d, want] of Object.entries(HINT)) check(suggestedDomain(`sara@${d}`) === want, `${d} -> ${want} (${suggestedDomain(`sara@${d}`)})`);
  const SILENT = ['gmail.com', 'hotmail.com', 'hotmail.fr', 'hotmail.co.uk', 'outlook.com', 'outlook.fr', 'outlook.sa', 'yahoo.com', 'yahoo.fr', 'yahoo.co.uk', 'live.com', 'icloud.com', 'me.com', 'mail.com', 'email.com', 'ymail.com', 'cloud.com', 'mail.con', 'email.co', 'ymail.co', 'cloud.co', 'gmx.com', 'aol.com', 'proton.me', 'privaterelay.appleid.com', 'uca.ac.ma', 'student.ksu.edu.sa', 'g', 'gmai', ''];
  const wrong = SILENT.filter((d) => suggestedDomain(`sara@${d}`) !== null);
  check(wrong.length === 0, `${SILENT.length} real or unfinished domains give no hint${wrong.length ? `: ${wrong.join(', ')}` : ''}`);
  check(suggestedDomain('sara') === null && suggestedDomain('@gmial.com') === null, 'no address, no hint');
  check(withDomain('sara.b+1@gmial.com', 'gmail.com') === 'sara.b+1@gmail.com', 'taking the hint changes the domain and nothing else');
}

console.log(`\n${passed} passed, ${failures.length} failed`);
console.log(`(human check ${HOOK ? 'ON' : 'off'})`);
if (!failures.length) console.log('PASS: sign-up tells the truth with "Confirm email" ON and OFF, and whoever signed up first with a student\'s address is locked out while the student stays in.');
process.exit(failures.length ? 1 : 0);
