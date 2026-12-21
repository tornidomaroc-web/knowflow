/**
 * Executable proof for HANDOFF_059 D3 item 3, the subject limit held by the
 * database: supabase/migrations/20261221_subject_limit.sql on Supabase's own
 * postgres image with every migration of the manifest applied in order, and
 * PostgREST with a JWT secret made for the run (the harness of
 * verify-subject-delete-db.mjs). Every student write goes through PostgREST
 * as the role a real client uses. The pure half (no drift from the
 * TypeScript, the app's two insert paths, subjectLimitRefusal) is
 * scripts/verify-subject-limit.mjs.
 *
 *   1. the PRE-CHECK on the empty fixture answers the rows the file lists; on
 *      a fixture with accounts made BEFORE the trigger (a Free account at 7,
 *      a lapsed Apple account at 6, a Free account at 5, a Pro account at 6
 *      and one at 51) it counts them by tier as entitlement.ts would; the
 *      VERIFY answers the listed rows right after the apply and again after a
 *      second apply (idempotent);
 *   2. Free: 5 subjects through HTTP, the 6th refused with code KF001,
 *      message subject_limit, details 5 (the HTTP status recorded); the
 *      count stays 5;
 *   3. the tier, case by case, for an account at 5: Paddle pro / active /
 *      trialing / past_due with a future end allow the 6th; each of them with
 *      a past or NULL end, canceled / free / paused with a future end, and no
 *      row refuse it; Apple active / grace_period with a future expiry allow
 *      it; billing_retry / expired / revoked / refunded (future or NULL),
 *      active and grace_period past or NULL refuse it; a lapsed Paddle row
 *      beside a live Apple row allows it (either source);
 *   4. Pro: the 50th allowed, the 51st refused with details 50;
 *   5. lapsing: a Pro account at 30 whose Paddle end passes keeps all 30 and
 *      is refused the 31st (details 5); an Apple account at 6 moved to
 *      billing_retry keeps all 6 and is refused the 7th;
 *   6. accounts already above their limit before the trigger keep every
 *      subject, rename one, are refused a new one, delete through
 *      delete_subject (service_role, the app's only delete path) and may add
 *      again only once below the limit; the Pro account at 51 is refused the
 *      52nd with details 50 and a Pro account at 6 adds its 7th;
 *   7. another account: a student naming someone else's user_id gets 42501
 *      (RLS), never KF001, whatever either account holds; the anon role
 *      cannot insert at all; service_role (no JWT subject) is held to the
 *      row's own account (KF001 for a Free account at 5);
 *   8. races: 10 parallel inserts from 0 leave exactly 5 rows, 5 refused
 *      with KF001; one request of 7 rows from 0 is refused whole (0 left); one
 *      of 5 rows from 0 lands whole.
 *
 * Forced cases, each of which the CI job asserts FAILS:
 *   KF_SUBJECT_LIMIT_PLANT=skip     the migration left out (the 6th Free
 *                                   subject lands);
 *   KF_SUBJECT_LIMIT_PLANT=no-lock  the function without its
 *                                   pg_advisory_xact_lock and with a 0.2 s
 *                                   pause after the count (the parallel
 *                                   inserts let more than 5 in).
 *
 * Requires Docker. Usage:
 *   node --experimental-strip-types scripts/verify-subject-limit-db.mjs
 */
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve as resolvePath } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { pullPinned } from './lib/pinned-image.mjs';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
const PG = 'kf-subjlim-verify-pg';
const PREST = 'kf-subjlim-verify-prest';
const NET = 'kf-subjlim-verify-net';
const PORT = 3991; // 3999 entitlement-read, 3998 entitlement-rls, 3997 public-grants, 3996 apple-iap-db, 3994 mistakes-db, 3993 subject-settings-db, 3992 subject-delete-db.
const MIG = '20261221_subject_limit.sql';
const PLANT = process.env.KF_SUBJECT_LIMIT_PLANT ?? '';
if (PLANT && !['skip', 'no-lock'].includes(PLANT)) {
  console.error(`unknown KF_SUBJECT_LIMIT_PLANT=${PLANT}`);
  process.exit(2);
}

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
const one = (sql) => admin(sql).trim();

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

let pass = 0;
const failures = [];
function check(name, ok, detail = '') {
  if (ok) pass += 1;
  else failures.push(`${name}${detail ? `\n      ${detail}` : ''}`);
  console.log(`  ${ok ? 'OK  ' : 'FAIL'}  ${name}${!ok && detail ? `\n        ${detail}` : ''}`);
}
const err = (r) => (r.error ? `HTTP ${r.status} ${r.error.code} ${r.error.message} details=${r.error.details}` : `HTTP ${r.status} no error, data ${JSON.stringify(r.data)}`);

// --- the migration's own queries -----------------------------------------------------------
const MIG_PATH = resolvePath(ROOT, 'supabase/migrations', MIG);
const SQL = existsSync(MIG_PATH) ? readFileSync(MIG_PATH, 'utf8').replace(/\r\n/g, '\n') : '';
const LINES = SQL.split('\n');
function commented(title) {
  const s = LINES.findIndex((l) => l.startsWith(`-- ${title}`));
  if (s < 0) return '';
  const e = LINES.findIndex((l, i) => i > s && l.trim() === '--');
  const block = LINES.slice(s + 1, e < 0 ? undefined : e).map((l) => l.replace(/^-- ?/, ''));
  // The block opens with prose; the query starts at its first `with` or `select`.
  const q = block.findIndex((l) => /^(with|select)\b/.test(l));
  return q < 0 ? '' : block.slice(q).join('\n');
}
function listed(head) {
  const s = LINES.findIndex((l) => l.startsWith(head));
  const rows = [];
  if (s < 0) return { line: '', rows };
  for (const l of LINES.slice(s + 1)) {
    const m = /^--\s{3}(\S+)\s*\|\s(.*)$/.exec(l);
    if (!m) break;
    rows.push(`${m[1]}|${m[2]}`);
  }
  return { line: LINES[s], rows };
}
const PRE = commented('PRE-CHECK');
const VERIFY = commented('VERIFY');
const PRE_ROWS = listed('-- Pre-check rows (');
const VER_ROWS = listed('-- Expected rows (');

// KF_SUBJECT_LIMIT_PLANT=no-lock: the same file without its lock, and a pause
// after the count so that parallel transactions all count before any commits.
function plantedNoLock(sql) {
  const out = sql.split('\n').filter((l) => !/perform pg_advisory_xact_lock\(/.test(l)).join('\n');
  const countLine = /(  select count\(\*\) into v_count from public\.knowledge_bases k where k\.user_id = new\.user_id;)/;
  if (!countLine.test(out) || out === sql) throw new Error('the no-lock plant could not find its two lines');
  return out.replace(countLine, '$1\n  perform pg_sleep(0.2);');
}
const APPLIED_SQL = PLANT === 'no-lock' ? plantedNoLock(SQL) : SQL;

const readRows = (sql) => {
  if (!sql) return ['<no query in the file>'];
  try {
    return psqlAs('postgres', sql).trim().split('\n');
  } catch (error) {
    return [`ERROR ${String(error.stderr || error.message).split('\n')[0]}`];
  }
};
// Row order of a union is not guaranteed; the rows are compared as sets (every key once).
const sameRows = (got, want) => JSON.stringify([...got].sort()) === JSON.stringify([...want].sort());
const diff = (got, want) => `missing: ${want.filter((l) => !got.includes(l)).join(' ; ')}\n        extra: ${got.filter((l) => !want.includes(l)).join(' ; ')}`;

// --- the accounts --------------------------------------------------------------------------
const U = {
  F: 'd3000001-0000-4000-8000-0000000d3003', // Free, 0 -> 5 through HTTP
  M: 'd3000002-0000-4000-8000-0000000d3003', // at 5, the tier matrix
  P: 'd3000003-0000-4000-8000-0000000d3003', // Pro, 49 seeded -> 50th, 51st
  L: 'd3000004-0000-4000-8000-0000000d3003', // Pro at 30, Paddle lapses
  LA: 'd3000005-0000-4000-8000-0000000d3003', // Apple at 6, moves to billing_retry
  O: 'd3000006-0000-4000-8000-0000000d3003', // LEGACY Free at 7
  AL: 'd3000007-0000-4000-8000-0000000d3003', // LEGACY Apple billing_retry at 6
  F5: 'd3000008-0000-4000-8000-0000000d3003', // LEGACY Free at 5
  PL: 'd3000009-0000-4000-8000-0000000d3003', // LEGACY Paddle Pro at 6
  PO: 'd300000a-0000-4000-8000-0000000d3003', // LEGACY Paddle Pro at 51
  X: 'd300000b-0000-4000-8000-0000000d3003', // cross-account caller
  Y: 'd300000c-0000-4000-8000-0000000d3003', // cross-account target, at 5
  R: 'd300000d-0000-4000-8000-0000000d3003', // 10 parallel from 0
  T: 'd300000e-0000-4000-8000-0000000d3003', // multi-row
};
const FUTURE = `now() + interval '30 days'`;
const PAST = `now() - interval '1 minute'`;
const seedKbs = (user, n, prefix = 'S') =>
  n > 0 ? `insert into public.knowledge_bases (user_id, name) select '${user}', '${prefix}' || g from generate_series(1, ${n}) g;` : '';
const paddleRow = (user, status, end) =>
  `insert into public.subscriptions (user_id, paddle_subscription_id, status, current_period_end) values ('${user}', 'sub_${randomUUID()}', '${status}', ${end});`;
const appleRow = (user, status, end) =>
  `insert into public.apple_subscriptions (user_id, original_transaction_id, product_id, environment, status, expires_at, last_transaction_id, last_signed_at)
   values ('${user}', 'otx_${randomUUID()}', 'com.knowflow.app.pro.monthly', 'Production', '${status}', ${end}, 'tx_${randomUUID()}', now());`;
const countOf = (user) => Number(one(`select count(*) from public.knowledge_bases where user_id = '${user}';`));

// --- the stack -----------------------------------------------------------------------------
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
let listedApply = false;
let preEmpty = null;
let preLegacy = null;
let ver1 = null;
let ver2 = null;
let applied = 0;
for (const [file, action] of manifest) {
  if (file === MIG && action === 'apply') listedApply = true;
  if (action !== 'apply') continue;
  if (file === MIG) {
    // Every other migration is in. The PRE-CHECK on the empty fixture, then the
    // accounts that exist BEFORE the trigger (made as the superuser, nothing
    // refuses them yet), then the PRE-CHECK again over them.
    preEmpty = readRows(PRE);
    admin(`insert into auth.users (id, email, raw_user_meta_data) values ${Object.entries(U).map(([k, id]) => `('${id}', '${k.toLowerCase()}-d3@example.invalid', '{"full_name":"${k}"}')`).join(', ')};`);
    admin([
      seedKbs(U.O, 7, 'Legacy'),
      appleRow(U.AL, 'billing_retry', FUTURE), seedKbs(U.AL, 6, 'Legacy'),
      seedKbs(U.F5, 5, 'Legacy'),
      paddleRow(U.PL, 'active', FUTURE), seedKbs(U.PL, 6, 'Legacy'),
      paddleRow(U.PO, 'active', FUTURE), seedKbs(U.PO, 51, 'Legacy'),
    ].join('\n'));
    preLegacy = readRows(PRE);
    if (PLANT === 'skip') continue;
    psqlAs('postgres', APPLIED_SQL);
    applied += 1;
    ver1 = readRows(VERIFY);
    try {
      psqlAs('postgres', APPLIED_SQL);
      ver2 = { error: null, rows: readRows(VERIFY) };
    } catch (error) {
      ver2 = { error: String(error.stderr || error.message).split('\n')[0], rows: [] };
    }
    continue;
  }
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
    return (await fetch(`http://localhost:${PORT}/profiles?select=id`)).status === 200;
  } catch {
    return false;
  }
});
console.log(`postgrest ready (${since()})`);

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function token(sub, role = 'authenticated') {
  const head = b64({ alg: 'HS256', typ: 'JWT' });
  const body = b64({ role, aud: 'authenticated', ...(sub ? { sub } : {}), exp: Math.floor(Date.now() / 1000) + 3600 });
  return `${head}.${body}.${createHmac('sha256', JWT_SECRET).update(`${head}.${body}`).digest('base64url')}`;
}
const clientFor = (jwt) =>
  createClient(`http://localhost:${PORT}`, 'verify-anon-key', {
    auth: { persistSession: false },
    global: {
      fetch: (input, init = {}) => {
        const headers = new Headers(init.headers || {});
        headers.delete('apikey');
        if (jwt) headers.set('Authorization', `Bearer ${jwt}`);
        else headers.delete('Authorization');
        return fetch(String(input).replace('/rest/v1', ''), { ...init, headers });
      },
    },
  });
const as = Object.fromEntries(Object.entries(U).map(([k, id]) => [k, clientFor(token(id))]));
const anon = clientFor(null);
const asService = clientFor(token(null, 'service_role'));
// A subject made as the new-subject form makes it (src/app/[locale]/dashboard/knowledge/new/page.tsx).
const addSubject = (client, user, name = 'New subject') =>
  client.from('knowledge_bases').insert({ user_id: user, name, description: null, language: 'en' }).select('id').single();
const isLimit = (r, limit) => r.error?.code === 'KF001' && r.error?.message === 'subject_limit' && r.error?.details === String(limit) && r.data === null;
let refusalStatus = null;

check(`supabase/migration-order.txt lists ${MIG}, apply`, listedApply);

// --- 1. PRE-CHECK and VERIFY ---------------------------------------------------------------
console.log('');
console.log('1. the PRE-CHECK (before the apply), the VERIFY (after it and after a second apply):');
{
  console.log('    PRE-CHECK on the empty fixture:');
  for (const l of preEmpty ?? ['<not run>']) console.log('      ' + l);
  check(`the pre-check header counts its ${PRE_ROWS.rows.length} rows`, PRE_ROWS.line === `-- Pre-check rows (${PRE_ROWS.rows.length}), as the fixture answers before this migration:` && PRE_ROWS.rows.length === 5, PRE_ROWS.line);
  check('the PRE-CHECK answers exactly the listed rows on the empty fixture', sameRows(preEmpty ?? [], PRE_ROWS.rows), diff(preEmpty ?? [], PRE_ROWS.rows));
  const legacyWant = ['free_over_5|2 max=7', 'free_at_5|1', 'pro_over_50|1 max=51', 'fn_present|-', 'triggers_on_knowledge_bases|-'];
  console.log('    PRE-CHECK over the accounts made before the trigger:');
  for (const l of preLegacy ?? ['<not run>']) console.log('      ' + l);
  check('the PRE-CHECK counts by tier as entitlement.ts would: Free at 7 and lapsed-Apple at 6 over 5 (max 7), one Free at 5, Pro at 6 not counted, Pro at 51 over 50',
    sameRows(preLegacy ?? [], legacyWant), diff(preLegacy ?? [], legacyWant));
  console.log('    VERIFY on the fixture:');
  for (const l of ver1 ?? ['<not applied>']) console.log('      ' + l);
  check(`the "Expected rows (N)" header counts its ${VER_ROWS.rows.length} rows`, VER_ROWS.line === `-- Expected rows (${VER_ROWS.rows.length}):` && VER_ROWS.rows.length === 5, VER_ROWS.line);
  check('the VERIFY answers exactly the expected rows', sameRows(ver1 ?? [], VER_ROWS.rows), diff(ver1 ?? [], VER_ROWS.rows));
  check('a second apply succeeds and the VERIFY prints the same rows (idempotent)', !!ver2 && ver2.error === null && sameRows(ver2.rows, VER_ROWS.rows), ver2 ? (ver2.error ?? ver2.rows.join(' ; ')) : '<not applied>');
  check('the second apply left ONE trigger on knowledge_bases', one(`select count(*) from pg_trigger where tgrelid = 'public.knowledge_bases'::regclass and not tgisinternal;`) === '1');
}

// --- 2. Free -------------------------------------------------------------------------------
console.log('');
console.log('2. a Free student: 5 subjects, the 6th refused with KF001:');
{
  const got = [];
  for (let i = 1; i <= 5; i++) got.push(await addSubject(as.F, U.F, `Subject ${i}`));
  check('subjects 1 to 5 land through PostgREST as the form inserts them', got.every((r) => r.error === null && !!r.data?.id), got.map(err).join(' ; '));
  const r = await addSubject(as.F, U.F, 'Subject 6');
  refusalStatus = r.status;
  console.log(`        the refusal as PostgREST answers it: ${err(r)} hint=${r.error?.hint}`);
  check("the 6th: code KF001, message 'subject_limit', details '5', no row returned", isLimit(r, 5), err(r));
  check('the refusal is HTTP 400 (PostgREST\'s status for a SQLSTATE it does not map) and carries no hint', r.status === 400 && (r.error?.hint ?? null) === null, err(r));
  check('the count stays 5', countOf(U.F) === 5, String(countOf(U.F)));
  const again = await addSubject(as.F, U.F, 'Subject 6 again');
  check('a second try is refused the same way (nothing was half-written)', isLimit(again, 5) && countOf(U.F) === 5, err(again));
}

// --- 3. the tier matrix --------------------------------------------------------------------
console.log('');
console.log('3. the tier, for an account at 5 (the 6th allowed iff entitlement.ts says Pro):');
{
  admin(seedKbs(U.M, 5));
  const cases = [
    ['no billing row at all', [], false],
    ...['pro', 'active', 'trialing', 'past_due'].map((s) => [`Paddle ${s}, future end`, [paddleRow(U.M, s, FUTURE)], true]),
    ...['pro', 'active', 'trialing', 'past_due'].map((s) => [`Paddle ${s}, past end`, [paddleRow(U.M, s, PAST)], false]),
    ...['pro', 'active', 'trialing', 'past_due'].map((s) => [`Paddle ${s}, NULL end`, [paddleRow(U.M, s, 'null')], false]),
    ...['canceled', 'free', 'paused'].map((s) => [`Paddle ${s}, future end`, [paddleRow(U.M, s, FUTURE)], false]),
    ...['active', 'grace_period'].map((s) => [`Apple ${s}, future expiry`, [appleRow(U.M, s, FUTURE)], true]),
    ...['billing_retry', 'expired', 'revoked', 'refunded'].map((s) => [`Apple ${s}, future expiry`, [appleRow(U.M, s, FUTURE)], false]),
    ...['billing_retry', 'expired', 'revoked', 'refunded'].map((s) => [`Apple ${s}, NULL expiry`, [appleRow(U.M, s, 'null')], false]),
    ...['active', 'grace_period'].map((s) => [`Apple ${s}, past expiry`, [appleRow(U.M, s, PAST)], false]),
    ['Paddle active past end beside Apple active future (either source)', [paddleRow(U.M, 'active', PAST), appleRow(U.M, 'active', FUTURE)], true],
    ['Paddle canceled future beside Apple expired future (neither)', [paddleRow(U.M, 'canceled', FUTURE), appleRow(U.M, 'expired', FUTURE)], false],
  ];
  const wrong = [];
  for (const [label, rows, allowed] of cases) {
    admin(`delete from public.subscriptions where user_id = '${U.M}'; delete from public.apple_subscriptions where user_id = '${U.M}'; ${rows.join('\n')}`);
    const r = await addSubject(as.M, U.M, 'Sixth');
    const ok = allowed ? r.error === null && !!r.data?.id : isLimit(r, 5);
    if (!ok) wrong.push(`${label}: ${err(r)}`);
    check(`${label}: the 6th ${allowed ? 'allowed' : 'refused (KF001, details 5)'}`, ok, err(r));
    if (r.data?.id) admin(`delete from public.knowledge_bases where id = '${r.data.id}';`);
  }
  check('the matrix account is back at 5 after it', countOf(U.M) === 5, String(countOf(U.M)));
  // An entitling Apple row with NO expiry cannot exist (20261118 apple_subscriptions_entitled_has_end),
  // so it is not in the matrix; the schema's refusal of it is checked instead.
  let refused = false;
  try { admin(appleRow(U.M, 'active', 'null')); } catch (e) { refused = /apple_subscriptions_entitled_has_end/.test(String(e?.stderr ?? e?.message ?? e)); }
  check('an entitling Apple row with no expiry is refused by apple_subscriptions_entitled_has_end', refused);
  admin(`delete from public.apple_subscriptions where user_id = '${U.M}';`);
}

// --- 4. Pro ceiling ------------------------------------------------------------------------
console.log('');
console.log('4. a Pro student: the 50th allowed, the 51st refused with details 50:');
{
  admin(paddleRow(U.P, 'active', FUTURE) + seedKbs(U.P, 49));
  check('49 seeded under the trigger for a Pro account (the superuser is held to the rule and passes it)', countOf(U.P) === 49, String(countOf(U.P)));
  let r = await addSubject(as.P, U.P, 'Fiftieth');
  check('the 50th lands', r.error === null && !!r.data?.id, err(r));
  r = await addSubject(as.P, U.P, 'Fifty-first');
  check("the 51st: KF001, details '50'", isLimit(r, 50), err(r));
  check('the count stays 50', countOf(U.P) === 50, String(countOf(U.P)));
}

// --- 5. lapsing ------------------------------------------------------------------------------
console.log('');
console.log('5. lapsing: the subjects stay, the next one is refused:');
{
  admin(paddleRow(U.L, 'active', FUTURE) + seedKbs(U.L, 30));
  admin(`update public.subscriptions set current_period_end = ${PAST} where user_id = '${U.L}';`);
  let r = await as.L.from('knowledge_bases').select('id', { count: 'exact', head: true }).eq('user_id', U.L);
  check('a Pro account at 30 whose Paddle end has passed still reads all 30 of its subjects', r.error === null && r.count === 30, err(r));
  r = await addSubject(as.L, U.L, 'Thirty-first');
  check("and is refused the 31st with the Free limit (KF001, details '5')", isLimit(r, 5) && countOf(U.L) === 30, err(r));
  admin(appleRow(U.LA, 'active', FUTURE) + seedKbs(U.LA, 6));
  admin(`update public.apple_subscriptions set status = 'billing_retry' where user_id = '${U.LA}';`);
  r = await as.LA.from('knowledge_bases').select('id', { count: 'exact', head: true }).eq('user_id', U.LA);
  check('an Apple account at 6 moved to billing_retry still reads all 6', r.error === null && r.count === 6, err(r));
  r = await addSubject(as.LA, U.LA, 'Seventh');
  check("and is refused the 7th (KF001, details '5')", isLimit(r, 5) && countOf(U.LA) === 6, err(r));
}

// --- 6. accounts above their limit before the trigger ---------------------------------------
console.log('');
console.log('6. accounts already above their limit before the trigger keep every subject:');
{
  let r = await as.O.from('knowledge_bases').select('id, name').eq('user_id', U.O).order('name');
  check('the Free account made at 7 still reads all 7 subjects', r.error === null && r.data?.length === 7, err(r));
  const ids = (r.data ?? []).map((x) => x.id);
  r = await as.O.from('knowledge_bases').update({ name: 'Renamed' }).eq('id', ids[0]).select('name');
  check('it renames one (UPDATE never fires the rule)', r.error === null && r.data?.[0]?.name === 'Renamed', err(r));
  r = await as.O.from('knowledge_bases').update({ icon: 'maths' }).eq('id', ids[1]).select('icon');
  check('it changes an icon', r.error === null && r.data?.[0]?.icon === 'maths', err(r));
  r = await addSubject(as.O, U.O, 'Eighth');
  check("a new subject is refused (KF001, details '5'), all 7 stay", isLimit(r, 5) && countOf(U.O) === 7, err(r));
  const del = async (id) => asService.rpc('delete_subject', { p_user: U.O, p_kb: id });
  r = await del(ids[6]);
  const r2 = await del(ids[5]);
  check('delete_subject as service_role (the app\'s delete path) takes two: 5 left', r.error === null && r2.error === null && countOf(U.O) === 5, `${err(r)} ; ${err(r2)}`);
  r = await addSubject(as.O, U.O, 'At five');
  check('at 5 a new subject is still refused', isLimit(r, 5) && countOf(U.O) === 5, err(r));
  r = await del(ids[4]);
  check('one more delete: 4 left', r.error === null && countOf(U.O) === 4, err(r));
  r = await addSubject(as.O, U.O, 'Below five');
  check('below the limit a new subject lands (5)', r.error === null && !!r.data?.id && countOf(U.O) === 5, err(r));
  r = await addSubject(as.O, U.O, 'Sixth again');
  check('and the next is refused again', isLimit(r, 5), err(r));

  r = await addSubject(as.AL, U.AL, 'Seventh');
  check("the lapsed-Apple account made at 6 keeps 6 and is refused the 7th (KF001, details '5')", isLimit(r, 5) && countOf(U.AL) === 6, err(r));
  r = await addSubject(as.F5, U.F5, 'Sixth');
  check("the Free account made at 5 is refused the 6th (KF001, details '5')", isLimit(r, 5) && countOf(U.F5) === 5, err(r));
  r = await addSubject(as.PL, U.PL, 'Seventh');
  check('the Pro account made at 6 adds its 7th', r.error === null && !!r.data?.id && countOf(U.PL) === 7, err(r));
  r = await addSubject(as.PO, U.PO, 'Fifty-second');
  check("the Pro account made at 51 keeps 51 and is refused the 52nd (KF001, details '50')", isLimit(r, 50) && countOf(U.PO) === 51, err(r));
}

// --- 7. another account, anon, service_role -------------------------------------------------
console.log('');
console.log('7. another account, the anon role, service_role:');
{
  admin(seedKbs(U.Y, 5));
  let r = await addSubject(as.X, U.Y, 'Into Y');
  check("X (at 0) names Y's user_id, Y at 5: 42501 (RLS), NOT KF001; Y still 5", r.error?.code === '42501' && countOf(U.Y) === 5, err(r));
  admin(`delete from public.knowledge_bases where user_id = '${U.Y}' and name = 'S5';`);
  r = await addSubject(as.X, U.Y, 'Into Y');
  check("X names Y's user_id, Y at 4: the same 42501 (the answer says nothing about Y's count)", r.error?.code === '42501' && countOf(U.Y) === 4, err(r));
  admin(seedKbs(U.X, 5));
  r = await addSubject(as.X, U.Y, 'Into Y');
  check("X at 5 names Y's user_id: 42501, not KF001 (X's own count is not consulted)", r.error?.code === '42501' && countOf(U.Y) === 4, err(r));
  r = await addSubject(anon, U.Y, 'Anon');
  check('the anon role cannot insert at all (42501), nothing lands', r.error?.code === '42501' && countOf(U.Y) === 4, err(r));
  r = await addSubject(asService, U.F, 'By the server');
  check("service_role (no JWT subject) inserting for a Free account at 5: KF001, details '5'", isLimit(r, 5) && countOf(U.F) === 5, err(r));
  r = await addSubject(asService, U.Y, 'By the server');
  check('service_role inserting for an account at 4: lands', r.error === null && !!r.data?.id && countOf(U.Y) === 5, err(r));
}

// --- 8. races and multi-row ------------------------------------------------------------------
console.log('');
console.log('8. ten at once, and one request of many rows:');
{
  const all = await Promise.all(Array.from({ length: 10 }, (_, i) => addSubject(as.R, U.R, `Parallel ${i + 1}`)));
  const landed = all.filter((r) => r.error === null && r.data?.id).length;
  const refused = all.filter((r) => isLimit(r, 5)).length;
  console.log(`        landed ${landed}, refused KF001 ${refused}, rows ${countOf(U.R)}`);
  check('10 parallel inserts from 0: exactly 5 rows, 5 landed, 5 refused with KF001', countOf(U.R) === 5 && landed === 5 && refused === 5,
    all.filter((r) => r.error && !isLimit(r, 5)).map(err).join(' ; '));
  let r = await as.T.from('knowledge_bases').insert(Array.from({ length: 7 }, (_, i) => ({ user_id: U.T, name: `Batch ${i + 1}` }))).select('id');
  check("one request of 7 rows from 0: refused whole (KF001, details '5'), 0 rows", isLimit(r, 5) && countOf(U.T) === 0, err(r));
  r = await as.T.from('knowledge_bases').insert(Array.from({ length: 5 }, (_, i) => ({ user_id: U.T, name: `Batch ${i + 1}` }))).select('id');
  check('one request of 5 rows from 0: lands whole (each row counts the ones before it)', r.error === null && r.data?.length === 5 && countOf(U.T) === 5, err(r));
}

console.log('');
const total = pass + failures.length;
console.log(`the refusal's HTTP status: ${refusalStatus}`);
console.log(`${pass} passed, ${failures.length} failed, ${total} total (${since()})${PLANT ? `  PLANT=${PLANT}` : ''}`);
if (failures.length) {
  console.log('');
  console.log('FAILURES:');
  for (const f of failures) console.log('  - ' + f);
  process.exit(1);
}
