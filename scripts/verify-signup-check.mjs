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
 * THE SECOND PRESS (section 5) runs on two more servers of the same version
 * with "Confirm email" ON: one that mails an address once in 60 seconds, as
 * production does, and one whose hourly limit is used up. Their two refusals carry the same
 * code, and the page must tell them apart. The mails go to a sink here.
 *
 * `--plants` breaks one rule at a time (PLANTS below) and each must be reported
 * by its own finding (`--plants=1/3`: a third of them). `--cloudflare` is the one check with Cloudflare's public
 * test keys, over the network; it blocks nothing.
 *
 * WHAT IS LEFT OF A PASS (section 3b): the scheduled job of 20261231_account_day_cap.sql,
 * run by the server's own pg_cron, and the app's own account deletion.
 *
 * NOT PROVED HERE: that production's scheduler runs (cron-check.sql, by hand); Turnstile itself in the iPhone app or on iOS 15; the hosted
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
import net from 'node:net';
import { dirname, resolve as resolvePath } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { installTsxHooks } from './lib/tsx-hooks.mjs';
import { installPlant, runPlants } from './lib/plant.mjs';
import { pullPinned } from './lib/pinned-image.mjs';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
const SELF = fileURLToPath(import.meta.url);
const MIG = 'supabase/migrations/20261229_signup_pass.sql';
const MIG2 = 'supabase/migrations/20261231_account_day_cap.sql';
const DELETION = 'src/lib/account-deletion/orchestrate.ts';
const SERVER = 'src/lib/auth/signup-pass-server.ts';
const CLIENT = 'src/lib/auth/human-check.ts';
const PAGE = 'src/app/[locale]/signup/page.tsx';
const ERRORS = 'src/lib/auth/auth-error.ts';
const OUTCOME = 'src/lib/auth/signup-outcome.ts';
const SENT = 'src/lib/auth/sent-mail.ts';
const PLANTS = {
  'not-asked': { file: SERVER, from: `  const verdict = await askCloudflare(secret, token, why);`, to: `  const verdict: Verdict = 'yes';`, want: 'a wrong token gets no pass' },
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
  'token-not-renewed': { file: PAGE, from: `      renewHumanCheck();\n`, to: ``, want: 'the second press' },
  'old-block-stays': { file: CLIENT, from: `  blocked = false; // a new try`, to: `  // a new try`, want: 'on another network' },
  'late-token-lost': { file: CLIENT, from: `widget === null || running || token) return;`, to: `widget === null || token) return;`, want: 'slower than ten seconds' },
  'page-stops': { file: CLIENT, from: `  } catch {\n    // Supabase's hook decides, not this.\n    return false;\n  }`, to: `  } finally { /* nothing */ }`, want: 'our route down' },
  'says-exists': { file: 'src/app/api/signup-check/route.ts', from: `  await checkSignup(input, platformFromRequest(request));\n  return empty(204);`, to: `  return empty((await checkSignup(input, platformFromRequest(request))) === 'pass' ? 204 : 403);`, want: 'every answer is the same' },
  'address-logged': { file: SERVER, from: `JSON.stringify({ outcome, platform, `, to: `JSON.stringify({ outcome, platform, email: input.email, `, want: 'no address and no token in the log' },
  'loaded-early': { file: CLIENT, from: `  place = at;\n  holds`, to: `  place = at;\n  startHumanCheck();\n  holds`, want: 'before a field is touched' },
  'wrong-words': { file: PAGE, from: `outcome === 'check' && humanCheckBlocked() ? 'checkBlocked' : outcome`, to: `outcome`, want: 'the script blocked' },
  'english-403': { file: ERRORS, from: `  if (form === 'signup' && key === 'generic' && error?.status === 403) return 'check';\n`, to: ``, want: 'says the check did not finish' },
  'held-in-watch': { file: PAGE, from: `if (humanCheckHolds()) await checked;`, to: `await checked;`, want: 'watching: the sign-up does not wait' },
  'enforce-ignored': { file: PAGE, from: `if (humanCheckHolds()) await checked;`, to: ``, want: 'enforce: one request, and the pass is there first' },
  'hook-on-unseen': { file: PAGE, from: `if (signupOutcome(answer) === 'check' && holdHumanCheck() && (await checked)) answer = await signUp();`, to: ``, want: 'watch, hook on: an ordinary student signs up' },
  'waits-for-nothing': { file: CLIENT, from: `    if (!running && !loading) return 'failed';\n`, to: ``, want: 'no wait after the second failure' },
  'no-second-try': { file: CLIENT, from: `const TRIES = 2;`, to: `const TRIES = 1;`, want: 'our own second try' },
  'code-dropped': { file: CLIENT, from: `  code = why;\n`, to: ``, want: 'the log says why' },
  'stale-box': { file: CLIENT, from: `  boxAsked = false; // the next try asks again if it needs a tick\n`, to: ``, want: 'a box whose check fails' },
  'left-unsaid': { file: CLIENT, from: `    if (!holds && document.visibilityState === 'hidden') return 'left';\n`, to: ``, want: 'a student who leaves' },
  'box-stays': { file: PAGE, from: `      closeHumanCheck();\n`, to: ``, want: 'no box is left' },
  'log-forged': { file: SERVER, from: `code: word(s.code, /^\\d{3,6}$/)`, to: `code: s.code as string`, want: 'only known words' },
  'any-address-sent': { file: SENT, from: `to === same(email) && gone`, to: `to !== '' && gone`, want: 'another address still sends' },
  'second-press-sends': { file: PAGE, from: `if (sent.waitingFor(email)) {`, to: `if (false) {`, want: 'the second press sends nothing' },
  'forever-sent': { file: SENT, from: ` && gone < ms;`, to: `;`, want: 'after a minute' },
  'double-press': { file: PAGE, from: `    if (sent.busy) return;\n`, to: ``, want: 'two presses at once' },
  'every-429-sent': { file: OUTCOME, from: `return m ? Number(m[1]) : null;`, to: `return Number(m?.[1] ?? 60);`, want: 'the hourly limit' },
  'reload-forgets': { file: OUTCOME, from: `  if (mailedSecondsLeft(error) !== null) return 'check-inbox';\n`, to: ``, want: 'after a reload' },
  'notice-unseen': { file: PAGE, from: `      setAnswered((n) => n + 1);\n`, to: ``, want: 'brought back into view' },
  'no-job': { file: MIG2, from: `select cron.schedule('kf-signup-pass-sweep', '*/2 * * * *', 'select public.kf_signup_pass_sweep()');`, to: ``, want: 'one job deletes the passes past their time' },
  'slow-job': { file: MIG2, from: `'kf-signup-pass-sweep', '*/2 * * * *'`, to: `'kf-signup-pass-sweep', '*/10 * * * *'`, want: 'one job deletes the passes past their time' },
  'idle-job': { file: MIG2, from: `where expires_at <= clock_timestamp();\n  get`, to: `where false;\n  get`, want: 'the job deletes every pass past its time' },
  'greedy-job': { file: MIG2, from: `where expires_at <= clock_timestamp();\n  get`, to: `;\n  get`, want: 'and leaves one that is still good' },
  'endless-history': { file: MIG2, from: `< now() - interval '7 days'`, to: `< now() - interval '700 days'`, want: 'a week of its history is kept' },
  'pass-left-behind': { file: DELETION, from: `  await forgetSignupPass(admin, userId, email);\n`, to: ``, want: 'deleting an account deletes the pass of its address' },
  'pass-aborts': { file: DELETION, from: "if (reason !== null) console.error(`[account-deletion-pass-kept] user=${userId} reason=${reason}`);", to: `if (reason !== null) throw new Error(reason);`, want: 'a pass that cannot be deleted does not stop the deletion' },
  'pass-waits': { file: DELETION, from: `.abortSignal(AbortSignal.timeout(5000))`, to: ``, want: 'nor does one that never answers' },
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
const P = { rest: BASE, on: BASE + 1, off: BASE + 2, idp: BASE + 3, api: BASE + 4, mail: BASE + 5, full: BASE + 6, smtp: BASE + 7 };
const N = `kf-check-verify-${BASE}`;
const CHILD = !!(process.env.KF_CHECK_PLANT || process.env.KF_CHECK_CONTROL);
const SECRET = process.env.KF_CHECK_SECRET ?? randomBytes(32).toString('hex');
const docker = (args, input) => execFileSync('docker', args, { encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'pipe'] }).trim();
const psql = (sql, user = 'postgres') => docker(['exec', '-i', `${N}-pg`, 'psql', '-h', '127.0.0.1', '-U', user, '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-qtA'], sql);
const teardown = () => { for (const n of ['on', 'off', 'mail', 'full', 'rest', 'pg']) try { docker(['rm', '-f', `${N}-${n}`]); } catch { /* not there */ } try { docker(['network', 'rm', N]); } catch { /* not there */ } };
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
  // "Confirm email" ON, as production: one mail a minute to an address; and a server whose hourly limit is soon used up.
  const mailing = { GOTRUE_MAILER_AUTOCONFIRM: false, GOTRUE_SMTP_HOST: 'host.docker.internal', GOTRUE_SMTP_PORT: P.smtp, GOTRUE_SMTP_ADMIN_EMAIL: 'lab@example.test', GOTRUE_SMTP_MAX_FREQUENCY: '60s' };
  run('mail', P.mail, 9999, auth, env(P.mail, { ...mailing, GOTRUE_RATE_LIMIT_EMAIL_SENT: 1000 }));
  run('full', P.full, 9999, auth, env(P.full, { ...mailing, GOTRUE_RATE_LIMIT_EMAIL_SENT: 2 }));
  for (const n of ['on', 'off', 'mail', 'full']) await until(n, async () => (await real(`http://127.0.0.1:${P[n]}/health`)).ok);
  await until('postgrest', async () => (await real(`http://127.0.0.1:${P.rest}/`)).status < 500);
}

if (!CHILD) await startStack();
const plantsArg = process.argv.find((a) => a.startsWith('--plants'));
if (plantsArg) {
  // One stack for all of them: each run lays its own copy of the migration over the last, and
  // a token serves once for good, so every token below carries its run's own name (RUN).
  // `--plants=2/3` takes the second third, so that three can run side by side, each on its own KF_CHECK_PORT.
  process.env.KF_CHECK_SECRET = SECRET;
  const names = [...readFileSync(SELF, 'utf8').matchAll(/^  '([a-z0-9-]+)': \{ file: /gm)].map((m) => m[1]);
  if (names.length !== Object.keys(PLANTS).length) throw new Error(`two plants share a name, so one never runs: ${names.filter((n, i) => names.indexOf(n) !== i)}`);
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

/** A clock `times` as fast for the page: its waits are ten seconds and more. */
const realTimer = globalThis.setTimeout;
const slow = (ms) => new Promise((r) => realTimer(r, ms));
const fast = async (times, f) => {
  const now = Date.now; const t0 = now();
  globalThis.setTimeout = (g, ms, ...a) => realTimer(g, ms / times, ...a);
  Date.now = () => t0 + (now() - t0) * times;
  try { return await f(); } finally { globalThis.setTimeout = realTimer; Date.now = now; }
};
const failures = [];
let passed = 0;
const out = console.log;
const check = (ok, msg) => { if (ok) { passed += 1; out(`ok   ${msg}`); } else { failures.push(msg); out(`FAIL ${msg}`); } };
const load = (p) => import(pathToFileURL(resolvePath(ROOT, p)).href);
const md5 = (s) => createHash('md5').update(s, 'utf8').digest('hex');

// Cloudflare's stand-in: one exact token, once. And the project's address, /auth/v1 going to the server under test.
const cf = { good: new Set(), used: new Set(), asked: 0, mode: 'up', sent: [] };
globalThis.fetch = async (input, init = {}) => {
  const url = typeof input === 'string' ? input : input.url ?? String(input);
  if (url === '/api/signup-check') {
    cf.sent.push(init);
    if (cf.mode === 'slow-route') await slow(1500); // the sign-up overtakes the pass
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
const signups = []; // every sign-up asked of Supabase: its address, the answer, and how many log lines there were before it
const proxy = http.createServer((q, r) => {
  const parts = []; q.on('data', (d) => parts.push(d)).on('end', async () => {
    const to = q.url.startsWith('/auth/v1') ? `http://127.0.0.1:${P[hook]}${q.url.slice(8)}` : `http://127.0.0.1:${P.rest}${q.url.replace('/rest/v1', '')}`;
    const headers = Object.fromEntries(Object.entries(q.headers).filter(([k]) => !['host', 'connection', 'content-length', 'transfer-encoding'].includes(k)));
    try {
      const a = await real(to, { method: q.method, headers: { ...headers, 'x-kf-ip': `10.0.${ip >> 8}.${ip++ & 255}` }, body: parts.length ? Buffer.concat(parts) : undefined });
      const version = a.headers.get('x-supabase-api-version'); // how the client knows where the code is
      const answer = Buffer.from(await a.arrayBuffer());
      if (q.url.startsWith('/auth/v1/signup')) signups.push({ email: JSON.parse(Buffer.concat(parts)).email, status: a.status, body: JSON.parse(answer) });
      r.writeHead(a.status, { 'content-type': a.headers.get('content-type') ?? 'application/json', ...(version ? { 'x-supabase-api-version': version } : {}) }); r.end(answer);
    } catch (e) { r.writeHead(502); r.end(String(e)); }
  });
}).listen(P.api, '127.0.0.1');
const mails = [];
const smtp = net.createServer((s) => {
  let buf = ''; let body = false; let to = '';
  s.on('error', () => {}); s.write('220 local\r\n');
  s.on('data', (d) => {
    buf += d;
    for (let i = buf.indexOf('\r\n'); i >= 0; i = buf.indexOf('\r\n')) {
      const l = buf.slice(0, i); buf = buf.slice(i + 2);
      if (body) { if (l === '.') { body = false; mails.push(to); s.write('250 ok\r\n'); } continue; }
      if (/^RCPT/i.test(l)) to = l.match(/<(.*?)>/)[1];
      if (/^DATA/i.test(l)) { body = true; s.write('354 go\r\n'); } else if (/^QUIT/i.test(l)) { s.end('221 bye\r\n'); } else s.write('250 ok\r\n');
    }
  });
}).listen(P.smtp, '0.0.0.0');
const signing = generateKeyPairSync('rsa', { modulusLength: 2048 });
const kid = randomBytes(4).toString('hex');
const idp = http.createServer((q, r) => { r.setHeader('content-type', 'application/json'); r.end(JSON.stringify(q.url.includes('/.well-known/') ? { issuer: ISS, authorization_endpoint: `${ISS}/a`, token_endpoint: `${ISS}/t`, jwks_uri: `${ISS}/jwks`, id_token_signing_alg_values_supported: ['RS256'] } : { keys: [{ ...signing.publicKey.export({ format: 'jwk' }), kid, alg: 'RS256', use: 'sig' }] })); }).listen(P.idp, '0.0.0.0');
const idToken = (email) => { const now = Math.floor(Date.now() / 1000); const b = `${enc({ alg: 'RS256', kid, typ: 'JWT' })}.${enc({ iss: ISS, aud: 'a', sub: `idp-${email}`, email, email_verified: true, iat: now, exp: now + 600 })}`; return `${b}.${createSign('RSA-SHA256').update(b).sign(signing.privateKey).toString('base64url')}`; };

// The migration as this run (or its plant) has it, laid over what is there: it must be safe to run again.
psql(read(MIG));
psql(read(MIG));
psql(`select count(cron.unschedule(jobid)) from cron.job`); // an earlier run's, so that a migration that schedules nothing is seen
psql(read(MIG2));
psql(read(MIG2));
psql(`select count(cron.alter_job(jobid, active => false)) from cron.job`); // held until section 3b, which starts them itself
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
// From here on the app's own log goes to `logs`, a line written after its press included; the results go to `out`.
console.log = console.error = console.warn = (...a) => logs.push(a.join(' '));

const ask = (body, ua = 'Mozilla/5.0') => POST(new Request('https://kf.test/api/signup-check', { method: 'POST', headers: { 'user-agent': ua }, body: typeof body === 'string' ? body : JSON.stringify(body) }));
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
  await (Promise.all(['t1', 't2', 't3'].map((n) => POST(new Request('https://kf.test/api/signup-check', { method: 'POST', body: JSON.stringify({ email: mail(n), token: twice, blocked: false }) })))));
  const gave = logs.slice(from).filter((l) => l.includes('"pass"')).length;
  check(gave === 1 && passes(mail('t1')) + passes(mail('t2')) + passes(mail('t3')) === 1, `one token, used for two addresses at once, gives one pass (${gave})`);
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
  const junk = { code: `a@b.c ${RUN}`, end: 'x', mode: { a: 1 }, fails: -1, box: 'yes', scriptMs: '9', tokenMs: 1e12, waitMs: null, ios: 'x', more: 'x' };
  await ask({ email: mail('j1'), token: null, blocked: false, seen: junk });
  check(JSON.stringify(lastOutcome()) === JSON.stringify({ outcome: 'no-token', platform: 'web', mode: null, end: null, code: null, fails: null, box: false, scriptMs: null, tokenMs: null, waitMs: null, ios: null, verify: null }), `only known words, short codes and numbers reach the log (${JSON.stringify(lastOutcome())})`);
  const phone = (v) => `Mozilla/5.0 (iPhone; CPU iPhone OS ${v} like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KnowFlowApp/2`;
  const ios = [];
  for (const [v, scrollCss] of [['15_8', false], ['18_6', false], ['18_6', true]]) { await ask({ email: mail('j2'), token: null, blocked: false, seen: { scrollCss } }, phone(v)); ios.push(lastOutcome().ios); }
  check(ios.join() === '15,18,26+', `the iOS version is in the log, and 26 is told from the 18 WebKit writes there (${ios.join()})`);
  const said = [];
  for (const t of [`never.${RUN}`, twice]) { await ask({ email: mail('j3'), token: t, blocked: false }); said.push(lastOutcome().verify); }
  check(said.join() === 'invalid-input-response,timeout-or-duplicate', `a refused token: Cloudflare's own reason is in the log (${said.join()})`);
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

// ── 3b. The passes that are left ─────────────────────────────────────────────────────
out('\n3b. a pass does not outlive its use: the job, and the account');
{
  const jobs = psql(`select jobname || '|' || schedule || '|' || command || '|' || username from cron.job order by 1`).split('\n');
  const sweep = jobs.filter((j) => j.includes('kf_signup_pass_sweep'));
  const every = Number(/^kf-signup-pass-sweep\|\*\/(\d+) \* \* \* \*\|select public\.kf_signup_pass_sweep\(\)\|postgres$/.exec(sweep[0] ?? '')?.[1]);
  // /privacy says 20 minutes at most: ten of life, the wait for the next run, and room for three that were missed.
  check(sweep.length === 1 && 10 + 4 * every < 20, `one job deletes the passes past their time, often enough for "at most 20 minutes" with three runs missed (${sweep.join(' ; ')})`);
  check(jobs.length === 2, `after two applies there is one job of each name (${jobs.length})`);
  psql(`insert into public.signup_passes (token_hash, email_hash, expires_at) select 'gone-${RUN}-' || i, '${HASH(mail('gone'))}', now() - interval '1 second' from generate_series(1, 250) i`);
  await ask({ email: mail('live'), token: goodToken(), blocked: false });
  // The same jobs, their clock alone changed: the server's own scheduler runs them.
  const runs = async (name, done) => {
    if (!jobs.some((j) => j.startsWith(`${name}|`))) return false;
    const id = psql(`select cron.alter_job(jobid, schedule => '1 second', active => true) from cron.job where jobname = '${name}'; select jobid from cron.job where jobname = '${name}'`).trim();
    let ok = false;
    for (let i = 0; i < 24 && !ok; i++) { await slow(250); ok = done(id); }
    psql(`select cron.alter_job(${id}, active => false)`);
    return ok;
  };
  const ran = (id) => Number(psql(`select count(*) from cron.job_run_details where jobid = ${id} and status = 'succeeded'`)) > 0;
  const swept = await runs('kf-signup-pass-sweep', (id) => ran(id) && passes(mail('gone')) === 0);
  check(swept, `the job deletes every pass past its time, with nobody signing up (${passes(mail('gone'))} of 250 left)`);
  check(passes(mail('live')) === 1, 'and leaves one that is still good');
  const old = `select count(*) from cron.job_run_details where jobid = (select jobid from cron.job where jobname = 'kf-signup-pass-sweep') and end_time < now() - interval '7 days'`;
  psql(`insert into cron.job_run_details (jobid, runid, status, start_time, end_time) select jobid, nextval('cron.runid_seq'), 'succeeded', now() - interval '8 days', now() - interval '8 days' from cron.job where jobname = 'kf-signup-pass-sweep'`, 'supabase_admin');
  const had = psql(old);
  check(had === '1' && (await runs('kf-cron-history', () => psql(old) === '0')) && ran(`(select jobid from cron.job where jobname = 'kf-signup-pass-sweep')`), `a week of its history is kept, and no more (${had}, then ${psql(old)})`);
  for (const role of ['anon', 'authenticated', 'service_role']) check(['42501', 'PGRST202'].includes((await client(jwt(role)).rpc('kf_signup_pass_sweep')).error?.code), `${role} cannot run the sweep`);
  for (const role of ['anon', 'authenticated']) check(['42501', 'PGRST202'].includes((await client(jwt(role)).rpc('kf_signup_pass_forget', { p_email: mail('live') })).error?.code) && passes(mail('live')) === 1, `${role} cannot delete the pass of an address`);
  for (const bad of [null, '', 'no-at']) check((await client(jwt('service_role')).rpc('kf_signup_pass_forget', { p_email: bad })).error?.code === '22023', `the pass of ${JSON.stringify(bad)}: a bad argument`);

  // The app's own deletion, on the auth server that has the account. There is no file store here: it answers "no files".
  // Production's profiles_id_fkey cascades and the repository's does not (PROGRESS register #62): set here as production has it.
  psql(`alter table public.profiles drop constraint profiles_id_fkey; alter table public.profiles add constraint profiles_id_fkey foreign key (id) references auth.users (id) on delete cascade`);
  const { deleteAccount } = await load(DELETION);
  const erase = async (name, givePass = true) => {
    const email = mail(name);
    hook = 'off'; const id = (await signUp(email)).data.user.id; hook = 'on';
    if (givePass) await ask({ email, token: goodToken(), blocked: false });
    const admin = client(jwt('service_role'));
    Object.defineProperty(admin, 'storage', { value: { from: () => ({ list: async () => ({ data: [], error: null }), remove: async () => ({ data: [], error: null }) }) } });
    const from = logs.length;
    const had2 = passes(email);
    const r = await Promise.race([deleteAccount(admin, null, id, email.toUpperCase()).catch((e) => ({ ok: false, threw: e.message })), slow(9000).then(() => ({ ok: false, threw: 'still waiting after 9 seconds' }))]);
    return { r, had: had2, left: passes(email), user: users(email), log: logs.slice(from).filter((l) => l.startsWith('[account-deletion-pass-kept]')) };
  };
  let d = await erase('leaver');
  check(d.r.ok === true && d.user === 0 && d.had === 1 && d.left === 0 && d.log.length === 0 && passes(mail('live')) === 1, `deleting an account deletes the pass of its address, and no other (${d.had}, then ${d.left}; ${JSON.stringify(d.r)})`);
  d = await erase('leaver2', false);
  check(d.r.ok === true && d.user === 0 && d.log.length === 0, 'an account with no pass is deleted too');
  psql('revoke execute on function public.kf_signup_pass_forget(text) from service_role');
  try { d = await erase('leaver3'); } finally { psql('grant execute on function public.kf_signup_pass_forget(text) to service_role'); }
  check(d.r.ok === true && d.user === 0 && d.left === 1 && d.log.length === 1 && !d.log[0].includes('@'), `a pass that cannot be deleted does not stop the deletion, and is logged with no address (${JSON.stringify(d.r)} ${d.log[0] ?? 'no line'})`);
  if (!process.env.KF_CHECK_PLANT || process.env.KF_CHECK_PLANT === 'pass-waits') { // five seconds: not for every plant
    const lab = globalThis.fetch;
    globalThis.fetch = (input, init = {}) => (String(input?.url ?? input).includes('kf_signup_pass_forget') ? new Promise((_, no) => init.signal?.addEventListener('abort', () => no(init.signal.reason))) : lab(input, init));
    try { d = await erase('leaver4'); } finally { globalThis.fetch = lab; }
    check(d.r.ok === true && d.user === 0 && d.left === 1 && d.log.length === 1, `nor does one that never answers: five seconds, then the deletion goes on (${JSON.stringify(d.r)} ${d.log[0] ?? 'no line'})`);
  }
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
  const visit = async ({ email, script = 'up', locale = 'en', token = goodToken, mode = 'watch', turn = null }) => {
    process.env.NEXT_PUBLIC_SIGNUP_CHECK = mode;
    const v = { script, scripts: 0, renders: [], resets: 0, box: [] };
    const turnstile = {
      render(el, o) { v.renders.push(o); if (turn) setTimeout(() => turn(o, 0), 5); else if (v.box !== null) setTimeout(() => o.callback(token()), 5); return 'w'; },
      reset() { v.resets += 1; if (turn) setTimeout(() => turn(v.renders[0], v.resets), 5); else setTimeout(() => v.renders[0].callback(token()), 5); },
      remove() {},
    };
    globalThis.window = { location: { origin: 'https://kf.test', search: '' }, setTimeout };
    const heard = new Set();
    v.hide = () => { document.visibilityState = 'hidden'; heard.forEach((f) => f()); };
    globalThis.CSS = { supports: () => false };
    globalThis.document = { visibilityState: 'visible', addEventListener: (_, f) => heard.add(f), removeEventListener: (_, f) => heard.delete(f), documentElement: { getAttribute: () => 'light' }, createElement: () => ({ remove() {} }), head: { appendChild(s) { v.scripts += 1; v.src = s.src; if (v.script === 'up') setTimeout(() => { window.turnstile = turnstile; s.onload(); }, 2); if (v.script === 'blocked') setTimeout(() => s.onerror(), 2); } } };
    globalThis.__kf = { pushed: [], supabase: client() };
    v.leave = human.placeHumanCheck({ el: {}, language: locale, theme: 'light', width: 317, onBox: (b) => v.box.push(b) });
    const rt = globalThis.__kfRt = { slots: [], i: 0 };
    const draw = () => { rt.i = 0; return Signup({ params: { locale } }); };
    const type = (name, value) => find(draw(), (n) => n.props?.name === name && n.props?.onChange).props.onChange({ target: { value } });
    type('name', 'Student'); type('email', email); type('password', PW); type('confirm-password', PW);
    v.idle = v.scripts;
    v.touch = () => find(draw(), (n) => typeof n.props?.onFocus === 'function' && String(n.props.className).includes('kf-card')).props.onFocus();
    v.press = () => find(draw(), (n) => n.type === 'form').props.onSubmit({ preventDefault() {} });
    v.submit = async () => v.press();
    v.text = () => { const all = []; (function walk(n) { if (n == null) return; if (typeof n === 'string') all.push(n); else if (Array.isArray(n)) n.forEach(walk); else if (typeof n === 'object') walk(n.props?.children); })(draw()); return all.join(' | '); };
    v.notice = () => find(draw(), (n) => n.props?.['data-kf-told'] === '');
    v.type = type;
    v.in = () => globalThis.__kf.pushed.length === 1;
    return v;
  };
  const E = en.auth.errors;
  const lines = () => logs.filter((l) => l.startsWith('[signup-check]')).length;
  const line = async (after) => { for (let i = 0; i < 300 && lines() === after; i++) await slow(20); return lines() > after ? lastOutcome() : {}; };
  const asked = (email) => signups.filter((s) => s.email === email);
  const loose = []; // a promise the page let go of may not fail
  process.on('unhandledRejection', (e) => loose.push(e));
  hook = 'on';
  let v = await visit({ email: mail('p1') });
  check(v.idle === 0, 'Cloudflare is not contacted before a field is touched');
  v.touch(); v.touch();
  await new Promise((r) => setTimeout(r, 30));
  const o = v.renders[0] ?? {};
  check(v.scripts === 1 && v.renders.length === 1 && v.src === 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit', `a touch loads Cloudflare's own script, once (${v.scripts}, ${v.src})`);
  check(o.sitekey === SITE && o.appearance === 'interaction-only' && o.language === 'en' && o.theme === 'light' && o.size === 'flexible', `the box is quiet, in the page's language and theme (${JSON.stringify({ a: o.appearance, l: o.language, t: o.theme, s: o.size })})`);
  cf.mode = 'slow-route';
  await v.submit();
  check(v.in() && users(mail('p1')) === 1 && asked(mail('p1')).length === 2, `watch, hook on: an ordinary student signs up, the page waiting once Supabase has refused (${asked(mail('p1')).map((s) => s.status).join()})`);
  v.leave();

  v = await visit({ email: mail('p1e'), mode: 'enforce' });
  await v.submit();
  check(v.in() && asked(mail('p1e')).length === 1, `enforce: one request, and the pass is there first (${asked(mail('p1e')).map((s) => s.status).join()})`);
  cf.mode = 'up';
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
  for (let i = 0; i < 200 && !v.renders.length; i++) await slow(10);
  v.renders[0]['before-interactive-callback']();
  for (let i = 0; i < 200 && !shown.length; i++) await slow(10); // watching: only once the hook has refused
  check(shown.join() === 'true' && v.renders[0].size === 'compact' && v.renders[0].theme === 'dark' && !v.in(), `a box that needs a tick is shown, compact at 360, and the sign-up waits (${shown.join()} ${v.renders[0].size})`);
  v.renders[0].callback(goodToken());
  await going;
  check(shown.join() === 'true,false' && v.in(), 'ticked: the box goes and the student is in');
  v.leave();

  // Too slow for one press: the check goes on, and its token serves the next press.
  v = await visit({ email: mail('p6') });
  v.box = null;
  await fast(10, v.submit);
  const early = v.resets;
  v.renders[0].callback(goodToken());
  await v.submit();
  check(early === 0 && v.in(), `a check slower than ten seconds is not thrown away: the next press uses it (${early} renewed)`);
  v.leave();

  hook = 'off';
  for (const page of ['watch', 'enforce']) for (const [label, opt, mode] of [['the script blocked', { script: 'blocked' }, 'up'], ['a refused token', { token: () => `rubbish.${RUN}` }, 'up'], ['our route down', {}, 'route-down'], ['Cloudflare down', {}, 'silent']]) {
    v = await visit({ email: mail(`off-${page}-${label.replace(/\W/g, '')}`), mode: page, ...opt });
    cf.mode = mode;
    let threw = null;
    const n0 = cf.sent.length;
    try { await v.submit(); } catch (e) { threw = e; }
    for (let i = 0; i < 100 && cf.sent.length === n0; i++) await slow(10);
    await slow(30);
    threw ??= loose.pop() ?? null;
    check(!threw && v.in(), `hook off, ${page}, ${label}: the student signs up as today${threw ? ` (${threw.message})` : ''}`);
    cf.mode = 'up';
    v.leave();
  }
  // ── what a watching page does and says, hook off
  const fails = (why) => (o) => o['error-callback'](why);
  let was = lines();
  v = await visit({ email: mail('w1') });
  v.box = null;
  await fast(25, async () => {
    await v.submit();
    check(v.in() && lines() === was, `watching: the sign-up does not wait for a check that never ends (${lines() - was} line(s) by then)`);
    const l = await line(was);
    check(l.outcome === 'no-token' && l.end === 'time' && l.mode === 'watch' && l.waitMs >= 30000 && l.waitMs < 40000 && l.scriptMs !== null, `and says so in the log 30 seconds later (${JSON.stringify(l)})`);
  });
  v.leave();

  was = lines();
  v = await visit({ email: mail('w2'), turn: fails(300030) });
  await fast(10, async () => {
    await v.submit();
    const l = await line(was);
    check(v.in() && l.outcome === 'no-token' && l.end === 'failed' && l.code === '300030' && l.fails === 2, `a check that fails: the log says why (${JSON.stringify(l)})`);
    check(v.renders[0].retry === 'never' && v.resets === 1, `after our own second try, not Cloudflare's (${v.renders[0].retry}, ${v.resets})`);
  });
  v.leave();

  was = lines();
  v = await visit({ email: mail('w3'), turn: (o, n) => (n ? o.callback(goodToken()) : o['error-callback'](600010)) });
  await fast(10, async () => {
    await v.submit();
    const l = await line(was);
    check(v.in() && l.outcome === 'pass' && l.end === 'token' && l.code === '600010' && l.fails === 1 && l.tokenMs >= 1000, `our own second try passes, and the log has both (${JSON.stringify(l)})`);
  });
  v.leave();

  was = lines();
  v = await visit({ email: mail('w4') });
  v.box = null;
  await v.submit();
  v.hide();
  let l = await line(was);
  check(l.end === 'left' && l.outcome === 'no-token' && cf.sent.at(-1).keepalive === true, `a student who leaves for the mail app: the line is sent at that moment, and outlives the page (${JSON.stringify(l)})`);
  v.leave();

  was = lines();
  v = await visit({ email: mail('w5'), mode: 'enforce', turn: fails('200500') });
  await fast(10, v.submit);
  l = await line(was);
  check(v.in() && l.outcome === 'script-blocked' && l.mode === 'hold' && l.waitMs < 9000, `enforce, the frame does not load: no wait after the second failure (${JSON.stringify(l)})`);
  v.leave();
  was = lines();
  v = await visit({ email: mail('w6'), mode: 'enforce', turn: fails('300010') });
  await fast(10, v.submit);
  l = await line(was);
  check(v.in() && l.end === 'failed' && l.waitMs < 9000, `enforce, the check fails: no wait after the second failure (${JSON.stringify(l)})`);
  v.leave();

  // A box that is asked for, then fails: nothing is left to tick, and nothing waits for a tick.
  const boxed = [];
  was = lines();
  v = await visit({ email: mail('w7'), mode: 'enforce', turn: (o) => { o['before-interactive-callback'](); setTimeout(() => o['error-callback']('600010'), 50); } });
  v.leave(); v.leave = human.placeHumanCheck({ el: {}, language: 'en', theme: 'light', width: 317, onBox: (b) => boxed.push(b) });
  await fast(10, v.submit);
  l = await line(was);
  check(v.in() && boxed.join() === 'true,false,true,false' && l.end === 'failed' && l.box === true && l.waitMs < 9000, `a box whose check fails is taken away (${boxed.join()} ${JSON.stringify(l)})`);
  v.leave();

  // ── 5. The second press, "Confirm email" ON ────────────────────────────────────────
  out('\n5. the second press, on an auth server that mails');
  const T = en.auth;
  const inbox = (x) => x.text().includes(T.checkInboxTitle) && x.text().includes(T.checkInboxBody) && !Object.values(E).some((e) => x.text().includes(e));
  const to = (email) => mails.filter((m) => m === email).length;
  hook = 'mail';
  const S = mail('s1');
  v = await visit({ email: S });
  await v.submit();
  check(inbox(v) && asked(S).length === 1 && to(S) === 1 && !v.in(), `the first press: one request, one mail, "check your inbox" (${asked(S).length}, ${to(S)})`);
  const first = v.notice()?.key;
  await v.submit();
  check(inbox(v) && asked(S).length === 1 && to(S) === 1, `the second press sends nothing and says the same (${asked(S).length} request(s), ${to(S)} mail(s))`);
  const seen = [];
  v.notice()?.props.ref?.({ focus: (o) => seen.push(`focus ${o?.preventScroll}`), scrollIntoView: (o) => seen.push(`into view ${o?.block}`) });
  check(v.notice()?.key !== first && seen.join() === 'focus true,into view center', `and the notice is brought back into view (${first} to ${v.notice()?.key}, ${seen.join()})`);
  v.type('email', ` ${S.toUpperCase()} `);
  await v.submit();
  check(inbox(v) && asked(S).length === 1, 'the same address in capital letters is the same address');
  v.type('email', mail('s2'));
  await v.submit();
  check(inbox(v) && asked(mail('s2')).length === 1 && to(mail('s2')) === 1, `another address still sends (${asked(mail('s2')).length}, ${to(mail('s2'))})`);
  v.leave();

  v = await visit({ email: S });
  await v.submit();
  const again = asked(S)[1] ?? {};
  check(again.status === 429 && /only request this after \d+ seconds/.test(again.body.msg ?? again.body.message) && inbox(v) && to(S) === 1, `after a reload: the server refuses, no mail, and the page says "check your inbox" (${again.status} "${again.body?.msg ?? again.body?.message}")`);
  await v.submit();
  check(inbox(v) && asked(S).length === 2, `and the press after that sends nothing (${asked(S).length})`);
  const now = Date.now;
  Date.now = () => now() + 61_000;
  try { await v.submit(); } finally { Date.now = now; }
  check(asked(S).length === 3, `after a minute the page asks again (${asked(S).length})`);
  v.leave();

  v = await visit({ email: mail('s3') });
  await (Promise.all([v.press(), v.press()]));
  check(inbox(v) && asked(mail('s3')).length === 1, `two presses at once are one request (${asked(mail('s3')).length})`);
  v.leave();

  // A box asked for and not ticked when the mail is already on its way.
  const boxes = [];
  was = lines();
  v = await visit({ email: mail('s4'), turn: (o) => o['before-interactive-callback']() });
  v.leave(); v.leave = human.placeHumanCheck({ el: {}, language: 'en', theme: 'light', width: 317, onBox: (b) => boxes.push(b) });
  v.touch();
  await slow(40);
  const open = boxes.join();
  await v.submit();
  l = await line(was);
  check(open === 'true' && boxes.join() === 'true,false' && inbox(v) && l.end === 'box' && l.box === true, `a box that waits for a tick does not hold the mail, and no box is left beside "check your inbox" (${boxes.join()} ${JSON.stringify(l)})`);
  v.leave();

  hook = 'full';
  let full = null;
  for (let i = 0; i < 4 && !full; i++) { const a = await signUp(mail(`fill${i}`)); if (a.error) full = a.error; }
  check(full?.code === again.body.error_code || full?.code === again.body.code, `the server gives both refusals one code (${full?.code}: "${full?.message}")`);
  v = await visit({ email: mail('s5') });
  await v.submit();
  check(v.text().includes(E.emailRateLimit) && !v.text().includes(T.checkInboxTitle) && to(mail('s5')) === 0, 'the hourly limit is still an error: no mail was sent and the page does not say so');
  await v.submit();
  check(asked(mail('s5')).length === 2 && v.text().includes(E.emailRateLimit), 'and the next press asks again');
  v.leave();

  await slow(100);
  check(!loose.length, `nothing the page let go of failed${loose.length ? `: ${loose[0]?.stack ?? loose[0]}` : ''}`);
  const told = logs.filter((l) => l.startsWith('[') && (l.includes(RUN) || l.includes('@')));
  check(logs.length > 10 && !told.length, `no address and no token in the log${told.length ? `: ${told[0]}` : ''}`);
}

// ── 6. Where it is, and its words ────────────────────────────────────────────────────
out('\n6. only on /signup, and the approved words');
{
  for (const f of ['src/app/[locale]/login/page.tsx', 'src/app/[locale]/forgot-password/page.tsx', 'src/app/[locale]/reset-password/page.tsx', 'src/app/[locale]/layout.tsx']) check(existsSync(resolvePath(ROOT, f)) && !/human-check|HumanCheck|turnstile/i.test(read(f)), `${f} does not use it`);
  const WANT = { en: ['25f8dcc996ec77ae4dbfa555cafe4a04', '391d5bae8bd9355840e7fa50c5198c14', 'b80e0b22104573e7b5fb72a04ef10b3a'], ar: ['65e42f0de3d9ce7788a70b20cc89be32', '3c86f545ee9ca792045d6c9409377d0d', '7e80bf25f1347d4f7ba5cd72a2a3d911'] };
  for (const [l, d] of [['en', en], ['ar', ar]]) check(JSON.stringify([d.auth.errors.check, d.auth.errors.checkBlocked, d.auth.checkBox].map(md5)) === JSON.stringify(WANT[l]), `${l}: the three strings are the approved ones`);
  const li = /<li><p>(<strong>Cloudflare<\/strong>.*?)<\/p><\/li>/.exec(read('src/app/[locale]/(site)/privacy/page.tsx'))?.[1] ?? '';
  check(md5(li.replace(/<[^>]+>/g, '')) === '054ef1d240712725c55f0a870f989a07' && li.includes('href="https://www.cloudflare.com/turnstile-privacy-policy/"'), '/privacy: the approved line, with Cloudflare\'s addendum linked');
  const rule = /We require each of them[^<.]*\./.exec(read('src/app/[locale]/(site)/privacy/page.tsx'))?.[0] ?? '';
  check(md5(rule) === 'e408a4c437eb26c339cba1188bf533da', '/privacy: the approved sentence above the list makes room for what an item says');
  // Both approved 2026-12-31 (docs/copy/ARABIC_STRINGS_app_v30.md), by the owner's md5.
  const priv = read('src/app/[locale]/(site)/privacy/page.tsx');
  const starts = /with an email address\. (This starts[^.]*\.) It receives/.exec(li)?.[1] ?? '';
  check(md5(starts) === '25cb55a9cf277b77a1f3621f386dced5', '/privacy: the approved sentence on when the check starts, second in Cloudflare\'s item');
  const kept = /<p className="mb-6" data-kf-privacy-signup-pass="">([^<]*)<\/p>/.exec(priv);
  check(md5(kept?.[1] ?? '') === '5f99e79f361cd4561f579aaaca71d486' && kept.index > priv.indexOf('How Long We Keep It') && !priv.slice(priv.indexOf('How Long We Keep It'), kept.index).includes('<h2', 20), '/privacy: the approved paragraph on the pass, under "How Long We Keep It"');
  // A build with no site key: nothing at all.
  const { spawnSync } = await import('node:child_process');
  const e = { ...process.env, KF_CHECK_PLANT: '' }; delete e.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const r = spawnSync(process.execPath, ['--experimental-strip-types', '--input-type=module', '-e', `let n=0;globalThis.fetch=async()=>{n++};const h=await import(${JSON.stringify(pathToFileURL(resolvePath(ROOT, CLIENT)).href)});h.placeHumanCheck({});h.startHumanCheck();await h.passHumanCheck('a@b.c');h.renewHumanCheck();h.closeHumanCheck();console.log(n,h.humanCheckHolds(),h.holdHumanCheck(),h.humanCheckOn,h.humanCheckBlocked())`], { env: e, encoding: 'utf8' });
  check(r.stdout.trim() === '0 false false false false', `no site key: no script, no request, nothing (${r.stdout.trim()}${r.status ? r.stderr.slice(0, 300) : ''})`);
}

proxy.close(); idp.close(); smtp.close();
out(`\n${passed} passed, ${failures.length} failed`);
if (!failures.length) out('PASS: with the hook on, a new email account needs a pass from the human check; Apple, sign-in and existing accounts never meet it; with it off, nothing changes.');
process.exit(failures.length ? 1 : 0);
