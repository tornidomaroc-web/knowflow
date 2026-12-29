/**
 * Executable proof for the human check on sign-up: a new email account is
 * created only for an address that has just passed Cloudflare's check, and
 * nobody else ever meets it.
 *
 * THE REAL THINGS: Supabase's own Postgres image with every migration of this
 * repository, PostgREST, Supabase's auth server at production's version
 * (v2.200.0) once with the "Before User Created" hook ON and once OFF, running
 * the hook as `supabase_auth_admin`, which is NOT a superuser here, as on the
 * hosted project; our route; src/lib/auth/human-check.ts; the sign-up page's
 * own submit handler. STAND-INS: Cloudflare, by one that accepts one exact token
 * once (its "always passes" test secret accepts ANY text, so a page that sends
 * rubbish would pass it), and a provider that signs identity tokens as Apple
 * does. Everything is on this machine, every address is invented.
 *
 * `--plants` breaks one rule at a time (PLANTS below) and each must be reported
 * by its own finding (`--plants=1/3`: a third of them). `--cloudflare` is the one check with Cloudflare's public
 * test keys, over the network; it blocks nothing.
 *
 * NOT PROVED HERE: Turnstile itself in the iPhone app or on iOS 15; the hosted
 * project's own dashboard step.
 *
 * Requires Docker. Usage:
 *   node --experimental-strip-types scripts/verify-signup-check.mjs [--plants | --cloudflare]
 */
import { createHash, createHmac, createSign, generateKeyPairSync, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import http from 'node:http';
import { dirname, resolve as resolvePath } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { installTsxHooks } from './lib/tsx-hooks.mjs';
import { installPlant, runPlants } from './lib/plant.mjs';
import { pullPinned } from './lib/pinned-image.mjs';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
const SELF = fileURLToPath(import.meta.url);
const MIG = 'supabase/migrations/20261229_signup_pass.sql';
const SERVER = 'src/lib/auth/signup-pass-server.ts';
const CLIENT = 'src/lib/auth/human-check.ts';
const PAGE = 'src/app/[locale]/signup/page.tsx';
const ERRORS = 'src/lib/auth/auth-error.ts';
const PLANTS = {
  'not-asked': { file: SERVER, from: `  const verdict = await askCloudflare(secret, token);`, to: `  const verdict: Verdict = 'yes';`, want: 'a wrong token gets no pass' },
  'no-token-passes': { file: SERVER, from: `  if (!token) return blocked ? 'script-blocked' : 'no-token';`, to: `  if (!token) { await givePass(email, String(Math.random())); return blocked ? 'script-blocked' : 'no-token'; }\n`, want: 'no token gets no pass' },
  'busy-passes': { file: SERVER, from: `  if (res.status >= 500) return 'unreachable';`, to: `  if (!res.ok) return 'unreachable';`, want: 'Cloudflare answering 429 gets no pass' },
  'no-key-passes': { file: SERVER, from: `  if (!secret) return 'no-key';`, to: `  if (!secret) { await givePass(email, token); return 'no-key'; }`, want: 'no secret key gets no pass' },
  'replayed-token': { file: MIG, from: `on conflict (token_hash) do nothing;\n  return found;`, to: `on conflict (token_hash) do update set email_hash = excluded.email_hash, expires_at = excluded.expires_at;\n  return found;`, want: 'one token, used for two addresses' },
  'hook-always-yes': { file: MIG, from: `  return jsonb_build_object('error', jsonb_build_object('http_code', 403, 'message', 'signup_check_required'));`, to: `  return '{}'::jsonb;`, want: 'straight to Supabase' },
  'wrong-status': { file: MIG, from: `'http_code', 403,`, to: `'http_cod', 403,`, want: 'straight to Supabase' },
  'no-time-limit': { file: MIG, from: ` and expires_at > clock_timestamp();\n  if found`, to: `;\n  if found`, want: 'a pass older than ten minutes' },
  'pass-kept': { file: MIG, from: `  update public.signup_passes set email_hash = null\n`, to: `  update public.signup_passes set email_hash = email_hash\n`, want: 'the pass is gone after one use' },
  'any-address': { file: MIG, from: `email_hash = encode(sha256(convert_to(lower(event->'user'->>'email'), 'UTF8')), 'hex') and`, to: `email_hash is not null and`, want: 'a pass for one address does not serve another' },
  'capitals': { file: MIG, from: `convert_to(lower(p_email), 'UTF8')`, to: `convert_to(p_email, 'UTF8')`, want: 'capital letters' },
  'asks-apple': { file: MIG, from: `  if event->'user'->'app_metadata'->>'provider' is distinct from 'email' then\n    return '{}'::jsonb;\n  end if;\n`, to: ``, want: 'the native Apple path' },
  'otp-side-door': { file: MIG, from: `  if event->'user'->'app_metadata'->>'provider' is distinct from 'email' then`, to: `  if event->'user'->'app_metadata'->>'provider' is distinct from 'email' or event->'user'->'user_metadata'->>'full_name' is null then`, want: 'a sign-in code for a new address' },
  'anon-gives': { file: MIG, from: `grant execute on function public.kf_signup_pass_give(text, text) to service_role;`, to: `grant execute on function public.kf_signup_pass_give(text, text) to service_role, anon;`, want: 'anon cannot give itself a pass' },
  'anon-hook': { file: MIG, from: `grant execute on function public.kf_signup_pass_hook(jsonb) to supabase_auth_admin;`, to: `grant execute on function public.kf_signup_pass_hook(jsonb) to supabase_auth_admin, anon;`, want: 'anon cannot run the hook' },
  'fault-stops-all': { file: MIG, from: `exception when others then\n  raise warning 'kf_signup_pass_hook let a sign-up through on an error: %', sqlstate;\n  return '{}'::jsonb;\n`, to: ``, want: 'the hook itself failing' },
  'token-not-renewed': { file: PAGE, from: `    renewHumanCheck();\n`, to: ``, want: 'the second press' },
  'old-block-stays': { file: CLIENT, from: `  blocked = false; // a new try`, to: `  // a new try`, want: 'on another network' },
  'late-token-lost': { file: CLIENT, from: ` || !(spent || blocked)) return;`, to: `) return;`, want: 'slower than ten seconds' },
  'page-stops': { file: CLIENT, from: `  } catch {\n    // Supabase's hook decides, not this.\n  }`, to: `  } finally { /* nothing */ }`, want: 'our route down' },
  'says-exists': { file: 'src/app/api/signup-check/route.ts', from: `  await checkSignup(input, platformFromRequest(request));\n  return empty(204);`, to: `  return empty((await checkSignup(input, platformFromRequest(request))) === 'pass' ? 204 : 403);`, want: 'every answer is the same' },
  'address-logged': { file: SERVER, from: `JSON.stringify({ outcome, platform })`, to: `JSON.stringify({ outcome, platform, email: input.email })`, want: 'no address and no token in the log' },
  'loaded-early': { file: CLIENT, from: `  place = at;\n  return () => {`, to: `  place = at;\n  startHumanCheck();\n  return () => {`, want: 'before a field is touched' },
  'wrong-words': { file: PAGE, from: `outcome === 'check' && humanCheckBlocked() ? 'checkBlocked' : outcome`, to: `outcome`, want: 'the script blocked' },
  'english-403': { file: ERRORS, from: `  if (form === 'signup' && key === 'generic' && error?.status === 403) return 'check';\n`, to: ``, want: 'says the check did not finish' },
};
const real = globalThis.fetch;

if (process.argv.includes('--cloudflare')) {
  // Cloudflare's published test keys, through our own function: no account, no real key.
  installTsxHooks(ROOT, {});
  const { checkSignup } = await import(pathToFileURL(resolvePath(ROOT, SERVER)).href);
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:9';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'local-only';
  let bad = 0;
  // No database here: a yes from Cloudflare ends as "not-saved", which only a yes can reach.
  for (const [n, want] of [['1', 'not-saved'], ['2', 'refused'], ['3', 'refused'], ['x', 'bad-key']]) {
    process.env.TURNSTILE_SECRET_KEY = `${n}x0000000000000000000000000000000AA`;
    const got = await checkSignup({ email: 'a@example.test', token: 'XXXX.DUMMY.TOKEN.XXXX', blocked: false }, 'web');
    console.log(`${got === want ? 'ok  ' : 'FAIL'} test secret ${n}: ${got}`);
    if (got !== want) bad += 1;
  }
  process.exit(bad ? 1 : 0);
}

// --- the stack ------------------------------------------------------------------
const PG_IMAGE = 'supabase/postgres@sha256:80d7b27c3e8d77cfa7226eee9508671796da214781ff15a35b3670d7ad5ee453';
const PREST_IMAGE = 'postgrest/postgrest:v16.4@sha256:d155c6718ed9a9f990d159a2ab7c0a3f16944dbb6d0a0344557421042acfe0df';
const AUTH_IMAGE = 'supabase/gotrue:v2.200.0@sha256:d802683e59043f37d2e08be01cdbdc496f0003d971b0baff6963060180cc601e';
const BASE = Number(process.env.KF_CHECK_PORT ?? 4760);
const P = { rest: BASE, on: BASE + 1, off: BASE + 2, idp: BASE + 3, api: BASE + 4 };
const N = `kf-check-verify-${BASE}`;
const CHILD = !!(process.env.KF_CHECK_PLANT || process.env.KF_CHECK_CONTROL);
const SECRET = process.env.KF_CHECK_SECRET ?? randomBytes(32).toString('hex');
const docker = (args, input) => execFileSync('docker', args, { encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'pipe'] }).trim();
const psql = (sql, user = 'postgres') => docker(['exec', '-i', `${N}-pg`, 'psql', '-h', '127.0.0.1', '-U', user, '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-qtA'], sql);
const teardown = () => { for (const n of ['on', 'off', 'rest', 'pg']) try { docker(['rm', '-f', `${N}-${n}`]); } catch { /* not there */ } try { docker(['network', 'rm', N]); } catch { /* not there */ } };
const until = async (label, probe) => { for (let i = 0; i < 240; i++) { try { if (await probe()) return; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 500)); } throw new Error(`${label} did not start`); };
const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (role) => { const h = `${enc({ alg: 'HS256', typ: 'JWT' })}.${enc({ role, aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 7200 })}`; return `${h}.${createHmac('sha256', SECRET).update(h).digest('base64url')}`; };
const ISS = `http://host.docker.internal:${P.idp}`;

async function startStack() {
  teardown();
  process.on('exit', teardown);
  const [pg, rest, auth] = [PG_IMAGE, PREST_IMAGE, AUTH_IMAGE].map((i) => pullPinned(i));
  docker(['network', 'create', N]);
  docker(['run', '-d', '--name', `${N}-pg`, '--network', N, '-e', 'POSTGRES_PASSWORD=postgres', pg]);
  await until('postgres', () => { const r = execFileSync('docker', ['logs', `${N}-pg`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); return (r.includes('init process complete') || psql('select 1') === '1') && psql('select 1') === '1' && psql(`select count(*) from pg_roles where rolname = 'supabase_auth_admin'`) === '1'; });
  psql(`alter role supabase_auth_admin password 'x'; alter role authenticator password 'x';`, 'supabase_admin');
  const env = (port, x = {}) => Object.entries({
    GOTRUE_API_HOST: '0.0.0.0', PORT: 9999, GOTRUE_API_PORT: 9999, GOTRUE_DB_DRIVER: 'postgres', GOTRUE_DB_DATABASE_URL: `postgres://supabase_auth_admin:x@${N}-pg:5432/postgres?sslmode=disable`,
    GOTRUE_SITE_URL: 'http://127.0.0.1:3000', API_EXTERNAL_URL: `http://127.0.0.1:${port}`, GOTRUE_JWT_SECRET: SECRET, GOTRUE_JWT_AUD: 'authenticated', GOTRUE_JWT_ADMIN_ROLES: 'service_role', GOTRUE_JWT_DEFAULT_GROUP_NAME: 'authenticated', GOTRUE_JWT_EXP: 3600,
    GOTRUE_EXTERNAL_EMAIL_ENABLED: true, GOTRUE_MAILER_AUTOCONFIRM: true, GOTRUE_RATE_LIMIT_HEADER: 'x-kf-ip',
    GOTRUE_EXTERNAL_KEYCLOAK_ENABLED: true, GOTRUE_EXTERNAL_KEYCLOAK_CLIENT_ID: 'a', GOTRUE_EXTERNAL_KEYCLOAK_SECRET: 'b', GOTRUE_EXTERNAL_KEYCLOAK_URL: ISS, GOTRUE_EXTERNAL_KEYCLOAK_REDIRECT_URI: `http://127.0.0.1:${port}/callback`,
    GOTRUE_LOG_LEVEL: 'error', ...x,
  }).flatMap(([k, v]) => ['-e', `${k}=${v}`]);
  docker(['run', '--rm', '--network', N, ...env(P.off), auth, 'auth', 'migrate']);
  const manifest = readFileSync(resolvePath(ROOT, 'supabase/migration-order.txt'), 'utf8').split(/\r?\n/).filter((l) => l && !l.startsWith('#')).map((l) => l.trim().split(/\s+/));
  for (const [file, action] of manifest) if (action === 'apply') psql(readFileSync(resolvePath(ROOT, 'supabase/migrations', file), 'utf8'));
  const run = (n, port, inner, image, e) => docker(['run', '-d', '--name', `${N}-${n}`, '--network', N, '--add-host', 'host.docker.internal:host-gateway', '-p', `127.0.0.1:${port}:${inner}`, ...e, image]);
  run('rest', P.rest, 3000, rest, ['-e', `PGRST_DB_URI=postgres://authenticator:x@${N}-pg:5432/postgres`, '-e', 'PGRST_DB_SCHEMAS=public', '-e', 'PGRST_DB_ANON_ROLE=anon', '-e', `PGRST_JWT_SECRET=${SECRET}`]);
  run('off', P.off, 9999, auth, env(P.off));
  run('on', P.on, 9999, auth, env(P.on, { GOTRUE_HOOK_BEFORE_USER_CREATED_ENABLED: true, GOTRUE_HOOK_BEFORE_USER_CREATED_URI: 'pg-functions://postgres/public/kf_signup_pass_hook' }));
  for (const n of ['on', 'off']) await until(n, async () => (await real(`http://127.0.0.1:${P[n]}/health`)).ok);
  await until('postgrest', async () => (await real(`http://127.0.0.1:${P.rest}/`)).status < 500);
}

if (!CHILD) await startStack();
const plantsArg = process.argv.find((a) => a.startsWith('--plants'));
if (plantsArg) {
  // One stack for all of them: each run lays its own copy of the migration over the last, and
  // a token serves once for good, so every token below carries its run's own name (RUN).
  // `--plants=2/3` takes the second third, so that three can run side by side, each on its own KF_CHECK_PORT.
  process.env.KF_CHECK_SECRET = SECRET;
  const [part, of] = (plantsArg.split('=')[1] ?? '1/1').split('/').map(Number);
  runPlants(SELF, 'KF_CHECK_PLANT', Object.fromEntries(Object.entries(PLANTS).filter((_, i) => i % of === part - 1)), /\d+ passed, \d+ failed/, { control: { KF_CHECK_CONTROL: '1' } });
}

// --- the app's own code -------------------------------------------------------------
const API = `http://127.0.0.1:${P.api}`;
const SITE = '1x00000000000000000000AA';
process.env.NEXT_PUBLIC_SUPABASE_URL = API;
process.env.SUPABASE_SERVICE_ROLE_KEY = jwt('service_role');
process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = SITE;
process.env.TURNSTILE_SECRET_KEY = 'the-secret';

const { createClient } = await import('@supabase/supabase-js');
let ip = 1;
const client = (key = jwt('anon')) => createClient(API, key, { auth: { persistSession: false, autoRefreshToken: false } });
installTsxHooks(ROOT, {
  'next/server': `export * from 'next/server.js';`,
  'next/navigation': `export function useRouter() { return { push(h) { globalThis.__kf.pushed.push(h); } }; } export function usePathname() { return '/'; } export function useParams() { return { locale: 'en' }; }`,
  '@/lib/supabase/client': `export function createClient() { return globalThis.__kf.supabase; }`,
});
// The page runs on a tiny hook runtime: its REAL submit handler is pressed here.
const REACT = `export * from 'react';
export function useState(v) { const r = globalThis.__kfRt, k = r.i++; if (!(k in r.slots)) r.slots[k] = typeof v === 'function' ? v() : v; return [r.slots[k], (n) => { r.slots[k] = typeof n === 'function' ? n(r.slots[k]) : n; }]; }
export function useEffect() {}
export function use(p) { return p; }`;
registerHooks({
  resolve(spec, ctx, next) {
    const from = ctx.parentURL ? decodeURIComponent(ctx.parentURL) : '';
    if (from.endsWith(PAGE) || from.endsWith('/src/components/auth/AppleButton.tsx')) {
      if (spec === 'react') return { url: 'data:text/javascript,' + encodeURIComponent(REACT), shortCircuit: true };
      if (spec === '@/components/platform/PlatformProvider') return { url: 'data:text/javascript,' + encodeURIComponent('export function usePlatform() { return "web"; } export function useShellVersion() { return 0; }'), shortCircuit: true };
    }
    return next(spec, ctx);
  },
});
const read = installPlant(ROOT, PLANTS, process.env.KF_CHECK_PLANT);

const failures = [];
let passed = 0;
const out = console.log;
const check = (ok, msg) => { if (ok) { passed += 1; out(`ok   ${msg}`); } else { failures.push(msg); out(`FAIL ${msg}`); } };
const load = (p) => import(pathToFileURL(resolvePath(ROOT, p)).href);
const md5 = (s) => createHash('md5').update(s, 'utf8').digest('hex');

// Cloudflare's stand-in: one exact token, once. And the project's address, /auth/v1 going to the server under test.
const cf = { good: new Set(), used: new Set(), asked: 0, mode: 'up' };
globalThis.fetch = async (input, init = {}) => {
  const url = typeof input === 'string' ? input : input.url ?? String(input);
  if (url === '/api/signup-check') {
    if (cf.mode === 'route-down') throw new TypeError('Failed to fetch');
    return POST(new Request('https://kf.test/api/signup-check', { method: 'POST', headers: init.headers, body: init.body }));
  }
  if (url === 'https://challenges.cloudflare.com/turnstile/v0/siteverify') {
    cf.asked += 1;
    if (cf.mode === 'silent') throw new TypeError('fetch failed');
    if (cf.mode === '503') return new Response('<html>', { status: 503 });
    if (cf.mode === '429') return new Response('<html>', { status: 429 });
    const { secret, response } = JSON.parse(init.body);
    if (secret !== 'the-secret') return Response.json({ success: false, 'error-codes': ['invalid-input-secret'] });
    if (cf.mode === 'slow-to-notice' ? cf.good.has(response) : cf.good.has(response) && !cf.used.has(response)) { cf.used.add(response); return Response.json({ success: true, 'error-codes': [], hostname: 'tryknowflow.com', action: 'signup' }); }
    return Response.json({ success: false, 'error-codes': [cf.used.has(response) ? 'timeout-or-duplicate' : 'invalid-input-response'] });
  }
  if (!url.startsWith('http://127.0.0.1:')) throw new Error(`a request left the machine: ${url}`);
  return real(input, init);
};
let hook = 'on';
const proxy = http.createServer((q, r) => {
  const parts = []; q.on('data', (d) => parts.push(d)).on('end', async () => {
    const to = q.url.startsWith('/auth/v1') ? `http://127.0.0.1:${P[hook]}${q.url.slice(8)}` : `http://127.0.0.1:${P.rest}${q.url.replace('/rest/v1', '')}`;
    const headers = Object.fromEntries(Object.entries(q.headers).filter(([k]) => !['host', 'connection', 'content-length', 'transfer-encoding'].includes(k)));
    try {
      const a = await real(to, { method: q.method, headers: { ...headers, 'x-kf-ip': `10.0.${ip >> 8}.${ip++ & 255}` }, body: parts.length ? Buffer.concat(parts) : undefined });
      const version = a.headers.get('x-supabase-api-version'); // how the client knows where the code is
      r.writeHead(a.status, { 'content-type': a.headers.get('content-type') ?? 'application/json', ...(version ? { 'x-supabase-api-version': version } : {}) }); r.end(Buffer.from(await a.arrayBuffer()));
    } catch (e) { r.writeHead(502); r.end(String(e)); }
  });
}).listen(P.api, '127.0.0.1');
const signing = generateKeyPairSync('rsa', { modulusLength: 2048 });
const kid = randomBytes(4).toString('hex');
const idp = http.createServer((q, r) => { r.setHeader('content-type', 'application/json'); r.end(JSON.stringify(q.url.includes('/.well-known/') ? { issuer: ISS, authorization_endpoint: `${ISS}/a`, token_endpoint: `${ISS}/t`, jwks_uri: `${ISS}/jwks`, id_token_signing_alg_values_supported: ['RS256'] } : { keys: [{ ...signing.publicKey.export({ format: 'jwk' }), kid, alg: 'RS256', use: 'sig' }] })); }).listen(P.idp, '0.0.0.0');
const idToken = (email) => { const now = Math.floor(Date.now() / 1000); const b = `${enc({ alg: 'RS256', kid, typ: 'JWT' })}.${enc({ iss: ISS, aud: 'a', sub: `idp-${email}`, email, email_verified: true, iat: now, exp: now + 600 })}`; return `${b}.${createSign('RSA-SHA256').update(b).sign(signing.privateKey).toString('base64url')}`; };

// The migration as this run (or its plant) has it, laid over what is there: it must be safe to run again.
psql(read(MIG));
psql(read(MIG));
await new Promise((r) => setTimeout(r, 700)); // PostgREST reloads on the migration's own notify

const { POST } = await load('src/app/api/signup-check/route.ts');
const human = await load(CLIENT);
const { default: Signup } = await load(PAGE);
const { en } = await load('src/lib/i18n/locales/en.ts');
const { ar } = await load('src/lib/i18n/locales/ar.ts');

const RUN = randomBytes(3).toString('hex');
let seq = 0;
const mail = (n) => `${n}-${RUN}@example.test`;
const PW = 'First-pass-1';
const goodToken = () => { const t = `tok.${RUN}.${++seq}`; cf.good.add(t); return t; };
const logs = [];
const quietly = async (f) => { const keep = [console.log, console.error, console.warn]; console.log = console.error = console.warn = (...a) => logs.push(a.join(' ')); try { return await f(); } finally { [console.log, console.error, console.warn] = keep; } };
const ask = (body, ua = 'Mozilla/5.0') => quietly(() => POST(new Request('https://kf.test/api/signup-check', { method: 'POST', headers: { 'user-agent': ua }, body: typeof body === 'string' ? body : JSON.stringify(body) })));
const lastOutcome = () => JSON.parse(logs.filter((l) => l.startsWith('[signup-check]')).at(-1).slice(15));
const HASH = (email) => createHash('sha256').update(email).digest('hex');
const passes = (email) => Number(psql(`select count(*) from public.signup_passes where email_hash = '${HASH(email)}'`));
const users = (email) => Number(psql(`select count(*) from auth.users where email = '${email}'`));
const signUp = (email) => client().auth.signUp({ email, password: PW });
const code = (r) => r.error?.status ?? 200;

// ── 1. Who may do what ───────────────────────────────────────────────────────────────
out('\n1. permissions');
{
  const sql = read(MIG);
  const q = sql.slice(sql.indexOf('-- select ')).split('\n--\n')[0].replace(/^-- ?/gm, '');
  const want = [...sql.matchAll(/^--   (\w+)\s+\| (.+)$/gm)].map((m) => `${m[1]}|${m[2]}`).sort();
  const got = psql(q).split('\n').sort();
  check(got.length === 17 && JSON.stringify(got) === JSON.stringify(want), `the migration's VERIFY query gives its ${want.length} expected rows${JSON.stringify(got) === JSON.stringify(want) ? '' : `: ${got.filter((x) => !want.includes(x))}`}`);
  check(psql(`select rolsuper from pg_roles where rolname = 'supabase_auth_admin'`) === 'f', 'the auth server\'s role is not a superuser');
  for (const role of ['anon', 'authenticated']) {
    const c = client(jwt(role));
    check(['42501', 'PGRST202'].includes((await c.rpc('kf_signup_pass_give', { p_email: mail(role), p_token: `x.${RUN}` })).error?.code) && passes(mail(role)) === 0, `${role} cannot give itself a pass`);
    check(['42501', 'PGRST202'].includes((await c.rpc('kf_signup_pass_hook', { event: {} })).error?.code), `${role} cannot run the hook`);
    check((await c.from('signup_passes').select('*')).error?.code === '42501' && (await c.from('signup_passes').insert({ token_hash: 'x', email_hash: 'x', expires_at: '2099-01-01' })).error?.code === '42501', `${role} cannot read or write the passes`);
  }
  const s = client(jwt('service_role'));
  check((await s.from('signup_passes').select('*')).error?.code === '42501', 'the server\'s own role cannot read the passes');
  check(['42501', 'PGRST202'].includes((await s.rpc('kf_signup_pass_hook', { event: {} })).error?.code), 'nor run the hook');
  for (const bad of [{ p_email: 'no-at', p_token: 'x' }, { p_email: `${'a'.repeat(260)}@b.c`, p_token: 'x' }, { p_email: 'a@b.c', p_token: '' }, { p_email: null, p_token: 'x' }]) check((await s.rpc('kf_signup_pass_give', bad)).error?.code === '22023', `a bad argument is refused (${JSON.stringify(bad).slice(0, 40)})`);
}

// ── 2. The route ─────────────────────────────────────────────────────────────────────
out('\n2. our route');
const answers = new Set();
{
  const one = async (label, email, body, outcome, pass, ua) => {
    const r = await ask(body, ua);
    answers.add(`${r.status}|${await r.text()}|${[...r.headers].map((h) => h.join('=')).join('&')}`);
    const o = lastOutcome();
    check(o.outcome === outcome && passes(email) === (pass ? 1 : 0), `${label} (${o.outcome}, ${o.platform})`);
    return o;
  };
  const t = goodToken();
  await one('a token Cloudflare accepts gives a pass', mail('r1'), { email: mail('R1').replace('example', 'Example'), token: t, blocked: false }, 'pass', true);
  await one('a wrong token gets no pass', mail('r2'), { email: mail('r2'), token: `anything-else.${RUN}`, blocked: false }, 'refused', false);
  await one('no token gets no pass', mail('r3'), { email: mail('r3'), token: null, blocked: false }, 'no-token', false);
  await one('"it did not load" is no token gets no pass either', mail('r4'), { email: mail('r4'), token: null, blocked: true }, 'script-blocked', false);
  check((await one('the app is told apart in the log', mail('r5'), { email: mail('r5'), token: goodToken(), blocked: false }, 'pass', true, 'Mozilla/5.0 (iPhone) KnowFlowApp/2')).platform === 'native', 'by the shell\'s user agent');
  // Cloudflare says a token may validate twice when calls come close together.
  cf.mode = 'slow-to-notice';
  const twice = goodToken();
  const from = logs.length;
  // Not through `ask`: three at once would each put the console back under the others.
  await quietly(() => Promise.all(['t1', 't2', 't3'].map((n) => POST(new Request('https://kf.test/api/signup-check', { method: 'POST', body: JSON.stringify({ email: mail(n), token: twice, blocked: false }) })))));
  const said = logs.slice(from).filter((l) => l.includes('"pass"')).length;
  check(said === 1 && passes(mail('t1')) + passes(mail('t2')) + passes(mail('t3')) === 1, `one token, used for two addresses at once, gives one pass (${said})`);
  await signUp(mail(['t1', 't2', 't3'].find((n) => passes(mail(n)))));
  await one('nor a second one once the first is spent', mail('t4'), { email: mail('t4'), token: twice, blocked: false }, 'refused', false);
  cf.mode = 'silent';
  await one('Cloudflare not answering us, for a token we received: a pass', mail('r6'), { email: mail('r6'), token: `whatever-1.${RUN}`, blocked: false }, 'unreachable', true);
  cf.mode = '503';
  await one('the same when it answers 503', mail('r7'), { email: mail('r7'), token: `whatever-2.${RUN}`, blocked: false }, 'unreachable', true);
  cf.mode = '429';
  await one('Cloudflare answering 429 gets no pass', mail('r8'), { email: mail('r8'), token: `whatever-3.${RUN}`, blocked: false }, 'refused', false);
  cf.mode = 'up';
  delete process.env.TURNSTILE_SECRET_KEY;
  await one('no secret key gets no pass, and says so in the log', mail('r9'), { email: mail('r9'), token: goodToken(), blocked: false }, 'no-key', false);
  process.env.TURNSTILE_SECRET_KEY = 'another';
  await one('a wrong secret key gets no pass, and says so in the log', mail('r10'), { email: mail('r10'), token: goodToken(), blocked: false }, 'bad-key', false);
  process.env.TURNSTILE_SECRET_KEY = 'the-secret';
  const keep = process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'not-a-key';
  await one('a pass that cannot be written is said in the log', mail('r11'), { email: mail('r11'), token: goodToken(), blocked: false }, 'not-saved', false);
  process.env.SUPABASE_SERVICE_ROLE_KEY = keep;
  const asked = cf.asked;
  for (const [body, status] of [['{', 400], ['[]', 400], [{ email: 'x', token: null }, 400], [{ email: mail('z'), token: 5 }, 400], [{ email: mail('z'), token: '' }, 400], [{ email: mail('z') }, 400], [{ email: mail('z'), token: 'x'.repeat(2049) }, 400], [{ email: mail('z'), token: 'x'.repeat(5000) }, 413]]) check((await ask(body)).status === status, `${JSON.stringify(body).slice(0, 40)} is refused with ${status}`);
  check(cf.asked === asked, 'and Cloudflare is not asked');
}

// ── 3. The auth server, hook ON ──────────────────────────────────────────────────────
out('\n3. Supabase\'s auth server, hook on');
{
  const old = mail('old');
  hook = 'off'; await signUp(old); hook = 'on';
  let r = await ask({ email: old, token: goodToken(), blocked: false });
  answers.add(`${r.status}|${await r.text()}|${[...r.headers].map((h) => h.join('=')).join('&')}`);
  check(answers.size === 1, `every answer is the same: a pass, a refusal, a fault, an address with an account (${[...answers].join(' ; ')})`);

  let a = await signUp(mail('direct'));
  check(code(a) === 403 && users(mail('direct')) === 0, `a script that goes straight to Supabase is refused and creates nothing (${code(a)})`);
  await ask({ email: mail('ok'), token: goodToken(), blocked: false });
  a = await signUp(mail('ok'));
  check(!!a.data.session && users(mail('ok')) === 1, `an address with a pass is created (${code(a)} ${a.error?.message ?? ''})`);
  check(passes(mail('ok')) === 0, 'the pass is gone after one use, and the address with it');
  await ask({ email: `Caps-${RUN}@Example.test`, token: goodToken(), blocked: false });
  a = await signUp(`cAPS-${RUN}@example.TEST`);
  check(!!a.data.session, `capital letters make no difference (${code(a)})`);
  await ask({ email: mail('mine'), token: goodToken(), blocked: false });
  a = await signUp(mail('other'));
  check(code(a) === 403, `a pass for one address does not serve another (${code(a)})`);
  psql(`insert into public.signup_passes (token_hash, email_hash, expires_at) values ('late-${RUN}', '${HASH(mail('late'))}', now() - interval '1 second')`);
  a = await signUp(mail('late'));
  check(code(a) === 403, `a pass older than ten minutes is worth nothing (${code(a)})`);
  await ask({ email: mail('sweep'), token: goodToken(), blocked: false });
  check(psql(`select count(*) from public.signup_passes where token_hash = 'late-${RUN}'`) === '0', 'and is swept away by the next one');
  const life = Number(psql(`select extract(epoch from expires_at - now()) from public.signup_passes where email_hash = '${HASH(mail('sweep'))}'`));
  check(psql(`select count(*) from public.signup_passes p where p::text like '%@%' or p::text like '%sweep%'`) === '0', 'no address is written in the table, only its hash');
  check(life > 570 && life <= 600, `a pass lives ten minutes (${life})`);
  a = await signUp(old);
  check(a.error?.code === 'user_already_exists', `an address with an account still hears that it has one (${a.error?.code})`);
  a = await client().auth.signInWithOtp({ email: mail('otp') });
  check(code(a) === 403 && users(mail('otp')) === 0, `a sign-in code for a new address opens no account (${code(a)})`);
  a = await client().auth.signInAnonymously();
  check(!!a.error, `an anonymous account is refused by its own setting (${a.error?.code})`);

  a = await client().auth.signInWithIdToken({ provider: 'keycloak', token: idToken(mail('apple')) });
  check(!!a.data?.session, `the native Apple path creates an account with no pass (${code(a)} ${a.error?.message ?? ''})`);
  const c = client();
  a = await c.auth.signInWithPassword({ email: old, password: PW });
  check(!!a.data?.session, `a password sign-in works (${code(a)})`);
  check(!(await c.auth.refreshSession()).error, 'and its session renews');
  check(!(await c.auth.updateUser({ password: 'Another-pass-2' })).error, 'and a new password is saved');
  a = await client(jwt('service_role')).auth.admin.createUser({ email: mail('admin'), password: PW, email_confirm: true });
  check(!a.error, `an account made with the project's own key works (${code(a)})`);

  // The hook's own fault: a table that is not there.
  psql('alter table public.signup_passes rename to signup_passes_away');
  try {
    a = await signUp(mail('fault'));
    check(!!a.data?.session, `the hook itself failing lets the sign-up through (${code(a)} ${a.error?.message ?? ''})`);
  } finally { psql('alter table public.signup_passes_away rename to signup_passes'); }
}

// ── 4. The page ──────────────────────────────────────────────────────────────────────
out('\n4. the sign-up page');
{
  const find = (node, ok) => {
    if (node == null || typeof node !== 'object') return null;
    if (Array.isArray(node)) { for (const n of node) { const f = find(n, ok); if (f) return f; } return null; }
    return ok(node) ? node : find(node.props?.children, ok);
  };
  /** One visit: the real page, and Cloudflare's script as `script` says ('up', 'blocked', 'never'). */
  const visit = async ({ email, script = 'up', locale = 'en', token = goodToken }) => {
    const v = { script, scripts: 0, renders: [], resets: 0, box: [] };
    const turnstile = {
      render(el, o) { v.renders.push(o); if (v.box !== null) setTimeout(() => o.callback(token()), 5); return 'w'; },
      reset() { v.resets += 1; setTimeout(() => v.renders[0].callback(token()), 5); },
      remove() {},
    };
    globalThis.window = { location: { origin: 'https://kf.test', search: '' }, setTimeout };
    globalThis.document = { documentElement: { getAttribute: () => 'light' }, createElement: () => ({ remove() {} }), head: { appendChild(s) { v.scripts += 1; v.src = s.src; if (v.script === 'up') setTimeout(() => { window.turnstile = turnstile; s.onload(); }, 2); if (v.script === 'blocked') setTimeout(() => s.onerror(), 2); } } };
    globalThis.__kf = { pushed: [], supabase: client() };
    v.leave = human.placeHumanCheck({ el: {}, language: locale, theme: 'light', width: 317, onBox: (b) => v.box.push(b) });
    const rt = globalThis.__kfRt = { slots: [], i: 0 };
    const draw = () => { rt.i = 0; return Signup({ params: { locale } }); };
    const type = (name, value) => find(draw(), (n) => n.props?.name === name && n.props?.onChange).props.onChange({ target: { value } });
    type('name', 'Student'); type('email', email); type('password', PW); type('confirm-password', PW);
    v.idle = v.scripts;
    v.touch = () => find(draw(), (n) => typeof n.props?.onFocus === 'function' && String(n.props.className).includes('kf-card')).props.onFocus();
    v.submit = () => quietly(() => find(draw(), (n) => n.type === 'form').props.onSubmit({ preventDefault() {} }));
    v.text = () => { const all = []; (function walk(n) { if (n == null) return; if (typeof n === 'string') all.push(n); else if (Array.isArray(n)) n.forEach(walk); else if (typeof n === 'object') walk(n.props?.children); })(draw()); return all.join(' | '); };
    v.in = () => globalThis.__kf.pushed.length === 1;
    return v;
  };
  const E = en.auth.errors;
  hook = 'on';
  let v = await visit({ email: mail('p1') });
  check(v.idle === 0, 'Cloudflare is not contacted before a field is touched');
  v.touch(); v.touch();
  await new Promise((r) => setTimeout(r, 30));
  const o = v.renders[0] ?? {};
  check(v.scripts === 1 && v.renders.length === 1 && v.src === 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit', `a touch loads Cloudflare's own script, once (${v.scripts}, ${v.src})`);
  check(o.sitekey === SITE && o.appearance === 'interaction-only' && o.language === 'en' && o.theme === 'light' && o.size === 'flexible', `the box is quiet, in the page's language and theme (${JSON.stringify({ a: o.appearance, l: o.language, t: o.theme, s: o.size })})`);
  await v.submit();
  check(v.in() && users(mail('p1')) === 1, 'hook on: an ordinary student signs up');
  v.leave();

  v = await visit({ email: mail('p2'), locale: 'ar' });
  await v.submit(); // no field touched: an autofilled form
  check(v.in() && v.renders[0].language === 'ar', 'hook on: an autofilled form too, in Arabic');
  v.leave();

  // A bad token first, then the page's new one.
  let n = 0;
  v = await visit({ email: mail('p3'), token: () => (n++ ? goodToken() : `spent.${RUN}`) });
  await v.submit();
  check(!v.in() && v.text().includes(E.check) && !v.text().includes('signup_check_required'), `hook on, check not passed: the page says the check did not finish, not Supabase's English`);
  v.renders[0]['expired-callback'] && (await new Promise((r) => setTimeout(r, 30)));
  if (v.resets) await v.submit(); // without a new token the press would wait its ten seconds for nothing
  check(v.resets > 0 && v.in(), `and the second press, with a new token, signs up (${v.resets} renewed)`);
  v.leave();

  v = await visit({ email: mail('p4'), script: 'blocked' });
  const t0 = Date.now();
  await v.submit();
  check(!v.in() && v.text().includes(E.checkBlocked) && !v.text().includes(E.check) && Date.now() - t0 < 5000, 'hook on, the script blocked: the page says it could not load, at once');
  await v.submit();
  check(v.scripts === 2, `and the next press tries to load it again (${v.scripts})`);
  v.script = 'up';
  await v.submit();
  check(v.in(), 'on another network the very next press signs up');
  v.leave();

  // The student gets a box, ticks it after a while.
  v = await visit({ email: mail('p5') });
  v.box = null; // no token by itself
  const shown = [];
  v.leave(); v.leave = human.placeHumanCheck({ el: {}, language: 'en', theme: 'dark', width: 284, onBox: (b) => shown.push(b) });
  const going = v.submit();
  await new Promise((r) => setTimeout(r, 40));
  v.renders[0]['before-interactive-callback']();
  check(shown.join() === 'true' && v.renders[0].size === 'compact' && v.renders[0].theme === 'dark' && !v.in(), `a box that needs a tick is shown, compact at 360, and the sign-up waits (${shown.join()} ${v.renders[0].size})`);
  v.renders[0].callback(goodToken());
  await going;
  check(shown.join() === 'true,false' && v.in(), 'ticked: the box goes and the student is in');
  v.leave();

  // Too slow for one press: the check goes on, and its token serves the next press.
  v = await visit({ email: mail('p6') });
  v.box = null;
  await v.submit();
  const early = v.resets;
  v.renders[0].callback(goodToken());
  await v.submit();
  check(early === 0 && v.in(), `a check slower than ten seconds is not thrown away: the next press uses it (${early} renewed)`);
  v.leave();

  hook = 'off';
  for (const [label, opt, mode] of [['the script blocked', { script: 'blocked' }, 'up'], ['a refused token', { token: () => `rubbish.${RUN}` }, 'up'], ['our route down', {}, 'route-down'], ['Cloudflare down', {}, 'silent']]) {
    v = await visit({ email: mail(`off-${label.replace(/\W/g, '')}`), ...opt });
    cf.mode = mode;
    let threw = null;
    try { await v.submit(); } catch (e) { threw = e; }
    check(!threw && v.in(), `hook off, ${label}: the student signs up as today${threw ? ` (${threw.message})` : ''}`);
    cf.mode = 'up';
    v.leave();
  }
  const told = logs.filter((l) => l.startsWith('[') && (l.includes(RUN) || l.includes('@')));
  check(logs.length > 10 && !told.length, `no address and no token in the log${told.length ? `: ${told[0]}` : ''}`);
}

// ── 5. Where it is, and its words ────────────────────────────────────────────────────
out('\n5. only on /signup, and the approved words');
{
  for (const f of ['src/app/[locale]/login/page.tsx', 'src/app/[locale]/forgot-password/page.tsx', 'src/app/[locale]/reset-password/page.tsx', 'src/app/[locale]/layout.tsx']) check(existsSync(resolvePath(ROOT, f)) && !/human-check|HumanCheck|turnstile/i.test(read(f)), `${f} does not use it`);
  const WANT = { en: ['25f8dcc996ec77ae4dbfa555cafe4a04', '391d5bae8bd9355840e7fa50c5198c14', 'b80e0b22104573e7b5fb72a04ef10b3a'], ar: ['65e42f0de3d9ce7788a70b20cc89be32', '3c86f545ee9ca792045d6c9409377d0d', '7e80bf25f1347d4f7ba5cd72a2a3d911'] };
  for (const [l, d] of [['en', en], ['ar', ar]]) check(JSON.stringify([d.auth.errors.check, d.auth.errors.checkBlocked, d.auth.checkBox].map(md5)) === JSON.stringify(WANT[l]), `${l}: the three strings are the approved ones`);
  const li = /<li><p>(<strong>Cloudflare<\/strong>.*?)<\/p><\/li>/.exec(read('src/app/[locale]/(site)/privacy/page.tsx'))?.[1] ?? '';
  check(md5(li.replace(/<[^>]+>/g, '')) === 'd376b7b04275193d047991d59b4ef79a' && li.includes('href="https://www.cloudflare.com/turnstile-privacy-policy/"'), '/privacy: the approved line, with Cloudflare\'s addendum linked');
  const rule = /We require each of them[^<.]*\./.exec(read('src/app/[locale]/(site)/privacy/page.tsx'))?.[0] ?? '';
  check(md5(rule) === 'e408a4c437eb26c339cba1188bf533da', '/privacy: the approved sentence above the list makes room for what an item says');
  // A build with no site key: nothing at all.
  const { spawnSync } = await import('node:child_process');
  const e = { ...process.env, KF_CHECK_PLANT: '' }; delete e.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const r = spawnSync(process.execPath, ['--experimental-strip-types', '--input-type=module', '-e', `let n=0;globalThis.fetch=async()=>{n++};const h=await import(${JSON.stringify(pathToFileURL(resolvePath(ROOT, CLIENT)).href)});h.placeHumanCheck({});h.startHumanCheck();await h.passHumanCheck('a@b.c');h.renewHumanCheck();console.log(n,h.humanCheckOn,h.humanCheckBlocked())`], { env: e, encoding: 'utf8' });
  check(r.stdout.trim() === '0 false false', `no site key: no script, no request, nothing (${r.stdout.trim()}${r.status ? r.stderr.slice(0, 300) : ''})`);
}

proxy.close(); idp.close();
out(`\n${passed} passed, ${failures.length} failed`);
if (!failures.length) out('PASS: with the hook on, a new email account needs a pass from the human check; Apple, sign-in and existing accounts never meet it; with it off, nothing changes.');
process.exit(failures.length ? 1 : 0);
