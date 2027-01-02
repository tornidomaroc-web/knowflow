/**
 * Executable proof: whatever address the server believes it was asked at, the
 * auth callback sends the student to the CONFIGURED one.
 *
 * THE FAULT. The callback built its redirects on `new URL(request.url).origin`.
 * On Vercel that is the public address. Behind any other proxy Next fills it
 * with the address the server listens on, so Google sign-in, the confirmation
 * link and the reset link all ended on `http://0.0.0.0:3000` or `localhost`.
 *
 * REAL HERE: `GET` of src/app/api/auth/callback/route.ts and `siteOrigin`. Only
 * `@/lib/supabase/route` is stubbed. Every arm of the callback is driven with
 * the listening address in `request.url` and a hostile Host header.
 *
 * --plant puts `request.url` back in the callback and must FAIL.
 *
 * Tier 0: no network, no credential, no database, no app.
 * Usage: node --experimental-strip-types scripts/verify-site-origin.mjs [--plant]
 */
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, resolve as resolvePath } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { installTsxHooks } from './lib/tsx-hooks.mjs';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
const CALLBACK = resolvePath(ROOT, 'src/app/api/auth/callback/route.ts');

if (process.argv.includes('--plant')) {
  const was = readFileSync(CALLBACK, 'utf8');
  const fixed = 'const origin = siteOrigin(request.url);';
  if (was.split(fixed).length !== 2) { console.error('the plant does not fit the callback'); process.exit(1); }
  let run;
  try {
    writeFileSync(CALLBACK, was.replace(fixed, 'const origin = new URL(request.url).origin;'));
    run = spawnSync(process.execPath, ['--experimental-strip-types', fileURLToPath(import.meta.url)], { encoding: 'utf8', env: process.env });
  } finally { writeFileSync(CALLBACK, was); }
  const red = run.status === 1 && /FAIL: \d+ problem/.test(run.stdout) && /0\.0\.0\.0:3000/.test(run.stdout);
  console.log(`PLANT request.url back in the callback: exit ${run.status}\n${run.stdout.split('\n').slice(0, 6).join('\n')}`);
  console.log(red ? 'PASS: the planted fault is caught.' : 'FAIL: the planted fault was NOT caught.');
  process.exit(red ? 0 : 1);
}

for (const k of ['SITE_ORIGIN', 'NEXT_PUBLIC_SITE_URL', 'VERCEL_ENV', 'VERCEL_URL', 'VERCEL_BRANCH_URL']) delete process.env[k];
installTsxHooks(ROOT, {
  'next/server': `export * from 'next/server.js';`,
  '@/lib/supabase/route': `
export function createRouteClient() {
  const s = globalThis.__kfAuthStub;
  return { supabase: { auth: { verifyOtp: async () => s, exchangeCodeForSession: async () => s } }, applyCookies: (res) => res };
}`,
});
const load = async (p) => import(pathToFileURL(resolvePath(ROOT, p)).href);
const failures = [];
let passed = 0;
const check = (ok, msg) => { if (ok) passed += 1; else failures.push(msg); };

// ── 1. Where the address comes from.
const { siteOrigin } = await load('src/lib/site-origin.ts');
const LIVE = 'https://tryknowflow.com';
for (const [env, want, why] of [
  [{}, LIVE, 'nothing set'],
  [{ VERCEL_ENV: 'production', VERCEL_URL: 'knowflow-abc.vercel.app' }, LIVE, 'Vercel production keeps the domain'],
  [{ VERCEL_ENV: 'preview', VERCEL_URL: 'knowflow-abc.vercel.app' }, 'https://knowflow-abc.vercel.app', 'a Vercel preview stays on itself'],
  [{ VERCEL_ENV: 'production', SITE_ORIGIN: 'https://web-1.example.run.app/' }, 'https://web-1.example.run.app', 'the temporary address, its slash dropped'],
]) check(siteOrigin('https://0.0.0.0:8080/x', env) === want, `siteOrigin, ${why}: ${siteOrigin('https://0.0.0.0:8080/x', env)}, want ${want}`);
{
  const env = { VERCEL_ENV: 'preview', VERCEL_URL: 'knowflow-abc.vercel.app', VERCEL_BRANCH_URL: 'knowflow-git-b.vercel.app' };
  check(siteOrigin('https://knowflow-git-b.vercel.app/x', env) === 'https://knowflow-git-b.vercel.app', 'siteOrigin: a preview asked at its branch address stays there');
  check(siteOrigin('https://evil.example/x', env) === 'https://knowflow-abc.vercel.app', 'siteOrigin: a preview never follows a third address');
  check(siteOrigin('https://knowflow-git-b.vercel.app/x', { ...env, VERCEL_ENV: 'production' }) === LIVE, 'siteOrigin: production never follows the branch address');
}
let threw = false;
try { siteOrigin(undefined, { SITE_ORIGIN: 'tryknowflow' }); } catch { threw = true; }
check(threw, 'siteOrigin: a malformed SITE_ORIGIN throws');

// ── 2. Every arm of the callback.
const { NextRequest } = await import('next/server.js');
const { GET } = await load('src/app/api/auth/callback/route.ts');
const OK = { data: { user: { id: 'u1', identities: [], created_at: '2026-09-01T00:00:00Z' } }, error: null };
const NO = { data: { user: null }, error: { code: 'otp_expired', status: 403, message: 'expired' } };
const ARMS = [
  ['Google sign-in', '?code=abc', OK, '/ar/dashboard'],
  ['Google sign-in that failed', '?code=abc', NO, '/ar/login'],
  ['the confirmation link', '?token_hash=a&type=signup', OK, '/ar/dashboard'],
  ['the reset link', '?token_hash=a&type=recovery', OK, '/ar/reset-password'],
  ['a dead reset link', '?token_hash=a&type=recovery', NO, '/ar/login'],
  ['an unknown type', '?token_hash=a&type=bogus', OK, '/ar/login'],
  ['a mail link GoTrue refused', '?error=access_denied&error_code=otp_expired', OK, '/ar/login'],
  ['the cancelled chooser', '?error=access_denied', OK, '/ar/login'],
  ['a provider error', '?error=server_error', OK, '/ar/login'],
  ['nothing to exchange', '', OK, '/ar/login'],
];
const say = [console.log, console.error];
for (const configured of [undefined, 'https://web-1.example.run.app']) {
  if (configured) process.env.SITE_ORIGIN = configured; else delete process.env.SITE_ORIGIN;
  const want = configured ?? LIVE;
  for (const at of ['http://0.0.0.0:3000', 'http://localhost:3000', 'https://tryknowflow.com']) {
    for (const [name, query, answer, path] of ARMS) {
      globalThis.__kfAuthStub = answer;
      console.log = () => {}; console.error = () => {};
      let res;
      try {
        res = await GET(new NextRequest(`${at}/api/auth/callback${query}`, { headers: { cookie: 'kf-locale=ar', host: 'evil.test', 'x-forwarded-host': 'evil.test', 'x-forwarded-proto': 'http' } }));
      } finally { [console.log, console.error] = say; }
      const to = res.headers.get('location') ?? '';
      check(res.status === 307 && to.split('?')[0] === `${want}${path}`, `${name}, asked at ${at}: ${res.status} ${to}, want 307 ${want}${path}`);
    }
  }
}

if (failures.length) {
  console.log(`FAIL: ${failures.length} problem(s), ${passed} passed`);
  for (const f of failures) console.log('  ! ' + f);
  process.exit(1);
}
console.log(`PASS: ${passed} checks. Every auth redirect goes to the configured address.`);
