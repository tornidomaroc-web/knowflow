/**
 * Executable proof for iOS 1.1 item 4d, server half, DATABASE part:
 * supabase/migrations/20261118_apple_subscriptions.sql on Supabase's own
 * postgres image with every migration of the manifest applied in order, and
 * PostgREST with a JWT secret made for the run (the harness of
 * scripts/verify-subscriptions-rls.mjs). Then the REAL handlers of both
 * Apple routes (src/lib/apple-iap/handlers.ts) write through the service
 * role, with a throwaway signing chain injected as the root (the routes
 * themselves pass only Apple Root CA - G3; scripts/verify-apple-iap.mjs
 * proves they refuse this chain), and the REAL readEntitlement reads under
 * RLS as each signed-in student.
 *
 *   1. the migration's own VERIFY query answers its twelve expected lines,
 *      and a second run of the migration changes nothing;
 *   2. grants and RLS: no student or anon write, no service-role DELETE, a
 *      student reads only their own rows, an entitled row without an end is
 *      refused by the table;
 *   3. POST /api/apple/iap/verify's handler: grant, replay, older JWS, wrong
 *      bundle / product / environment, foreign appAccountToken,
 *      forged signature, a subscription already another account's;
 *   4. POST /api/apple/notifications' handler: every type that changes
 *      access, in order, out of order, replayed; unknown types and TEST
 *      write nothing; wrong product / app id, forged outer or inner JWS,
 *      Sandbox off the allowlist, a deleted account;
 *   5. Paddle and Apple on one account: Pro from either, the later end, and
 *      the Paddle table byte-identical after every Apple write;
 *   6. a purchase with NO appAccountToken (offer code, win-back, promoted
 *      purchase, the App Store's own page): bound to the signed-in account
 *      when it is nobody's and that account is not Pro, by one of two
 *      accounts sending it at the same instant, and by nothing else. The
 *      same checks then run on copies of handlers.ts with one rule broken
 *      each (the old rule among them), and every copy must fail the checks
 *      of its own rule;
 *   7. the purchase's own event: the REAL writer (recordPurchase) puts one
 *      `purchase_succeeded` row in public.iap_events for each purchase, however
 *      it was saved (the press, a later opening, Restore, Apple's
 *      notification, all at once; subscribing again after a lapse; a count
 *      lost the first time), none for a renewal, a refusal or an ended
 *      subscription. Then on copies with one rule broken each, as in 6.
 *
 * KF_APPLE_PLANT=skip leaves the Apple migration out; the proof must then
 * FAIL (the CI job asserts it), so it cannot pass without the migration.
 *
 * Requires Docker and openssl. Usage:
 *   node --experimental-strip-types scripts/verify-apple-subscriptions-db.mjs
 */
import { createHmac, randomBytes } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, resolve as resolvePath } from 'node:path';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { pullPinned } from './lib/pinned-image.mjs';
import { installTsxHooks } from './lib/tsx-hooks.mjs';
import { makeAppleTestChain } from './lib/apple-test-chain.mjs';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
const PG = 'kf-apple-verify-pg';
const PREST = 'kf-apple-verify-prest';
const NET = 'kf-apple-verify-net';
const PORT = 3996; // 3999 entitlement-read, 3998 entitlement-rls; all may run at once.
const MIGRATION = '20261118_apple_subscriptions.sql';
const PLANT = process.env.KF_APPLE_PLANT ?? '';

// The SAME digests as scripts/gen-db-types.sh and verify-subscriptions-rls.mjs.
const PG_IMAGE = 'supabase/postgres@sha256:80d7b27c3e8d77cfa7226eee9508671796da214781ff15a35b3670d7ad5ee453';
const PREST_IMAGE = 'postgrest/postgrest:v16.4@sha256:d155c6718ed9a9f990d159a2ab7c0a3f16944dbb6d0a0344557421042acfe0df';

// Verbatim from supabase/auth migrations/20220224000811_update_auth_functions.up.sql,
// the one substitution verify-subscriptions-rls.mjs records and checks.
const GOTRUE_AUTH_UID = `
create or replace function auth.uid()
returns uuid
language sql stable
as $$
  select
  coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$$;`;

const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], ...opts });
const quiet = (cmd, args) => {
  try {
    return run(cmd, args);
  } catch {
    return '';
  }
};
const psqlAs = (user, sql) =>
  run('docker', ['exec', '-i', PG, 'psql', '-U', user, '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-qtA'], { input: sql });
const admin = (sql) => psqlAs('supabase_admin', sql);

function teardown() {
  quiet('docker', ['rm', '-f', PG, PREST]);
  quiet('docker', ['network', 'rm', NET]);
}
process.on('exit', teardown);

async function waitFor(label, probe, seconds = 120) {
  for (let i = 0; i < seconds; i++) {
    if (await probe()) return;
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`${label} did not become ready within ${seconds}s`);
}

const t0 = Date.now();
const since = () => `${((Date.now() - t0) / 1000).toFixed(1)}s`;

// --- the stack ---------------------------------------------------------------------
teardown();
console.log(`starting throwaway supabase/postgres + postgrest…${PLANT ? `  PLANT=${PLANT}` : ''}`);
run('docker', ['network', 'create', NET]);
const PG_RUN = pullPinned(PG_IMAGE);
const PREST_RUN = pullPinned(PREST_IMAGE);
run('docker', ['run', '-d', '--name', PG, '--network', NET, '-e', 'POSTGRES_PASSWORD=postgres', PG_RUN]);
const pgLogs = () => {
  const r = spawnSync('docker', ['logs', PG], { encoding: 'utf8' });
  return (r.stdout || '') + (r.stderr || '');
};
await waitFor('postgres', async () =>
  pgLogs().includes('init process complete') &&
  spawnSync('docker', ['exec', PG, 'pg_isready', '-h', '127.0.0.1', '-U', 'postgres', '-q']).status === 0);
console.log(`postgres ready (${since()})`);

const manifest = readFileSync(resolvePath(ROOT, 'supabase/migration-order.txt'), 'utf8')
  .split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l) => l.split(/\s+/));
let applied = 0;
for (const [file, action] of manifest) {
  if (action !== 'apply') continue;
  if (PLANT === 'skip' && file === MIGRATION) continue;
  psqlAs('postgres', readFileSync(resolvePath(ROOT, 'supabase/migrations', file), 'utf8'));
  applied += 1;
}
console.log(`applied ${applied} migrations (${since()})`);
if (!admin(`select pg_get_functiondef('auth.uid()'::regprocedure);`).includes('request.jwt.claims')) admin(GOTRUE_AUTH_UID);
admin(`alter role authenticator password 'testpw';`);

const JWT_SECRET = randomBytes(32).toString('hex'); // never printed, never stored
run('docker', ['run', '-d', '--name', PREST, '--network', NET, '-p', `${PORT}:3000`,
  '-e', `PGRST_DB_URI=postgres://authenticator:testpw@${PG}:5432/postgres`,
  '-e', 'PGRST_DB_SCHEMAS=public', '-e', 'PGRST_DB_ANON_ROLE=anon',
  '-e', `PGRST_JWT_SECRET=${JWT_SECRET}`, PREST_RUN]);
await waitFor('postgrest', async () => {
  try {
    return (await fetch(`http://localhost:${PORT}/subscriptions?select=status`)).status === 200;
  } catch {
    return false;
  }
});
console.log(`postgrest ready (${since()})`);

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function token(role, sub) {
  const head = b64({ alg: 'HS256', typ: 'JWT' });
  const body = b64({ role, aud: 'authenticated', ...(sub ? { sub } : {}), exp: Math.floor(Date.now() / 1000) + 3600 });
  return `${head}.${body}.${createHmac('sha256', JWT_SECRET).update(`${head}.${body}`).digest('base64url')}`;
}
const clientFor = (jwt, gate = null) =>
  createClient(`http://localhost:${PORT}`, 'verify-anon-key', {
    auth: { persistSession: false },
    global: {
      fetch: async (input, init = {}) => {
        const headers = new Headers(init.headers || {});
        headers.delete('apikey');
        if (jwt) headers.set('Authorization', `Bearer ${jwt}`);
        else headers.delete('Authorization');
        const held = gate ? await gate(String(input), init.method ?? 'GET') : null;
        if (held) return held;
        return fetch(String(input).replace('/rest/v1', ''), { ...init, headers });
      },
    },
  });

let pass = 0;
const failures = [];
function check(name, ok, detail = '') {
  if (ok) pass += 1;
  else failures.push(`${name}${detail ? `\n      ${detail}` : ''}`);
  console.log(`  ${ok ? 'OK  ' : 'FAIL'}  ${name}${!ok && detail ? `\n        ${detail}` : ''}`);
}

// --- 1. the migration's VERIFY query -----------------------------------------------------
console.log('');
console.log(`1. ${MIGRATION}: its VERIFY query and a second run:`);
const migSql = readFileSync(resolvePath(ROOT, 'supabase/migrations', MIGRATION), 'utf8');
const migLines = migSql.split(/\r?\n/);
const vStart = migLines.findIndex((l) => l.startsWith('-- VERIFY'));
const eStart = migLines.findIndex((l) => /^-- Expected rows \(\d+\):/.test(l));
const verifySql = migLines.slice(vStart + 1, eStart).map((l) => l.replace(/^-- ?/, '')).join('\n');
const expectedCount = Number(/\((\d+)\)/.exec(migLines[eStart])[1]);
const expected = [];
for (const l of migLines.slice(eStart + 1)) {
  const m = /^--\s{3}(\S+)\s*\|\s(.*)$/.exec(l);
  if (!m) break;
  expected.push(`${m[1]}|${m[2]}`);
}
const readVerify = () => {
  try {
    // As `postgres`, the role the owner runs it with in the SQL editor: its
    // search_path prints the foreign key as auth.users(id), as production will.
    return psqlAs('postgres', verifySql).trim().split('\n');
  } catch (error) {
    return [`ERROR ${String(error.stderr || error.message).split('\n')[0]}`];
  }
};
const got1 = readVerify();
console.log('    VERIFY on the fixture:');
for (const l of got1) console.log('      ' + l);
check(`the expected block lists ${expectedCount} rows`, expected.length === expectedCount, `${expected.length} parsed`);
check('the VERIFY query answers exactly the expected rows, in order', JSON.stringify(got1) === JSON.stringify(expected),
  `missing: ${expected.filter((l) => !got1.includes(l)).join(' ; ')}\n        extra: ${got1.filter((l) => !expected.includes(l)).join(' ; ')}`);
let rerun = null;
if (PLANT !== 'skip') {
  try {
    psqlAs('postgres', migSql);
  } catch (error) {
    rerun = String(error.stderr || error.message).split('\n')[0];
  }
}
check('a second run of the migration succeeds and the VERIFY answer is unchanged (idempotent)', rerun === null && JSON.stringify(readVerify()) === JSON.stringify(got1), rerun ?? '');

// --- fixture users -------------------------------------------------------------------------
const U = {
  A: '0000000a-0000-4000-8000-0000000a991e', // buys in the app
  B: '0000000b-0000-4000-8000-0000000a991e', // Paddle and Apple
  C: '0000000c-0000-4000-8000-0000000a991e', // reviewer / TestFlight: on the Sandbox allowlist
  D: '0000000d-0000-4000-8000-0000000a991e', // another student
};
const GONE = '0000000e-0000-4000-8000-0000000a991e'; // never in auth.users: a deleted account
for (const [k, id] of Object.entries(U)) admin(`insert into auth.users (id, email) values ('${id}', '${k.toLowerCase()}-apple@example.invalid');`);

const service = clientFor(token('service_role'));
const asUser = (id) => clientFor(token('authenticated', id));
const anon = clientFor(null);
const appleSnap = () => admin(`select coalesce(md5(string_agg(t::text, ',' order by id)), 'empty') from public.apple_subscriptions t;`).trim();
const paddleSnap = () => admin(`select coalesce(md5(string_agg(t::text, ',' order by id)), 'empty') from public.subscriptions t;`).trim();
const rowOf = (otid) => {
  const out = admin(`select user_id || '|' || status || '|' || coalesce(to_char(expires_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), '-') || '|' || environment || '|' || last_transaction_id from public.apple_subscriptions where original_transaction_id = '${otid}';`).trim();
  if (!out) return null;
  const [user_id, status, expires_at, environment, last_transaction_id] = out.split('|');
  return { user_id, status, expires_at, environment, last_transaction_id };
};

// --- the real modules ----------------------------------------------------------------------
installTsxHooks(ROOT, {
  '@/lib/supabase/server':
    'export async function createClient(){throw new Error("this proof calls readEntitlement and the handlers, not the routes")}',
});
const imp = (p) => import(pathToFileURL(resolvePath(ROOT, p)).href);
const { readEntitlement } = await imp('src/lib/entitlement.ts');
let handlers;
try {
  handlers = await imp('src/lib/apple-iap/handlers.ts');
} catch (error) {
  check('src/lib/apple-iap/handlers.ts loads', false, error.message);
}

const chain = makeAppleTestChain();
let clock = Date.now() + 120000; // the chain was made a moment ago; see verify-apple-iap.mjs
const deps = {
  admin: service,
  roots: [chain.root],
  sandboxUserIds: new Set([U.C]),
  now: () => clock,
  onPurchase: () => {}, // section 7 puts the real writer here
};
const DAY = 86400000;
const iso = (ms) => new Date(ms).toISOString();
let seq = 0;
const tx = (over = {}) => ({
  transactionId: String(3000000000000000 + ++seq),
  originalTransactionId: '2000000000000a01',
  bundleId: 'com.knowflow.app',
  productId: 'com.knowflow.app.pro.monthly',
  purchaseDate: clock - 60000,
  originalPurchaseDate: clock - 60000,
  expiresDate: clock + 30 * DAY,
  quantity: 1,
  type: 'Auto-Renewable Subscription',
  appAccountToken: U.A,
  inAppOwnershipType: 'PURCHASED',
  signedDate: clock - 1000,
  environment: 'Production',
  ...over,
});
const tier = async (id) => readEntitlement(asUser(id), id);

// --- 2. grants and RLS --------------------------------------------------------------------
console.log('');
console.log('2. grants and RLS on apple_subscriptions:');
{
  const seed = await service.from('apple_subscriptions').insert({
    user_id: U.D, original_transaction_id: 'seed-d', product_id: 'com.knowflow.app.pro.monthly', environment: 'Production',
    status: 'expired', expires_at: iso(clock - DAY), last_transaction_id: 'seed-d', last_signed_at: iso(clock - 10 * DAY),
  }).select('id');
  check('service_role INSERTs a row (the routes\' writer)', !seed.error && seed.data?.length === 1, seed.error?.message ?? '');
  const before = appleSnap();
  const refused = async (name, attempt) => {
    const res = await attempt();
    check(name, res.error?.code === '42501' && appleSnap() === before, res.error ? `${res.error.code} ${res.error.message}` : 'no error');
  };
  await refused('D INSERTs an active row for himself: 42501', () => asUser(U.D).from('apple_subscriptions').insert({ user_id: U.D, original_transaction_id: 'x', product_id: 'p', environment: 'Production', status: 'active', expires_at: iso(clock + DAY), last_transaction_id: 'x', last_signed_at: iso(clock) }));
  await refused('D UPDATEs his own row to active: 42501', () => asUser(U.D).from('apple_subscriptions').update({ status: 'active', expires_at: iso(clock + DAY) }).eq('user_id', U.D).select());
  await refused('D DELETEs his own row: 42501', () => asUser(U.D).from('apple_subscriptions').delete().eq('user_id', U.D).select());
  await refused('anon SELECTs: 42501 (no grant at all)', () => anon.from('apple_subscriptions').select('id'));
  await refused('anon INSERTs: 42501', () => anon.from('apple_subscriptions').insert({ user_id: U.D }));
  await refused('service_role DELETEs: 42501 (the server never removes a row)', () => service.from('apple_subscriptions').delete().eq('user_id', U.D).select());
  let r = await asUser(U.D).from('apple_subscriptions').select('user_id');
  check('D reads exactly his own row', !r.error && r.data.length === 1 && r.data[0].user_id === U.D, r.error?.message ?? JSON.stringify(r.data));
  r = await asUser(U.A).from('apple_subscriptions').select('user_id');
  check("A reads nothing of D's", !r.error && r.data.length === 0, r.error?.message ?? JSON.stringify(r.data));
  r = await service.from('apple_subscriptions').insert({ user_id: U.D, original_transaction_id: 'no-end', product_id: 'p', environment: 'Production', status: 'active', expires_at: null, last_transaction_id: 'x', last_signed_at: iso(clock) });
  check('an active row with no end is refused by the table itself: 23514', r.error?.code === '23514', r.error ? `${r.error.code} ${r.error.message}` : 'no error');
  r = await service.from('apple_subscriptions').insert({ user_id: U.D, original_transaction_id: 'xcode', product_id: 'p', environment: 'Xcode', status: 'expired', last_transaction_id: 'x', last_signed_at: iso(clock) });
  check("environment 'Xcode' is refused by the table: 23514", r.error?.code === '23514', r.error ? `${r.error.code}` : 'no error');
}

if (!handlers) {
  console.log(`\n${pass} passed, ${failures.length} failed`);
  for (const f of failures) console.log('  ! ' + f);
  process.exit(1);
}
const { verifyPurchase, handleNotification } = handlers;

// --- 3. the verify handler --------------------------------------------------------------
console.log('');
console.log('3. POST /api/apple/iap/verify (verifyPurchase), as A:');
const buy = async (userId, payload, opts) => verifyPurchase({ userId, signedTransaction: chain.sign(payload, opts) }, deps);
const OT = '2000000000000a01';
const firstTx = tx({ expiresDate: clock + 30 * DAY, signedDate: clock - 5000 });
let res = await buy(U.A, firstTx);
let row = rowOf(OT);
check('a verified Production purchase with A\'s appAccountToken: 200, Pro until its expiresDate, row active for A',
  res.status === 200 && res.body.tier === 'pro' && res.body.expiresAt?.startsWith(iso(firstTx.expiresDate).slice(0, 19)) && row?.status === 'active' && row.user_id === U.A,
  `${res.status} ${JSON.stringify(res.body)} row ${JSON.stringify(row)}`);
let ent = await tier(U.A);
check("A's own entitlement read (RLS, the app's next page) is Pro", ent.tier === 'pro', JSON.stringify(ent));
let snap = appleSnap();
res = await verifyPurchase({ userId: U.A, signedTransaction: chain.sign(firstTx) }, deps);
check('the same transaction again (a resend, Restore Purchases): 200, applied false, row unchanged', res.status === 200 && res.body.applied === false && res.body.tier === 'pro' && appleSnap() === snap, JSON.stringify(res.body));
res = await buy(U.A, tx({ signedDate: clock - 9000, expiresDate: clock - DAY }));
check('an OLDER signed transaction (expired) does not overwrite the newer state: applied false, still Pro', res.body.applied === false && appleSnap() === snap && (await tier(U.A)).tier === 'pro', JSON.stringify(res.body));
const refusedBuy = async (name, userId, payload, wantStatus, wantError, opts) => {
  const r = await buy(userId, payload, opts);
  check(name, r.status === wantStatus && r.body.error === wantError && appleSnap() === snap, `${r.status} ${JSON.stringify(r.body)}`);
};
await refusedBuy('another bundle: 422 not-pro-product, nothing written', U.A, tx({ bundleId: 'com.other.app', signedDate: clock }), 422, 'not-pro-product');
await refusedBuy('another product: 422 not-pro-product', U.A, tx({ productId: 'com.knowflow.app.pro.yearly', signedDate: clock }), 422, 'not-pro-product');
await refusedBuy('Sandbox for A (not on the allowlist): 403 environment-not-allowed', U.A, tx({ environment: 'Sandbox', signedDate: clock }), 403, 'environment-not-allowed');
await refusedBuy("D sends A's transaction (appAccountToken is A): 403 not-this-account", U.D, tx({ signedDate: clock }), 403, 'not-this-account');
await refusedBuy('a forged signature: 400 unverified', U.A, tx({ signedDate: clock }), 400, 'unverified', { key: 'stranger' });
await refusedBuy("D's token on A's original transaction: 409 other-account (a subscription never moves)", U.D, tx({ appAccountToken: U.D, signedDate: clock }), 409, 'other-account');
check("A's row still belongs to A", rowOf(OT)?.user_id === U.A);
res = await buy(U.C, tx({ originalTransactionId: '2000000000000c01', appAccountToken: U.C, environment: 'Sandbox', signedDate: clock - 2000 }));
check('Sandbox for C (on the allowlist, the reviewer or TestFlight account): 200 Pro, row environment Sandbox',
  res.status === 200 && res.body.tier === 'pro' && rowOf('2000000000000c01')?.environment === 'Sandbox', JSON.stringify(res.body));

// --- 4. notifications ----------------------------------------------------------------------
console.log('');
console.log('4. POST /api/apple/notifications (handleNotification), on A\'s subscription:');
let nseq = 0;
const notify = (type, subtype, txPayload, { signedDate, status, renewal, data = {}, outerKey, innerKey } = {}, h = handlers, using = deps) => {
  const n = {
    notificationType: type,
    ...(subtype ? { subtype } : {}),
    notificationUUID: `6f1d2c3b-0000-4000-8000-${String(++nseq).padStart(12, '0')}`,
    version: '2.0',
    signedDate,
    data: {
      appAppleId: 6820418649,
      bundleId: 'com.knowflow.app',
      environment: txPayload.environment,
      signedTransactionInfo: chain.sign(txPayload, innerKey ? { key: innerKey } : {}),
      ...(renewal ? { signedRenewalInfo: chain.sign({ originalTransactionId: txPayload.originalTransactionId, signedDate: txPayload.signedDate, ...renewal }) } : {}),
      ...(status !== undefined ? { status } : {}),
      ...data,
    },
  };
  return h.handleNotification(chain.sign(n, outerKey ? { key: outerKey } : {}), using);
};
let T = clock - 500; // notification signedDates climb from here
const next = () => (T += 1);
const state = () => rowOf(OT);
const expectRow = async (name, r, wantStatus, wantTier, wantApplied = true) => {
  const s = state();
  const e = await tier(U.A);
  check(name, r.status === 200 && r.body.applied === wantApplied && s?.status === wantStatus && e.tier === wantTier,
    `${r.status} ${JSON.stringify(r.body)} row ${s?.status} tier ${e.tier}`);
};

const renewExp = clock + 60 * DAY;
let r = await notify('DID_RENEW', null, tx({ expiresDate: renewExp }), { signedDate: next(), status: 1 });
await expectRow('DID_RENEW: active, the new period end', r, 'active', 'pro');
check('the row\'s end moved to the renewal\'s expiresDate', state()?.expires_at === iso(renewExp), state()?.expires_at);
snap = appleSnap();
r = await notify('DID_CHANGE_RENEWAL_STATUS', 'AUTO_RENEW_DISABLED', tx({ expiresDate: renewExp }), { signedDate: next() });
check('DID_CHANGE_RENEWAL_STATUS without data.status: 200, nothing written (says nothing about access)', r.status === 200 && r.body.applied === false && appleSnap() === snap, JSON.stringify(r.body));
const graceEnd = clock + 75 * DAY;
r = await notify('DID_FAIL_TO_RENEW', 'GRACE_PERIOD', tx({ expiresDate: clock - 1000 }), { signedDate: next(), status: 4, renewal: { gracePeriodExpiresDate: graceEnd } });
await expectRow('DID_FAIL_TO_RENEW/GRACE_PERIOD: grace_period, still Pro', r, 'grace_period', 'pro');
check('in grace, Pro runs to gracePeriodExpiresDate', state()?.expires_at === iso(graceEnd) && (await tier(U.A)).expiresAt?.startsWith(iso(graceEnd).slice(0, 19)), state()?.expires_at);
r = await notify('GRACE_PERIOD_EXPIRED', null, tx({ expiresDate: clock - 1000 }), { signedDate: next(), status: 3 });
await expectRow('GRACE_PERIOD_EXPIRED: billing_retry, free', r, 'billing_retry', 'free');
r = await notify('DID_FAIL_TO_RENEW', null, tx({ expiresDate: clock - 1000 }), { signedDate: next() });
await expectRow('DID_FAIL_TO_RENEW (no grace), no data.status: billing_retry, free', r, 'billing_retry', 'free');
r = await notify('DID_RENEW', 'BILLING_RECOVERY', tx({ expiresDate: renewExp }), { signedDate: next(), status: 1 });
await expectRow('DID_RENEW/BILLING_RECOVERY: active again, Pro', r, 'active', 'pro');
const tExpired = next() + 5;
const tStaleRenew = next();
r = await notify('EXPIRED', 'VOLUNTARY', tx({ expiresDate: clock - 1000 }), { signedDate: tExpired, status: 2 });
await expectRow('EXPIRED/VOLUNTARY: expired, free', r, 'expired', 'free');
snap = appleSnap();
r = await notify('DID_RENEW', null, tx({ expiresDate: renewExp }), { signedDate: tStaleRenew, status: 1 });
check('OUT OF ORDER: a DID_RENEW signed BEFORE the EXPIRED, delivered after it: not applied, still expired, still free',
  r.status === 200 && r.body.applied === false && appleSnap() === snap && (await tier(U.A)).tier === 'free', JSON.stringify(r.body));
T = tExpired;
const expiredAgain = { signedDate: tExpired, status: 2 };
r = await notify('EXPIRED', 'VOLUNTARY', tx({ expiresDate: clock - 1000 }), expiredAgain);
check('REPLAY: the EXPIRED again with the same signedDate: applied false, row byte-identical', r.body.applied === false && appleSnap() === snap, JSON.stringify(r.body));
r = await notify('SUBSCRIBED', 'RESUBSCRIBE', tx({ expiresDate: renewExp }), { signedDate: next(), status: 1 });
await expectRow('SUBSCRIBED/RESUBSCRIBE: active, Pro', r, 'active', 'pro');
r = await notify('REFUND', null, tx({ expiresDate: renewExp, revocationDate: clock - 100, revocationReason: 0 }), { signedDate: next(), status: 5 });
await expectRow('REFUND (revocationDate set): refunded, free at once though expiresDate is ahead', r, 'refunded', 'free');
r = await notify('REFUND_REVERSED', null, tx({ expiresDate: renewExp }), { signedDate: next(), status: 1 });
await expectRow('REFUND_REVERSED: active, Pro', r, 'active', 'pro');
r = await notify('REVOKE', null, tx({ expiresDate: renewExp, revocationDate: clock - 50 }), { signedDate: next(), status: 5 });
await expectRow('REVOKE: revoked, free', r, 'revoked', 'free');
r = await notify('OFFER_REDEEMED', 'RESUBSCRIBE', tx({ expiresDate: renewExp }), { signedDate: next(), status: 1 });
await expectRow('OFFER_REDEEMED: active, Pro', r, 'active', 'pro');
snap = appleSnap();
const nothing = async (name, promise, wantStatus = 200) => {
  const x = await promise;
  check(name, x.status === wantStatus && (x.body.applied === false || x.body.error) && appleSnap() === snap, `${x.status} ${JSON.stringify(x.body)}`);
};
await nothing('an unknown type carrying data.status=1: logged, nothing written, nothing granted', notify('A_TYPE_APPLE_ADDS_LATER', null, tx({ productId: 'com.knowflow.app.pro.monthly' }), { signedDate: next(), status: 1 }));
await nothing('CONSUMPTION_REQUEST: nothing written', notify('CONSUMPTION_REQUEST', null, tx(), { signedDate: next(), status: 1 }));
await nothing('TEST: nothing written', notify('TEST', null, tx(), { signedDate: next() }));
await nothing('another product: nothing written', notify('EXPIRED', null, tx({ productId: 'com.knowflow.app.other' }), { signedDate: next(), status: 2 }));
await nothing('a Production notification for another app id: nothing written', notify('EXPIRED', null, tx(), { signedDate: next(), status: 2, data: { appAppleId: 1 } }));
await nothing('another bundle in the notification: nothing written', notify('EXPIRED', null, tx(), { signedDate: next(), status: 2, data: { bundleId: 'com.other.app' } }));
await nothing('a forged outer signedPayload: 400', notify('EXPIRED', null, tx(), { signedDate: next(), status: 2, outerKey: 'stranger' }), 400);
await nothing('a genuine outer payload around a forged signedTransactionInfo: 400', notify('EXPIRED', null, tx(), { signedDate: next(), status: 2, innerKey: 'stranger' }), 400);
await nothing('version 1 shape (no version 2.0): nothing written', handleNotification(chain.sign({ notificationType: 'EXPIRED', signedDate: next(), data: {} }), deps));
await nothing('Sandbox EXPIRED on A\'s row (A not on the allowlist): nothing written', notify('EXPIRED', null, tx({ environment: 'Sandbox', originalTransactionId: OT }), { signedDate: next(), status: 2 }));
check('after all of that, A is still Pro', (await tier(U.A)).tier === 'pro');

console.log('');
console.log('   new subscriptions learned from a notification:');
r = await notify('SUBSCRIBED', 'INITIAL_BUY', tx({ originalTransactionId: '2000000000000d01', appAccountToken: U.D }), { signedDate: next(), status: 1 });
check('SUBSCRIBED for a subscription with no row yet: inserted for the appAccountToken\'s account (D), Pro',
  r.body.applied === true && rowOf('2000000000000d01')?.user_id === U.D && (await tier(U.D)).tier === 'pro', JSON.stringify(r.body));
snap = appleSnap();
await nothing('SUBSCRIBED with no row and no appAccountToken: nothing written', notify('SUBSCRIBED', 'INITIAL_BUY', tx({ originalTransactionId: '2000000000000f01', appAccountToken: undefined }), { signedDate: next(), status: 1 }));
await nothing('SUBSCRIBED for a deleted account (token not in auth.users): 200, nothing written (FK)', notify('SUBSCRIBED', 'INITIAL_BUY', tx({ originalTransactionId: '2000000000000e01', appAccountToken: GONE }), { signedDate: next(), status: 1 }));
r = await notify('DID_RENEW', null, tx({ originalTransactionId: '2000000000000c01', appAccountToken: U.C, environment: 'Sandbox', expiresDate: clock + 5 * 60000 }), { signedDate: next(), status: 1 });
check('Sandbox DID_RENEW on C\'s row (allowlisted): applied', r.body.applied === true && rowOf('2000000000000c01')?.status === 'active', JSON.stringify(r.body));

// --- 5. Paddle and Apple on one account ------------------------------------------------------
console.log('');
console.log('5. Paddle and Apple on one account (B):');
const paddleEnd = iso(clock + 20 * DAY);
admin(`insert into public.subscriptions (user_id, paddle_subscription_id, paddle_customer_id, status, current_period_end, updated_at)
  values ('${U.B}', 'sub_b_apple_proof', 'ctm_b', 'active', '${paddleEnd}', '${iso(clock - DAY)}');`);
let paddle = paddleSnap();
const OB = '2000000000000b01';
const bTx = (over) => tx({ originalTransactionId: OB, appAccountToken: U.B, ...over });
r = await notify('SUBSCRIBED', 'INITIAL_BUY', bTx({ expiresDate: clock + 40 * DAY }), { signedDate: next(), status: 1 });
ent = await tier(U.B);
check('Paddle active (20 days) + Apple active (40 days): Pro until the later, Apple\'s', ent.tier === 'pro' && ent.expiresAt?.startsWith(iso(clock + 40 * DAY).slice(0, 19)), JSON.stringify(ent));
r = await notify('EXPIRED', 'VOLUNTARY', bTx({ expiresDate: clock - 1000 }), { signedDate: next(), status: 2 });
ent = await tier(U.B);
check('Apple EXPIRED: still Pro through Paddle, until Paddle\'s end', ent.tier === 'pro' && ent.expiresAt?.startsWith(paddleEnd.slice(0, 19)), JSON.stringify(ent));
check('the Paddle row is byte-identical after both Apple writes', paddleSnap() === paddle);
admin(`update public.subscriptions set status = 'canceled', updated_at = '${iso(clock)}' where paddle_subscription_id = 'sub_b_apple_proof';`);
paddle = paddleSnap();
r = await notify('SUBSCRIBED', 'RESUBSCRIBE', bTx({ expiresDate: clock + 30 * DAY }), { signedDate: next(), status: 1 });
ent = await tier(U.B);
check('Paddle canceled + Apple active: Pro through Apple', ent.tier === 'pro' && ent.expiresAt?.startsWith(iso(clock + 30 * DAY).slice(0, 19)), JSON.stringify(ent));
r = await notify('REFUND', null, bTx({ expiresDate: clock + 30 * DAY, revocationDate: clock }), { signedDate: next(), status: 5 });
ent = await tier(U.B);
check('Paddle canceled + Apple refunded: free', ent.tier === 'free', JSON.stringify(ent));
check('the Paddle row is byte-identical after every Apple write', paddleSnap() === paddle);
const paddleRows = admin(`select count(*) from public.subscriptions;`).trim();
check('no Apple event ever wrote to public.subscriptions (one row, the one this proof inserted)', paddleRows === '1', paddleRows);
const resA = await verifyPurchase({ userId: U.B, signedTransaction: chain.sign(bTx({ signedDate: next(), expiresDate: clock + 30 * DAY, revocationDate: clock })) }, deps);
check("B resends the refunded transaction (signed after the refund, so it carries revocationDate): 200, revoked, the whole entitlement free", resA.status === 200 && resA.body.tier === 'free', JSON.stringify(resA.body));

// --- 6. a purchase that names no account -----------------------------------------------------
/**
 * Every check of this section, on the handlers given, with students and
 * subscriptions of its own. Returns the checks by rule; prints nothing.
 */
const RACES = 12;
let world = 0;
async function noTokenChecks(h, races = RACES) {
  const w = String(++world).padStart(4, '0');
  const uid = (n) => `000000${String(n).padStart(2, '0')}-${w}-4000-8000-0000000a991e`;
  const ot = (n) => `4000${w}${String(n).padStart(8, '0')}`;
  const [S1, S2, S3, S4, S5, S6] = [1, 2, 3, 4, 5, 6].map(uid);
  const racers = Array.from({ length: races * 2 }, (_, i) => uid(10 + i));
  admin(`insert into auth.users (id, email) values ${[S1, S2, S3, S4, S5, S6, ...racers].map((id) => `('${id}', '${id}@example.invalid')`).join(',')};`);

  const out = [];
  const add = (rule, name, ok, detail = '') => out.push({ rule, name, ok: !!ok, detail });
  const lines = [];
  const quiet = []; // every line written while a purchase with no token was handled
  const real = { log: console.log, warn: console.warn, error: console.error };
  const capture = async (fn) => {
    for (const k of Object.keys(real)) console[k] = (...a) => lines.push(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '));
    try {
      return await fn();
    } finally {
      Object.assign(console, real);
    }
  };
  /** One POST of a transaction; `tags` are the kf- lines it wrote. */
  const send = async (userId, payload, using = deps) => {
    const from = lines.length;
    const r = await capture(() => h.verifyPurchase({ userId, signedTransaction: chain.sign(payload) }, using));
    const wrote = lines.slice(from);
    if (payload.appAccountToken === undefined) quiet.push(...wrote);
    return { ...r, wrote, tags: wrote.map((l) => /"tag":"(kf-iap-bind-[a-z-]+)"/.exec(l)?.[1]).filter(Boolean) };
  };
  const tell = (type, subtype, payload, opts) => capture(() => notify(type, subtype, payload, opts, h));
  const free = (otid, over = {}) => tx({ originalTransactionId: otid, appAccountToken: undefined, ...over });
  const show = (r) => `${r.status} ${JSON.stringify(r.body)} ${r.tags ?? ''}`;
  const is = (r, status, error) => r.status === status && r.body.error === error;
  // Read as the service role, not through `docker exec`: this section runs a dozen times.
  const row = async (otid) => (await service.from('apple_subscriptions').select('*').eq('original_transaction_id', otid)).data?.[0] ?? null;
  const rowText = async (otid) => JSON.stringify(await row(otid));
  const endOf = async (otid) => new Date((await row(otid))?.expires_at ?? 0).getTime();

  // a. nobody's, live, and the account is free
  const mine = free(ot(1), { signedDate: clock - 9000 });
  let r = await send(S1, mine);
  add('a', 'nobody\'s subscription, a free account: 200 Pro, the row is this account\'s', r.status === 200 && r.body.applied === true && r.body.tier === 'pro' && (await row(ot(1)))?.user_id === S1 && (await row(ot(1)))?.status === 'active', show(r));
  add('g', 'it logs kf-iap-bind-done once', String(r.tags) === 'kf-iap-bind-done', String(r.tags));
  add('a', 'that student\'s own read (RLS, the next page) is Pro', (await tier(S1)).tier === 'pro');
  r = await send(S1, mine);
  add('a', 'sent again by the same account (Restore, the next launch): 200, still Pro, nothing written', r.status === 200 && r.body.applied === false && r.body.tier === 'pro', show(r));
  add('g', 'it logs kf-iap-bind-own once', String(r.tags) === 'kf-iap-bind-own', String(r.tags));
  const later = clock + 61 * DAY;
  r = await send(S1, free(ot(1), { signedDate: clock - 8000, expiresDate: later }));
  add('a', 'its renewal, sent by the app with no token: applied though the account is Pro already', r.status === 200 && r.body.applied === true && (await endOf(ot(1))) === later, show(r));

  // a, narrowed: a transaction that gives nothing claims nothing
  r = await send(S5, free(ot(2), { expiresDate: clock - DAY }));
  add('live', 'nobody\'s but EXPIRED: 200, not applied, free, and still nobody\'s', r.status === 200 && r.body.applied === false && r.body.tier === 'free' && (await row(ot(2))) === null, show(r));
  add('g', 'it logs kf-iap-bind-not-live once', String(r.tags) === 'kf-iap-bind-not-live', String(r.tags));
  r = await send(S5, free(ot(3), { revocationDate: clock - 100 }));
  add('live', 'nobody\'s but REVOKED: the same', r.status === 200 && r.body.applied === false && (await row(ot(3))) === null, show(r));
  r = await send(S6, free(ot(2), { appAccountToken: S6 }));
  add('live', 'so whoever then subscribes again from that Apple Account, in the app, gets Pro', r.status === 200 && r.body.tier === 'pro' && (await row(ot(2)))?.user_id === S6, show(r));

  // b. another account's token
  r = await send(S2, free(ot(4), { appAccountToken: S1 }));
  add('b', 'another account\'s token, nobody\'s row: 403 not-this-account, nothing written', is(r, 403, 'not-this-account') && (await row(ot(4))) === null, show(r));

  // c. another account's subscription
  let before = await rowText(ot(1));
  r = await send(S2, free(ot(1), { signedDate: clock - 7000 }));
  add('c', 'another account\'s row, NO token, a newer JWS: 409 other-account, the row byte-identical', is(r, 409, 'other-account') && before !== 'null' && (await rowText(ot(1))) === before, show(r));
  add('g', 'it logs kf-iap-bind-other-account once', String(r.tags) === 'kf-iap-bind-other-account', String(r.tags));
  await send(S6, free(ot(5), { appAccountToken: S6, signedDate: clock - 9000 }));
  before = await rowText(ot(5));
  r = await send(S2, free(ot(5), { appAccountToken: S2, signedDate: clock - 7000 }));
  add('c-token', 'another account\'s row, this account\'s token: 409 other-account, the row byte-identical', is(r, 409, 'other-account') && before !== 'null' && (await rowText(ot(5))) === before, show(r));

  // d. an account that is Pro already
  admin(`insert into public.subscriptions (user_id, paddle_subscription_id, status, current_period_end) values ('${S3}', 'sub_${S3}', 'active', '${iso(clock + 20 * DAY)}');`);
  const waiting = free(ot(6));
  r = await send(S3, waiting);
  add('d', 'Pro from Paddle: 409 already-pro, still nobody\'s', is(r, 409, 'already-pro') && (await row(ot(6))) === null, show(r));
  add('g', 'it logs kf-iap-bind-already-pro once', String(r.tags) === 'kf-iap-bind-already-pro', String(r.tags));
  r = await send(S1, free(ot(7)));
  add('d', 'Pro from Apple: a second subscription is 409 already-pro, still nobody\'s', is(r, 409, 'already-pro') && (await row(ot(7))) === null, show(r));
  admin(`update public.subscriptions set status = 'canceled' where user_id = '${S3}';`);
  r = await send(S3, waiting);
  add('d', 'the same transaction once that Pro has ended (the next launch): 200 Pro, bound', r.status === 200 && r.body.tier === 'pro' && (await row(ot(6)))?.user_id === S3, show(r));
  const breaking = (verb, part) =>
    clientFor(token('service_role'), async (url, method) => {
      if (method !== verb || !url.includes(part)) return null;
      return new Response('{"code":"XX000","message":"planted"}', { status: 500, headers: { 'content-type': 'application/json' } });
    });
  const failedOnce = (x) => x.wrote.length === 1 && String(x.tags) === 'kf-iap-bind-failed';
  for (const [what, verb, part] of [['the owner read', 'GET', '/apple_subscriptions?select=user_id'], ['the insert', 'POST', '/apple_subscriptions']]) {
    r = await send(S4, free(ot(8)), { ...deps, admin: breaking(verb, part) });
    add('d-read', `${what} fails: 500, nothing bound`, is(r, 500, 'write-failed') && (await row(ot(8))) === null, show(r));
    add('g', 'it logs kf-iap-bind-failed and nothing else', failedOnce(r), r.wrote.join(' | '));
  }
  before = await rowText(ot(1));
  r = await send(S1, free(ot(1), { signedDate: clock - 6000 }), { ...deps, admin: breaking('PATCH', '/apple_subscriptions') });
  add('d-read', 'the update of this account\'s own row fails: 500, the row as it was', is(r, 500, 'write-failed') && (await rowText(ot(1))) === before, show(r));
  add('g', 'it logs kf-iap-bind-failed and nothing else', failedOnce(r), r.wrote.join(' | '));
  for (const table of ['subscriptions?', 'apple_subscriptions?select=status']) {
    r = await send(S4, free(ot(8)), { ...deps, admin: breaking('GET', `/${table}`) });
    add('d-read', `whether it is Pro cannot be read (${table.split('?')[0]}): 500, nothing bound, so the app sends it again`, is(r, 500, 'write-failed') && (await row(ot(8))) === null, show(r));
    add('g', 'it logs kf-iap-bind-failed once', String(r.tags) === 'kf-iap-bind-failed', String(r.tags));
  }

  // e. notifications
  let snapshot = appleSnap();
  r = await tell('SUBSCRIBED', 'INITIAL_BUY', free(ot(9)), { signedDate: next(), status: 1 });
  add('e-none', 'a notification for nobody\'s subscription with no token: 200, nothing written', r.status === 200 && r.body.applied === false && appleSnap() === snapshot, show(r));
  const renewed = clock + 92 * DAY;
  r = await tell('DID_RENEW', null, free(ot(1), { expiresDate: renewed }), { signedDate: next(), status: 1 });
  add('e', 'Apple\'s DID_RENEW with no token finds the account by original_transaction_id', r.status === 200 && r.body.applied === true && (await row(ot(1)))?.user_id === S1 && (await endOf(ot(1))) === renewed, show(r));
  r = await tell('EXPIRED', 'VOLUNTARY', free(ot(1), { expiresDate: clock - 1000 }), { signedDate: next(), status: 2 });
  add('e', 'and its EXPIRED ends that account\'s Pro', r.body.applied === true && (await tier(S1)).tier === 'free', show(r));

  // f. two accounts, one transaction, one instant. Both requests are held at
  // the INSERT until the other has arrived there, so each has already read
  // "nobody's" and "not Pro"; Postgres then receives the two together. The
  // pairs run side by side, which only crowds them more.
  const from = lines.length;
  const rounds = await capture(() => Promise.all(Array.from({ length: races }, async (_, i) => {
    let arrived = 0;
    let open;
    const both = new Promise((res) => (open = res));
    const gated = clientFor(token('service_role'), async (url, method) => {
      if (method !== 'POST' || !url.includes('/apple_subscriptions')) return null;
      if (++arrived === 2) open();
      await Promise.race([both, new Promise((res) => setTimeout(res, 5000))]);
      return null;
    });
    const [X, Y] = [racers[2 * i], racers[2 * i + 1]];
    // Y's copy was signed later on odd rounds: it may arrive first and win, but as the loser it must not write.
    const sent = [[X, 0], [Y, i % 2]].map(([userId, newer]) => ({ userId, payload: free(ot(100 + i), { signedDate: clock - 5000 + newer * 1000 }) }));
    const [rx, ry] = await Promise.all(sent.map(({ userId, payload }) =>
      h.verifyPurchase({ userId, signedTransaction: chain.sign(payload) }, { ...deps, admin: gated })));
    const kept = await row(ot(100 + i));
    const owner = kept?.user_id ?? null;
    const pro = [];
    for (const id of [X, Y]) if ((await tier(id)).tier === 'pro') pro.push(id);
    const [won, lost] = owner === X ? [rx, ry] : [ry, rx];
    return {
      oneOwner: arrived === 2 && pro.length === 1 && pro[0] === owner,
      winnerTold: won.status === 200 && won.body.tier === 'pro' && pro.includes(owner),
      loserTold: is(lost, 409, 'other-account'),
      loserSilent: !!kept && kept.last_transaction_id === sent.find((x) => x.userId === owner)?.payload.transactionId,
      seen: `round ${i}: ${arrived} at the insert, ${show(lost)}`,
    };
  })));
  const all = (k) => rounds.filter((x) => x[k]).length;
  add('f', `${races} races, both past every read before either writes: exactly one account is Pro each time`, all('oneOwner') === races, `${all('oneOwner')}/${races}`);
  add('f', 'the account that owns the row is the one told 200 Pro', all('winnerTold') === races, `${all('winnerTold')}/${races}`);
  add('f', 'the other is told 409 other-account, not "no active subscription"', all('loserTold') === races, rounds.filter((x) => !x.loserTold).slice(0, 2).map((x) => x.seen).join(' ; '));
  add('f', 'the row holds the winner\'s transaction: the loser wrote nothing', all('loserSilent') === races, `${all('loserSilent')}/${races}`);
  quiet.push(...lines.slice(from));
  const said = (text) => lines.slice(from).filter((l) => l.includes(text)).length;
  add('g', 'each race logs one kf-iap-bind-done and one kf-iap-bind-other-account with race true',
    said('"kf-iap-bind-done"') === races && said('{"tag":"kf-iap-bind-other-account","race":true}') === races, `${said('"kf-iap-bind-done"')} and ${said('"race":true')} of ${races}`);

  // f, again: ONE account sending it twice at once (the launch sync and a tap on Restore)
  {
    let arrived = 0;
    let open;
    const both = new Promise((res) => (open = res));
    const gated = clientFor(token('service_role'), async (url, method) => {
      if (method !== 'POST' || !url.includes('/apple_subscriptions')) return null;
      if (++arrived === 2) open();
      await Promise.race([both, new Promise((res) => setTimeout(res, 5000))]);
      return null;
    });
    const start = lines.length;
    const jws = chain.sign(free(ot(20)));
    const twice = await capture(() => Promise.all([0, 1].map(() => h.verifyPurchase({ userId: S4, signedTransaction: jws }, { ...deps, admin: gated }))));
    const wrote = lines.slice(start);
    quiet.push(...wrote);
    add('f-same', 'one account sending it twice at once: both told 200 Pro, bound once', arrived === 2 && twice.every((x) => x.status === 200 && x.body.tier === 'pro') && twice.filter((x) => x.body.applied).length === 1 && (await row(ot(20)))?.user_id === S4, `${arrived} at the insert; ${twice.map(show).join(' ; ')}`);
    add('g', 'it logs one kf-iap-bind-done and one kf-iap-bind-own', wrote.length === 2 && wrote.some((l) => l.includes('"kf-iap-bind-done"')) && wrote.some((l) => l.includes('"kf-iap-bind-own"')), wrote.join(' | '));
  }

  // f, again: a purchase that NAMES its account, whose first write waits until
  // one with no token has bound the same subscription to another account
  {
    let bound = false;
    const late = clientFor(token('service_role'), async (url, method) => {
      if (method !== 'PATCH' || bound) return null;
      bound = true;
      await h.verifyPurchase({ userId: S5, signedTransaction: chain.sign(free(ot(21), { signedDate: clock - 5000 })) }, deps);
      return null;
    });
    r = await send(S2, free(ot(21), { appAccountToken: S2, signedDate: clock - 1000 }), { ...deps, admin: late });
    const kept = await row(ot(21));
    add('f-token', 'a named purchase overtaken by a bind to another account: 409 other-account, that row untouched', bound && is(r, 409, 'other-account') && kept?.user_id === S5 && new Date(kept.last_signed_at).getTime() === clock - 5000, `${show(r)} ${JSON.stringify(kept)}`);
  }

  // g. what a line may hold
  const leak = quiet.filter((l) => /[0-9a-f]{8}-[0-9a-f]{4}-|@|\d{7,}/i.test(l));
  add('g', 'every line written for a purchase with no token is a kf-iap-bind line, and none holds an account id, an email or a transaction id', quiet.length > 0 && quiet.every((l) => l.startsWith('{"tag":"kf-iap-bind-')) && leak.length === 0, leak[0] ?? `${quiet.length} lines`);
  return out;
}

/**
 * SECTION 7, the same shape: the purchase's one event, on the handlers and the
 * writer given. The routes hand the writer to after(); here it is awaited.
 */
async function countChecks(h, write) {
  const w = String(++world).padStart(4, '0');
  const uid = (n) => `000000${String(n).padStart(2, '0')}-${w}-4000-8000-0000000a991e`;
  const ot = (n) => `5000${w}${String(n).padStart(8, '0')}`;
  const ids = Array.from({ length: 24 }, (_, i) => uid(i + 1));
  admin(`insert into auth.users (id, email) values ${ids.map((id) => `('${id}', '${id}@example.invalid')`).join(',')};`);
  let used = 0;
  const student = () => ids[used++];
  const out = [];
  const add = (rule, name, ok, detail = '') => out.push({ rule, name, ok: !!ok, detail });
  let writing = [];
  const using = { ...deps, onPurchase: (p) => { writing.push(write(p, service, () => Date.now())); } };
  const settle = async () => { const w2 = writing; writing = []; return Promise.all(w2); };
  const real = { log: console.log, warn: console.warn, error: console.error };
  const quietly = async (fn) => {
    for (const k of Object.keys(real)) console[k] = () => {};
    try { const r = await fn(); await settle(); return r; } finally { Object.assign(console, real); }
  };
  const send = (userId, payload, pressed = false, d = using) => quietly(() => h.verifyPurchase({ userId, signedTransaction: chain.sign(payload), pressed }, d));
  const tell = (type, subtype, payload, opts) => quietly(() => notify(type, subtype, payload, opts, h, using));
  const press = async (userId, source, at = Date.now()) => { const { error } = await service.from('iap_events').insert({ user_id: userId, event: 'subscribe_pressed', source, created_at: iso(at) }); if (error) throw new Error(error.message); };
  const events = async (userId) => (await service.from('iap_events').select('*').eq('user_id', userId).eq('event', 'purchase_succeeded').order('created_at')).data ?? [];
  const seen = (rows) => rows.map((e) => `${e.source}/${e.detail}`).join(',') || 'none';
  const one = (rows, source, detail) => rows.length === 1 && rows[0].source === source && rows[0].detail === detail;
  let n = 0;
  const sub = (userId, over = {}) => { const id = ot(++n); return tx({ transactionId: id, originalTransactionId: id, appAccountToken: userId, signedDate: clock - 9000, transactionReason: 'PURCHASE', ...over }); };
  const renewal = (first, i, over = {}) => ({ ...first, transactionId: `${first.originalTransactionId}${i}`, signedDate: clock - 9000 + i * 1000, expiresDate: first.expiresDate + i * DAY, transactionReason: 'RENEWAL', ...over });
  let r;

  // bought at once, on the paywall
  const A = student();
  await press(A, 'settings', Date.now() - 60000);
  await press(A, 'home');
  const a1 = sub(A);
  r = await send(A, a1, true);
  let rows = await events(A);
  add('press', 'bought on the paywall: one event, from the screen last pressed, no detail', r.body.tier === 'pro' && one(rows, 'home', null), `${JSON.stringify(r.body)} ${seen(rows)}`);
  add('press', 'the row holds the account, the event and the screen, and no transaction', rows.length === 1 && Object.keys(rows[0]).sort().join() === 'created_at,detail,event,id,source,user_id' && !JSON.stringify(rows).includes(a1.transactionId));
  await send(A, a1);
  await send(A, a1, true);
  await tell('SUBSCRIBED', 'INITIAL_BUY', a1, { signedDate: next(), status: 1 });
  rows = await events(A);
  add('once', 'the same purchase again (the next launch, a second press, Apple\'s notification): still one', rows.length === 1, seen(rows));
  await tell('DID_RENEW', null, renewal(a1, 1), { signedDate: next(), status: 1 });
  await send(A, renewal(a1, 2, { signedDate: T + 1000 }));
  await send(A, renewal(a1, 3, { signedDate: T + 2000 }), true);
  T += 3000;
  rows = await events(A);
  add('renewal', 'its renewals, from Apple, from the app, and handed back to a press on Subscribe: still one', rows.length === 1, seen(rows));

  // Ask to Buy: the student pressed, a parent approves while the app is closed
  const B = student();
  await press(B, 'limit-subjects', Date.now() - 20 * 3600000);
  const b1 = sub(B);
  await tell('SUBSCRIBED', 'INITIAL_BUY', b1, { signedDate: next(), status: 1 });
  rows = await events(B);
  add('apple', 'approved later, Apple\'s notification first: one event, from the screen of the press, detail "apple"', one(rows, 'limit-subjects', 'apple'), seen(rows));
  await send(B, b1);
  rows = await events(B);
  add('once', 'the app opens after that and sends it too: still one', rows.length === 1, seen(rows));
  const C = student();
  await press(C, 'home', Date.now() - 20 * 3600000);
  await send(C, sub(C));
  rows = await events(C);
  add('later', 'approved later, the app first: one event, detail "later"', one(rows, 'home', 'later'), seen(rows));

  // the first verify failed, a later opening saved it
  const D = student();
  await press(D, 'home');
  const d1 = sub(D);
  const down = clientFor(token('service_role'), async (url, method) => (method === 'POST' && url.includes('/apple_subscriptions') ? new Response('{"code":"XX000","message":"planted"}', { status: 500, headers: { 'content-type': 'application/json' } }) : null));
  r = await send(D, d1, true, { ...using, admin: down });
  add('unsaved', 'paid, but the save failed: 500 and no event, because no Pro yet', r.status === 500 && (await events(D)).length === 0, `${r.status} ${seen(await events(D))}`);
  await send(D, d1);
  rows = await events(D);
  add('later', 'the next opening saves it: one event', one(rows, 'home', 'later'), seen(rows));

  // no press, or an old one, or an account that has used up its day's events
  const E = student();
  await press(E, 'home', Date.now() - 8 * DAY);
  await send(E, sub(E, { appAccountToken: undefined }));
  rows = await events(E);
  add('later', 'an offer code (it names no account) and no press this week: one event, from "direct"', one(rows, 'direct', 'later'), seen(rows));
  const F = student();
  await service.from('iap_events').insert(Array.from({ length: 200 }, () => ({ user_id: F, event: 'paywall_opened', source: 'home' })));
  await press(F, 'home');
  await send(F, sub(F), true);
  add('press', 'an account past its 200 events of the day: the purchase is still counted', (await events(F)).length === 1);

  // subscribing again keeps the original transaction id: the row is updated, not inserted
  const G = student();
  const g1 = sub(G);
  await send(G, g1, true);
  await tell('EXPIRED', 'VOLUNTARY', { ...g1, expiresDate: clock - 1000 }, { signedDate: next(), status: 2 });
  const g2 = renewal(g1, 1, { signedDate: T + 1000, transactionReason: 'PURCHASE' });
  await tell('SUBSCRIBED', 'RESUBSCRIBE', g2, { signedDate: T + 1000, status: 1 });
  T += 2000;
  r = await send(G, g2, true);
  rows = await events(G);
  add('again', 'a student whose Pro had ended presses Subscribe again, Apple\'s notification being first: a second event, and only one', r.body.tier === 'pro' && rows.length === 2, `${JSON.stringify(r.body)} ${seen(rows)}`);

  await tell('EXPIRED', 'VOLUNTARY', { ...g2, expiresDate: clock - 1000 }, { signedDate: next(), status: 2 });
  await send(G, renewal(g1, 2, { signedDate: T + 1000, transactionReason: 'PURCHASE' }));
  T += 2000;
  rows = await events(G);
  add('again', 'and subscribing again once more, approved later and sent by the app: a third', rows.length === 3 && rows[2].detail === 'later', seen(rows));

  // an iOS that names no reason: a press is a purchase, anything else on a known subscription is not
  const J = student();
  const j1 = sub(J, { transactionReason: undefined });
  await send(J, j1, true);
  await send(J, renewal(j1, 1, { transactionReason: undefined }));
  rows = await events(J);
  add('unnamed', 'no reason named, a renewal sent by the app: still one', rows.length === 1, seen(rows));
  await send(J, renewal(j1, 2, { transactionReason: undefined }), true);
  rows = await events(J);
  add('unnamed', 'no reason named, a press on the known subscription: counted', rows.length === 2, seen(rows));

  // saved, but the count was lost (the answer came too late, the write failed): the next request repairs it
  const K = student();
  await press(K, 'home');
  const k1 = sub(K);
  await send(K, k1, true, { ...using, onPurchase: () => {} });
  const lostFirst = (await events(K)).length;
  await send(K, k1);
  rows = await events(K);
  add('repaired', 'its first count lost: the same purchase sent again is counted, once', lostFirst === 0 && one(rows, 'home', 'later'), `${lostFirst} ${seen(rows)}`);

  // bought before the server counted: the paywall wrote that event itself, with the table's random id
  const L = student();
  const l1 = sub(L, { purchaseDate: Date.now() - 60000 }); // by the database's clock; `clock` runs two minutes ahead of it
  await send(L, l1, true, { ...using, onPurchase: () => {} });
  const { error: oldError } = await service.from('iap_events').insert({ user_id: L, event: 'purchase_succeeded', source: 'settings' });
  if (oldError) throw new Error(oldError.code);
  await send(L, l1);
  await tell('SUBSCRIBED', 'INITIAL_BUY', l1, { signedDate: next(), status: 1 });
  rows = await events(L);
  add('before', 'counted by the paywall before this change, then restored and sent by Apple again: still one', rows.length === 1, seen(rows));
  await send(L, renewal(l1, 1, { signedDate: T + 1000, transactionReason: 'PURCHASE', purchaseDate: Date.now() + 60000 }), true);
  T += 2000;
  rows = await events(L);
  add('before', 'that student subscribing again later: counted', rows.length === 2, seen(rows));

  // nothing that is not a purchase of this account
  const [H, I] = [student(), student()];
  await send(H, sub(H, { expiresDate: clock - DAY }), true);
  await send(H, sub(H, { revocationDate: clock - 100 }));
  await tell('EXPIRED', 'VOLUNTARY', sub(H, { expiresDate: clock - DAY }), { signedDate: next(), status: 2 });
  await tell('REFUND', null, sub(H, { revocationDate: clock - 100 }), { signedDate: next(), status: 5 });
  rows = await events(H);
  add('ended', 'first heard of when it had ended or been refunded: no event', rows.length === 0, seen(rows));
  const refused = [await send(I, a1, true), await send(I, { ...a1, appAccountToken: undefined }, true), await send(I, sub(I, { productId: 'com.knowflow.app.pro.yearly' }), true), await send(I, sub(I, { environment: 'Sandbox' }), true)];
  await tell('SUBSCRIBED', 'INITIAL_BUY', sub(GONE), { signedDate: next(), status: 1 });
  rows = await events(I);
  add('refused', 'another account\'s purchase, another product, Sandbox off the list, a deleted account: no event', refused.map((x) => x.status).join() === '403,409,422,403' && rows.length === 0, `${refused.map((x) => x.status)} ${seen(rows)}`);

  // every way at the same instant
  const crowd = Array.from({ length: 8 }, student);
  const all = await quietly(async () => {
    await Promise.all(crowd.map(async (id, i) => {
      const p = sub(id, i % 2 ? { appAccountToken: undefined } : {});
      const jws = chain.sign(p);
      await Promise.all([
        h.verifyPurchase({ userId: id, signedTransaction: jws, pressed: true }, using),
        h.verifyPurchase({ userId: id, signedTransaction: jws }, using),
        ...(i % 2 ? [] : [notify('SUBSCRIBED', 'INITIAL_BUY', p, { signedDate: next(), status: 1 }, h, using)]),
      ]);
    }));
    await settle();
    return Promise.all(crowd.map(async (id) => (await events(id)).length));
  });
  add('race', 'the press, the launch sync and Apple at the same instant, eight students: one event each', all.every((x) => x === 1), all.join(','));

  // a count is never a reason for a purchase to fail
  const Z = student();
  r = await send(Z, sub(Z), true, { ...using, onPurchase: () => { throw new Error('planted'); } });
  add('safe', 'the counting itself throws: 200 and Pro all the same', r.status === 200 && r.body.tier === 'pro', JSON.stringify(r.body));
  return out;
}

console.log('');
console.log('6. a purchase with no appAccountToken (offer code, win-back, promoted, App Store direct):');
const RULES = {
  a: 'a', live: 'a (live only)', b: 'b', c: 'c', 'c-token': 'c (with a token)', d: 'd', 'd-read': 'd (unread)', 'e-none': 'e (nobody\'s)', e: 'e', f: 'f', 'f-same': 'f (one account twice)', 'f-token': 'f (a named purchase)', g: 'g',
};
for (const c of await noTokenChecks(handlers)) check(`[${RULES[c.rule]}] ${c.name}`, c.ok, c.detail);

/**
 * ONE RULE BROKEN AT A TIME. Each plant is handlers.ts with one exact piece
 * of its text replaced (a piece that is not there exactly once stops the
 * proof), loaded beside the real one; `fails` are the rules whose checks must
 * then fail. `old-rule` is what main did before this change.
 */
const PLANTS = [
  ['old-rule: no token is refused like a foreign one', ['a', 'c', 'd', 'e', 'f', 'g'],
    'if (!noToken && tx.appAccountToken !== userId) {', 'if (tx.appAccountToken !== userId) {'],
  ['an expired or revoked transaction may claim', ['live'], "if (status !== 'active') {", 'if (false) {'],
  ['a foreign token is not looked at', ['b'], 'if (!noToken && tx.appAccountToken !== userId) {', 'if (false) {'],
  ['the row\'s owner is not looked at', ['c', 'c-token'], 'if (owner.userId && owner.userId !== userId) {\n    if (noToken)', 'if (false) {\n    if (noToken)'],
  ['an account that is Pro may take another', ['d'], 'if (sources.paddle || sources.apple) {', 'if (false) {'],
  ['a failed read counts as "not Pro"', ['d-read'], 'return error ? { sources: null, error } : { sources: sourcesFromRows(paddle.data, apple.data), error: null };', 'return { sources: sourcesFromRows(paddle.data, apple.data), error };'],
  ['a notification goes by its token alone', ['e'], 'const userId = owner.userId ?? token;', 'const userId = token;'],
  ['a notification for nobody is given to somebody', ['e-none'], 'const userId = owner.userId ?? token;', `const userId = owner.userId ?? token ?? '${U.D}';`],
  ['the loser of a race is not told', ['f'], 'if (owner.userId !== userId) {\n      logBind', 'if (false) {\n      logBind'],
  ['the later of two overwrites the owner', ['f'], "ignoreDuplicates: true", 'ignoreDuplicates: false'],
  ['one account sending twice is told "another account"', ['f-same'], 'if (owner.userId !== userId) {\n      logBind', 'if (true) {\n      logBind'],
  ['a named purchase may write on another account\'s row', ['f-token'], 'onlyOwner ? older', 'false ? older'],
  ['the old line, with the account, is written beside the tag', ['g'], "{ race: false });\n    else console.warn", "{ race: false });\n    console.warn"],
  ['the log line names the account', ['g'], "logBind('kf-iap-bind-done', { environment: row.environment });", "logBind('kf-iap-bind-done', { environment: row.environment, userId });"],
];
const HANDLERS = pathToFileURL(resolvePath(ROOT, 'src/lib/apple-iap/handlers.ts')).href;
const handlersText = readFileSync(resolvePath(ROOT, 'src/lib/apple-iap/handlers.ts'), 'utf8').replace(/\r\n/g, '\n');
registerHooks({
  load(url, ctx, nextLoad) {
    const m = /\?plant=(\d+)$/.exec(url);
    if (!m || !url.startsWith(HANDLERS)) return nextLoad(url, ctx);
    const [, , from, to] = PLANTS[Number(m[1])];
    return { format: 'module-typescript', source: handlersText.replace(from, () => to), shortCircuit: true };
  },
});
console.log('');
console.log('   the same checks with one rule broken at a time:');
for (const [i, [name, fails, from]] of PLANTS.entries()) {
  const times = handlersText.split(from).length - 1;
  if (times !== 1) {
    check(`plant "${name}"`, false, `its text is in handlers.ts ${times} times`);
    continue;
  }
  const got = await noTokenChecks(await import(`${HANDLERS}?plant=${i}`), 4);
  const failed = new Set(got.filter((c) => !c.ok).map((c) => c.rule));
  const blind = fails.filter((x) => !failed.has(x));
  check(`plant "${name}" is caught by rule ${fails.map((x) => RULES[x]).join(', ')} (${got.filter((c) => !c.ok).length} of ${got.length} checks fail)`, blind.length === 0,
    `not caught by ${blind.join(', ')}; failed: ${[...failed].join(', ') || 'none'}`);
}

console.log('');
console.log('7. one purchase_succeeded event for each purchase, however it is saved:');
let recordPurchase;
try {
  ({ recordPurchase } = await imp('src/lib/iap/events-server.ts'));
} catch (error) {
  check('src/lib/iap/events-server.ts loads', false, error.message);
}
if (typeof recordPurchase !== 'function') check('events-server.ts exports recordPurchase', false);
else {
  for (const c of await countChecks(handlers, recordPurchase)) check(`[${c.rule}] ${c.name}`, c.ok, c.detail);
  const APP = "if (status === 'active' && isPurchase(tx, result.inserted, input.pressed === true)) bought";
  const NOTICE = 'if (APPLE_ENTITLED_STATUSES.has(status) && isPurchase(tx, result.inserted, false)) bought';
  const REASON = "inserted || (tx.reason ? tx.reason === 'PURCHASE' : pressed);";
  const COUNT_PLANTS = [
    ['every save is counted', ['renewal', 'unnamed'], APP, "if (status === 'active') bought"],
    ['only a press is counted (main before this change, in the server\'s hands)', ['later'], APP, "if (status === 'active' && input.pressed) bought"],
    ['only the first save is counted', ['again', 'repaired', 'unnamed'], REASON, 'inserted;'],
    ['a press is always a purchase', ['renewal'], REASON, "inserted || pressed || tx.reason === 'PURCHASE';"],
    ['an iOS that names no reason is taken for a purchase', ['unnamed'], REASON, "inserted || tx.reason !== 'RENEWAL';"],
    ['an ended one is counted', ['ended'], APP, 'if (isPurchase(tx, result.inserted, input.pressed === true)) bought'],
    ['Apple\'s notification does not count', ['apple'], NOTICE, 'if (false) bought'],
    ['Apple\'s notification counts an ended one', ['ended'], NOTICE, 'if (isPurchase(tx, result.inserted, false)) bought'],
    ['a purchase that names no account does not count', ['later'], "  bought(deps, tx, userId, how);\n  logBind('kf-iap-bind-done'", "  logBind('kf-iap-bind-done'"],
  ];
  console.log('');
  console.log('   the same checks with one rule broken at a time:');
  const caughtBy = (name, fails, got) => {
    const failed = new Set(got.filter((c) => !c.ok).map((c) => c.rule));
    const blind = fails.filter((x) => !failed.has(x));
    check(`plant "${name}" is caught by rule ${fails.join(', ')} (${got.filter((c) => !c.ok).length} of ${got.length} checks fail)`, blind.length === 0, `not caught by ${blind.join(', ')}; failed: ${[...failed].join(', ') || 'none'}`);
  };
  for (const [name, fails, from, to] of COUNT_PLANTS) {
    const times = handlersText.split(from).length - 1;
    if (times !== 1) { check(`plant "${name}"`, false, `its text is in handlers.ts ${times} times`); continue; }
    PLANTS.push([name, fails, from, to]);
    caughtBy(name, fails, await countChecks(await import(`${HANDLERS}?plant=${PLANTS.length - 1}`), recordPurchase));
  }
  let k = 0;
  caughtBy('the event\'s id is not the transaction\'s', ['once', 'race'], await countChecks(handlers, (p, ...rest) => recordPurchase({ ...p, transactionId: `${p.transactionId}-${++k}` }, ...rest)));
  caughtBy('the paywall\'s own older rows are not looked for', ['before'], await countChecks(handlers, (p, ...rest) => recordPurchase({ ...p, purchasedAt: null }, ...rest)));
  caughtBy('nothing is written at all (main today, once the app is closed)', ['press', 'apple', 'later', 'again', 'race'], await countChecks(handlers, async () => 'lost'));
}

console.log('');
const total = pass + failures.length;
console.log(`${pass} passed, ${failures.length} failed, ${total} total (${since()})${PLANT ? `  PLANT=${PLANT}` : ''}`);
for (const f of failures) console.log('  ! ' + f);
process.exit(failures.length === 0 ? 0 : 1);
