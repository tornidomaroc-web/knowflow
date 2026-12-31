/**
 * Executable proof of the Free daily ceilings' SQL
 * (supabase/migrations/20261229_free_daily_ceiling.sql, the pool, and
 * 20261231_account_day_cap.sql, one account's own day) on Supabase's own
 * postgres image with every migration of the manifest applied in order, and
 * PostgREST with a JWT secret made for the run (the harness of
 * verify-subject-limit-db.mjs). The app's own caller (openFreeHold,
 * src/lib/free-ceiling-server.ts) runs against it. The routes are
 * scripts/verify-free-ceiling.mjs.
 *
 *   1. without the migration a Free call is refused (503) and Pro is not asked;
 *   2. the VERIFY answers the listed rows, after one apply and after two;
 *   3. nobody but service_role runs the functions; nobody at all reads or
 *      writes the table;
 *   4. A BURST CANNOT PASS A POOL: 120 calls at once from young accounts leave
 *      exactly 6.00 USD set aside, then 60 from old ones exactly 10.00;
 *   5. young ends at 7 days, and a deleted account counts as young;
 *   6. a hold is settled once, at the real price; `busy` while only running
 *      calls are in the way, `full` once the money is spent; a hold older than
 *      ten minutes counts as spent; yesterday does not count;
 *   7. deleting the account that spent gives nothing back;
 *   8. bad amounts (0, negative, NaN, over 10, null) raise;
 *   9. with 20,000 calls in the day an answer still comes quickly.
 * Sections 2 to 9 call the FIRST functions (five arguments), as the code before
 * the account's cap does, on a database that already has the second migration.
 * Then the account's own day, 0.50 USD:
 *  10. fifty calls at once stop at the cap; two accounts do not touch each other;
 *  11. a PDF passes at 0.49 and nothing does at 0.50; one file at a time;
 *  12. a call that died, and a cost nobody knows, count for the pool alone;
 *  13. deleting the account keeps the amount and erases the link, and while it
 *      is being deleted nobody else waits long;
 *  14. the app's own caller: 429, 503, the line, the log; the pool's limits hold
 *      through the new function too.
 *
 * Forced cases, each of which the CI job asserts FAILS:
 *   KF_CEILING_PLANT=skip      the migration left out;
 *   KF_CEILING_PLANT=no-lock   without the lock, and a pause before the insert;
 *   KF_CEILING_PLANT=one-pool  young accounts not held to their own pool;
 *   KF_CEILING_PLANT=young-unheld  the new function not counting the young pool's
 *                                  running calls;
 *   KF_CEILING_PLANT=no-account     the second migration left out;
 *   KF_CEILING_PLANT=no-cap         the account's own day never full;
 *   KF_CEILING_PLANT=counts-hold    the call that asks counted, so no PDF passes;
 *   KF_CEILING_PLANT=many-uploads   files not held to one at a time;
 *   KF_CEILING_PLANT=crash-counts   a call that died counted against the account;
 *   KF_CEILING_PLANT=unknown-counts an unknown cost counted against the account;
 *   KF_CEILING_PLANT=shared-day     every account's calls counted as this one's;
 *   KF_CEILING_PLANT=gives-back     the rows deleted with the account;
 *   KF_CEILING_PLANT=waits          no limit on the wait for a deletion;
 *   KF_CEILING_PLANT=overload       the new function given the old one's name,
 *                                   its last two arguments optional.
 * KF_CEILING_PORT moves the two ports, so that several can run side by side.
 *
 * Requires Docker. Usage: node --experimental-strip-types scripts/verify-free-ceiling-db.mjs
 */
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { registerHooks } from 'node:module';
import { dirname, resolve as resolvePath } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { pullPinned } from './lib/pinned-image.mjs';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
const TAG = process.env.KF_CEILING_PLANT || 'real';
const PG = `kf-ceiling-pg-${TAG}`;
const PREST = `kf-ceiling-prest-${TAG}`;
const NET = `kf-ceiling-net-${TAG}`;
const PLANTS = ['skip', 'no-lock', 'one-pool', 'no-account', 'no-cap', 'counts-hold', 'many-uploads', 'crash-counts', 'unknown-counts', 'shared-day', 'gives-back', 'waits', 'overload', 'young-unheld'];
if (TAG !== 'real' && !PLANTS.includes(TAG)) { console.error(`unknown KF_CEILING_PLANT=${TAG}`); process.exit(2); }
const PORT = Number(process.env.KF_CEILING_PORT ?? 3950 + ['real', ...PLANTS].indexOf(TAG) * 2); // 3950 to 3979; the other proofs use 3991 up
const MIG = '20261229_free_daily_ceiling.sql';
const MIG2 = '20261231_account_day_cap.sql';
const PG_IMAGE = 'supabase/postgres@sha256:80d7b27c3e8d77cfa7226eee9508671796da214781ff15a35b3670d7ad5ee453';
const PREST_IMAGE = 'postgrest/postgrest:v16.4@sha256:d155c6718ed9a9f990d159a2ab7c0a3f16944dbb6d0a0344557421042acfe0df';

const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], ...opts });
const quiet = (cmd, args) => { try { return run(cmd, args); } catch { return ''; } };
const psqlAs = (user, sql) => run('docker', ['exec', '-i', PG, 'psql', '-U', user, '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-qtA'], { input: sql });
const admin = (sql) => psqlAs('supabase_admin', sql).trim();
function teardown() { quiet('docker', ['rm', '-f', PG, PREST]); quiet('docker', ['network', 'rm', NET]); }
process.on('exit', teardown);
async function waitFor(label, probe, seconds = 120) {
  for (let i = 0; i < seconds * 2; i++) { if (await probe()) return; await new Promise((r) => setTimeout(r, 500)); }
  throw new Error(`${label} did not become ready within ${seconds}s`);
}
const t0 = Date.now();
const since = () => `${((Date.now() - t0) / 1000).toFixed(1)} s`;
let pass = 0;
const failures = [];
function check(name, ok, detail = '') {
  if (ok) pass += 1; else failures.push(name);
  console.log(`  ${ok ? 'OK  ' : 'FAIL'}  ${name}${!ok && detail !== '' ? `\n        ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`);
}

const sqlOf = (file) => readFileSync(resolvePath(ROOT, 'supabase/migrations', file), 'utf8').replace(/\r\n/g, '\n');
/** A migration's own VERIFY query, and the rows it says to expect. */
function verifyOf(sql) {
  const lines = sql.split('\n');
  const from = (head) => lines.findIndex((l) => l.startsWith(head));
  return {
    query: lines.slice(from('-- VERIFY') + 1, from('-- Expected rows') - 1).map((l) => l.replace(/^-- ?/, '')).join('\n'),
    head: lines[from('-- Expected rows')],
    // Only the bar after the first column is lined up by hand.
    rows: lines.slice(from('-- Expected rows') + 1).filter((l, i, all) => l.startsWith('--   ') && !all.slice(0, i).some((x) => !x.startsWith('--   '))).map((l) => l.slice(5).replace(/\s*\|\s*/, '|').trim()).sort(),
  };
}
const SQL = sqlOf(MIG);
const SQL2 = sqlOf(MIG2);
const V1 = verifyOf(SQL);
const V2 = verifyOf(SQL2);
const swap = (sql, a, b) => { if (!sql.includes(a)) throw new Error(`the ${TAG} plant changed nothing`); return sql.replaceAll(a, b); };
/** The second migration, with this run's fault in it. */
function planted2() {
  if (TAG === 'no-lock') return swap(swap(SQL2, "      perform pg_advisory_xact_lock(hashtextextended('public.free_ai_pool', 0));\n", '      null;\n'), '  insert into public.free_ai_pool (day', '  perform pg_sleep(0.3);\n  insert into public.free_ai_pool (day');
  if (TAG === 'one-pool') return swap(SQL2, "when v_young and v_spent_young + v_held_young + p_usd > p_young then 'young' end", 'end');
  if (TAG === 'young-unheld') return swap(SQL2, 'v_young and v_spent_young + v_held_young + p_usd > p_young', 'v_young and v_spent_young + p_usd > p_young');
  if (TAG === 'no-cap') return swap(SQL2, "when v_spent_mine >= p_account then 'full'", "when false then 'full'");
  if (TAG === 'counts-hold') return swap(SQL2, "when v_spent_mine >= p_account then 'full'", "when v_spent_mine + p_usd > p_account then 'full'");
  if (TAG === 'many-uploads') return swap(SQL2, 'v_uploads > 0 then', 'false then');
  if (TAG === 'crash-counts') return swap(SQL2, 'coalesce(sum(x.known) filter (where x.mine), 0)', 'coalesce(sum(x.spent) filter (where x.mine), 0)');
  if (TAG === 'unknown-counts') return swap(SQL2, 'known_usd = p_known', 'known_usd = p_usd');
  if (TAG === 'shared-day') return swap(SQL2, 'p.user_id is not distinct from p_user as mine', 'true as mine');
  if (TAG === 'gives-back') return swap(SQL2, 'references auth.users (id) on delete set null', 'references auth.users (id) on delete cascade');
  if (TAG === 'waits') return swap(SQL2, "  perform set_config('lock_timeout', '1000', true);\n", '');
  if (TAG === 'overload') return SQL2 + "\ncreate or replace function public.free_ai_reserve(p_user uuid, p_usd numeric, p_all numeric, p_young numeric, p_young_days int, p_account numeric default 0.5, p_kind text default 'question') returns jsonb language sql security definer set search_path = '' as $$ select public.free_ai_reserve_for_account(p_user, p_usd, p_all, p_young, p_young_days, p_account, p_kind) $$;\nnotify pgrst, 'reload schema';\n";
  return SQL2;
}
function planted() {
  let out = SQL;
  if (TAG === 'no-lock') out = SQL.replace(/ {6}perform pg_advisory_xact_lock[^\n]*\n/, '      null;\n').replace('  insert into public.free_ai_pool (day', '  perform pg_sleep(0.3);\n  insert into public.free_ai_pool (day');
  if (TAG === 'one-pool') out = SQL.replace("when v_young and v_spent_young + v_held_young + p_usd > p_young then 'young' end", 'end');
  if (['no-lock', 'one-pool'].includes(TAG) && out === SQL) throw new Error(`the ${TAG} plant changed nothing`);
  return out;
}

// --- the stack -------------------------------------------------------------------------------
teardown();
run('docker', ['network', 'create', NET]);
run('docker', ['run', '-d', '--name', PG, '--network', NET, '-e', 'POSTGRES_PASSWORD=postgres', pullPinned(PG_IMAGE)]);
const PREST_RUN = pullPinned(PREST_IMAGE);
await waitFor('postgres', () => {
  const r = spawnSync('docker', ['logs', PG], { encoding: 'utf8' });
  return ((r.stdout || '') + (r.stderr || '')).includes('init process complete') && spawnSync('docker', ['exec', PG, 'pg_isready', '-h', '127.0.0.1', '-U', 'postgres', '-q']).status === 0;
});
console.log(`  ${since()} postgres ready`);
const manifest = readFileSync(resolvePath(ROOT, 'supabase/migration-order.txt'), 'utf8').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l) => l.split(/\s+/));
for (const m of [MIG, MIG2]) check(`supabase/migration-order.txt lists ${m}, apply, once`, manifest.filter(([f, a]) => f === m && a === 'apply').length === 1);
// One psql for all of them: an exec per file takes minutes under a slow container runtime.
psqlAs('postgres', manifest.filter(([file, action]) => action === 'apply' && file !== MIG && file !== MIG2).map(([file]) => readFileSync(resolvePath(ROOT, 'supabase/migrations', file), 'utf8')).join('\n;\n'));
console.log(`  ${since()} migrations applied`);
admin(`alter role authenticator password 'testpw';`);
const JWT_SECRET = randomBytes(32).toString('hex'); // never printed, never stored
run('docker', ['run', '-d', '--name', PREST, '--network', NET, '-p', `${PORT}:3000`, '-e', `PGRST_DB_URI=postgres://authenticator:testpw@${PG}:5432/postgres`,
  '-e', 'PGRST_DB_SCHEMAS=public', '-e', 'PGRST_DB_ANON_ROLE=anon', '-e', 'PGRST_DB_POOL=30', '-e', `PGRST_JWT_SECRET=${JWT_SECRET}`, PREST_RUN]);
await waitFor('postgrest', async () => { try { return (await fetch(`http://127.0.0.1:${PORT}/profiles?select=id`)).status === 200; } catch { return false; } });
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const token = (role, sub) => {
  const t = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ role, ...(sub ? { sub } : {}), exp: Math.floor(Date.now() / 1000) + 3600 })}`;
  return `${t}.${createHmac('sha256', JWT_SECRET).update(t).digest('base64url')}`;
};
const SERVICE = token('service_role');
async function rest(method, path, body, jwt = SERVICE) {
  const r = await fetch(`http://127.0.0.1:${PORT}${path}`, { method, headers: { 'Content-Type': 'application/json', Prefer: 'return=representation', ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const text = await r.text();
  return { status: r.status, body: text ? JSON.parse(text) : null };
}
const reserve = (user, usd, all = 10, young = 6) => rest('POST', '/rpc/free_ai_reserve', { p_user: user, p_usd: usd, p_all: all, p_young: young, p_young_days: 7 });
const settle = (id, usd) => rest('POST', '/rpc/free_ai_settle', { p_id: id, p_usd: usd });
const ask = (user, usd, kind = 'question', cap = 0.5, all = 10, young = 6) => rest('POST', '/rpc/free_ai_reserve_for_account', { p_user: user, p_usd: usd, p_all: all, p_young: young, p_young_days: 7, p_account: cap, p_kind: kind });
const settle2 = (id, usd, known = usd) => rest('POST', '/rpc/free_ai_settle_for_account', { p_id: id, p_usd: usd, p_known: known });
/** A finished call of this account today. */
const spent = async (user, usd, known = usd) => settle2((await ask(user, Math.max(usd, 0.001), 'pages')).body.id, usd, known);
const clear = () => admin('truncate public.free_ai_pool;');
const total = () => admin(`select coalesce(sum(coalesce(spent_usd, held_usd)), 0)::numeric(12,2) || ' ' || coalesce(sum(coalesce(spent_usd, held_usd)) filter (where young), 0)::numeric(12,2) from public.free_ai_pool;`);

// supabase-js asks <url>/rest/v1/...; this answers it from PostgREST. For the app's own caller.
const gate = createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const r = await fetch(`http://127.0.0.1:${PORT}${req.url.replace('/rest/v1', '')}`, { method: req.method, headers: { 'Content-Type': 'application/json', Authorization: req.headers.authorization }, ...(chunks.length ? { body: Buffer.concat(chunks) } : {}) });
  res.writeHead(r.status, { 'Content-Type': 'application/json' });
  res.end(await r.text());
});
await new Promise((ok) => gate.listen(PORT + 1, '127.0.0.1', ok));
process.env.NEXT_PUBLIC_SUPABASE_URL = `http://127.0.0.1:${PORT + 1}`;
process.env.SUPABASE_SERVICE_ROLE_KEY = SERVICE;
const withTs = (b) => (/\.[a-z]+$/i.test(b) ? b : existsSync(b + '.ts') ? b + '.ts' : resolvePath(b, 'index.ts'));
registerHooks({
  resolve(spec, ctx, next) {
    if (spec.startsWith('@/')) return { url: pathToFileURL(withTs(resolvePath(ROOT, 'src', spec.slice(2)))).href, shortCircuit: true };
    if (spec.startsWith('.') && ctx.parentURL?.startsWith('file:') && ctx.parentURL.includes('/src/')) return { url: pathToFileURL(withTs(resolvePath(dirname(fileURLToPath(ctx.parentURL)), spec))).href, shortCircuit: true };
    return next(spec, ctx);
  },
});
const { openFreeHold } = await import(pathToFileURL(resolvePath(ROOT, 'src/lib/free-ceiling-server.ts')).href);
const said = [];
for (const k of ['warn', 'error']) console[k] = (...a) => said.push(a.join(' '));

const YOUNG = Array.from({ length: 12 }, () => randomUUID());
const OLD = Array.from({ length: 6 }, () => randomUUID());
// The approved line, from its code points (docs/copy/ARABIC_STRINGS_app_v30.md).
const AR = String.fromCodePoint(...'627 633 62A 646 641 62F 20 62D 633 627 628 643 20 62D 62F 651 20 627 644 64A 648 645 2E 20 62D 627 648 644 20 63A 62F 64B 627 2E'.split(' ').map((x) => parseInt(x, 16)));
const EDGE_IN = randomUUID();
const EDGE_OUT = randomUUID();
const user = (id, age) => `insert into auth.users (id, email, created_at) values ('${id}', '${id}@example.invalid', now() - interval '${age}');`;
admin([...YOUNG.map((id) => user(id, '1 day')), ...OLD.map((id) => user(id, '30 days')), user(EDGE_IN, '6 days 23 hours'), user(EDGE_OUT, '7 days 1 minute')].join('\n'));

console.log(`  ${since()} postgrest ready`);
console.log('1. without the migration');
{
  const r = await openFreeHold(YOUNG[0], 'free', 'en', 'web', 0.01, 'question');
  check('a Free call is refused with 503, no refusal code (so no offer), and it is logged', !r.allowed && r.status === 503 && r.code === undefined && said.some((l) => l.startsWith('[free-ceiling-unread]')), { r, said });
  const before = said.length;
  const p = await openFreeHold(YOUNG[0], 'pro', 'en', 'web', 0.01, 'question');
  check('Pro passes and is not asked', p.allowed && said.length === before);
}

const readVerify = (v) => { try { return psqlAs('postgres', v.query).trim().split('\n').sort(); } catch (e) { return [String(e.stderr).split('\n')[0]]; } };
const reload = async () => { await waitFor('the new functions', async () => (await settle(randomUUID(), 0)).status === 200, 20); };
const second = !['skip', 'no-account'].includes(TAG);
if (TAG !== 'skip') { psqlAs('postgres', planted()); if (second) psqlAs('postgres', planted2()); await reload(); }
if (second) await waitFor('the account functions', async () => (await settle2(randomUUID(), 0)).status === 200, 20);
try {
  console.log('2. the VERIFY');
  for (const [name, v, n] of [[MIG, V1, 11], [MIG2, V2, 15]]) {
    check(`${name}: the header counts its rows`, v.head === `-- Expected rows (${v.rows.length}):` && v.rows.length === n, `${v.head} ${v.rows.length}`);
    check('...after one apply of both: exactly the listed rows', JSON.stringify(readVerify(v)) === JSON.stringify(v.rows), readVerify(v));
  }
  if (TAG !== 'skip') { psqlAs('postgres', planted()); if (second) psqlAs('postgres', planted2()); }
  for (const [name, v] of [[MIG, V1], [MIG2, V2]]) check(`${name}: the same after a second apply`, JSON.stringify(readVerify(v)) === JSON.stringify(v.rows));
  await reload();
  check('no function has two versions for PostgREST to choose between', admin("select count(*) from (select proname from pg_proc where pronamespace = 'public'::regnamespace and (proname like 'free%' or proname like 'kf\\_%') group by 1 having count(*) > 1) x;") === '0');

  console.log('3. who may');
  for (const [who, jwt] of [['a student', token('authenticated', OLD[0])], ['anon', null]]) {
    const a = await rest('POST', '/rpc/free_ai_reserve', { p_user: OLD[0], p_usd: 1, p_all: 10, p_young: 6, p_young_days: 7 }, jwt);
    const b = await rest('POST', '/rpc/free_ai_settle', { p_id: randomUUID(), p_usd: 0 }, jwt);
    check(`${who} runs neither function (42501)`, a.body?.code === '42501' && b.body?.code === '42501', [a, b]);
    const a2 = await rest('POST', '/rpc/free_ai_reserve_for_account', { p_user: OLD[0], p_usd: 1, p_all: 10, p_young: 6, p_young_days: 7, p_account: 0.5, p_kind: 'question' }, jwt);
    const b2 = await rest('POST', '/rpc/free_ai_settle_for_account', { p_id: randomUUID(), p_usd: 0, p_known: 0 }, jwt);
    check(`${who} runs neither of the account's (42501)`, a2.body?.code === '42501' && b2.body?.code === '42501', [a2, b2]);
  }
  for (const [who, jwt] of [['a student', token('authenticated', OLD[0])], ['anon', null], ['service_role', SERVICE]]) {
    const all = [await rest('GET', '/free_ai_pool', null, jwt), await rest('POST', '/free_ai_pool', { day: '2026-12-29', young: false, held_usd: 1 }, jwt), await rest('PATCH', '/free_ai_pool?young=is.true', { spent_usd: 0 }, jwt), await rest('DELETE', '/free_ai_pool?young=is.true', null, jwt)];
    check(`${who} reads, adds, changes and deletes no row (42501 each)`, all.every((r) => r.body?.code === '42501'), all);
  }

  console.log('4. a burst cannot pass a pool');
  const b1 = await Promise.all(Array.from({ length: 120 }, (_, i) => reserve(YOUNG[i % 12], 0.25)));
  check('120 calls of 0.25 at once from young accounts: exactly 24 pass, 6.00 USD set aside', b1.filter((r) => r.body?.ok).length === 24 && total() === '6.00 6.00', `${b1.filter((r) => r.body?.ok).length} passed; all, young = ${total()}`);
  check('...every other one refused by the young pool, `busy` (nothing is spent yet)', b1.filter((r) => !r.body?.ok).every((r) => r.body?.pool === 'young' && r.body?.reason === 'busy'), b1.find((r) => !r.body?.ok)?.body);
  const b2 = await Promise.all(Array.from({ length: 60 }, (_, i) => reserve(OLD[i % 6], 0.25)));
  check('60 more from old accounts: exactly 16 pass, 10.00 USD in all', b2.filter((r) => r.body?.ok).length === 16 && total() === '10.00 6.00', `${b2.filter((r) => r.body?.ok).length} passed; ${total()}`);
  check('...refused by the pool of all', b2.filter((r) => !r.body?.ok).every((r) => r.body?.pool === 'all'));

  console.log('5. young and old');
  clear();
  await reserve(YOUNG[0], 6);
  const at = async (id) => (await reserve(id, 0.01)).body?.ok;
  check('with the young pool full: 6 days 23 hours is young', (await at(EDGE_IN)) === false);
  check('...7 days and a minute is not', (await at(EDGE_OUT)) === true);
  check('...an account that does not exist is young', (await at(randomUUID())) === false);

  console.log('6. settling');
  clear();
  const h = (await reserve(YOUNG[0], 5.9)).body;
  check('held 5.90: another 0.20 is `busy`', (await reserve(YOUNG[1], 0.2)).body?.reason === 'busy');
  check('settled at 0.01: true, once', (await settle(h.id, 0.01)).body === true && (await settle(h.id, 0)).body === false && total() === '0.01 0.01', total());
  check('...and the room is back', (await reserve(YOUNG[1], 0.2)).body?.ok === true);
  clear();
  const s = (await reserve(YOUNG[0], 5.9)).body;
  await settle(s.id, 5.9);
  const full = (await reserve(YOUNG[1], 0.2)).body;
  check('settled at 5.90: 0.20 more is `full`, naming the young pool and its total', full.reason === 'full' && full.pool === 'young' && Number(full.spent) === 5.9, full);
  clear();
  await reserve(YOUNG[0], 5.9);
  admin(`update public.free_ai_pool set at = at - interval '11 minutes';`);
  check('a hold eleven minutes old counts as spent', (await reserve(YOUNG[1], 0.2)).body?.reason === 'full');
  admin(`update public.free_ai_pool set day = day - 1;`);
  check('yesterday does not count', (await reserve(YOUNG[1], 0.2)).body?.ok === true);

  console.log("7. deleting the account, and the app's own caller");
  clear();
  const g = (await reserve(YOUNG[11], 6)).body;
  await settle(g.id, 6);
  admin(`delete from public.profiles where id = '${YOUNG[11]}'; delete from auth.users where id = '${YOUNG[11]}';`);
  check('the account that spent 6.00 is deleted: the pool stays full', (await reserve(YOUNG[0], 0.01)).body?.reason === 'full');
  said.length = 0;
  const r = await openFreeHold(YOUNG[0], 'free', 'en', 'web', 0.02, 'question');
  check('openFreeHold: 429, code free-day-full, the sentence', r.status === 429 && r.code === 'free-day-full' && /^The Free plan has reached today's limit\. It resets in about \d+ (hour|hours|minute|minutes)\.$/.test(r.error), r);
  const line = said.find((l) => l.startsWith('[free-ceiling-hit] ')) ?? '';
  check('...one [free-ceiling-hit] line: the pool, the total, the ceiling, and no account', said.length === 1 && JSON.parse(line.slice(19)).pool === 'young' && JSON.parse(line.slice(19)).spent_usd === 6 && JSON.parse(line.slice(19)).ceiling_usd === 6 && !line.includes(YOUNG[0]), said);
  const o = await openFreeHold(OLD[0], 'free', 'en', 'web', 0.02, 'question');
  o.hold.add(0.004); o.hold.add(0.001);
  await o.hold.close(); await o.hold.close();
  check('...an old account still passes, and its hold is settled at what it added up to (0.005)', o.allowed && admin(`select spent_usd from public.free_ai_pool where not young;`) === '0.005000');

  console.log('8. bad amounts');
  for (const usd of [0, -1, 'NaN', 10.01, null]) check(`reserve ${usd} raises`, (await reserve(OLD[0], usd)).body?.code === '22023');
  check('a null ceiling raises (it would let everything through)', (await reserve(OLD[0], 1, null, 6)).body?.code === '22023' && (await reserve(OLD[0], 1, 10, null)).body?.code === '22023');
  check('settle -1 raises', (await settle(randomUUID(), -1)).body?.code === '22023');

  console.log('9. a busy day');
  clear();
  admin(`insert into public.free_ai_pool (day, young, held_usd, spent_usd) select (now() at time zone 'utc')::date, g % 2 = 0, 0.01, 0.0002 from generate_series(1, 20000) g; analyze public.free_ai_pool;`);
  const times = [];
  for (let i = 0; i < 30; i++) { const t = performance.now(); await reserve(OLD[0], 0.001); times.push(performance.now() - t); }
  times.sort((a, b) => a - b);
  check(`20,000 calls in the day: a reserve takes ${times[15].toFixed(1)} ms (median of 30, HTTP included), under 100`, times[15] < 100);
  const mine = [];
  for (let i = 0; i < 30; i++) { const t = performance.now(); await ask(OLD[0], 0.001); mine.push(performance.now() - t); }
  mine.sort((a, b) => a - b);
  check(`...and with the account's cap ${mine[15].toFixed(1)} ms, under 100`, mine[15] < 100);

  console.log("10. one account's day: fifty at once");
  clear();
  const [A, B, C, D, E] = OLD;
  const why = (rs) => JSON.stringify(rs.reduce((n, r) => { const k = r.body?.ok ? 'passed' : `${r.body?.pool} ${r.body?.reason}`; return { ...n, [k]: (n[k] ?? 0) + 1 }; }, {}));
  const c1 = await Promise.all(Array.from({ length: 50 }, () => ask(A, 0.075)));
  check(`50 questions at once, 0.075 each: 7 pass (0.525, the cap and one call), the others are account busy (${why(c1)})`, why(c1) === '{"passed":7,"account busy":43}' || (c1.filter((r) => r.body?.ok).length === 7 && c1.filter((r) => r.body?.pool === 'account' && r.body?.reason === 'busy').length === 43));
  const c2 = await Promise.all([ask(B, 0.075), ask(YOUNG[1], 0.075)]);
  check('...another account is not touched, old or young', c2.every((r) => r.body?.ok));
  await Promise.all(c1.filter((r) => r.body?.ok).map((r) => settle2(r.body.id, 0.075)));
  const c3 = await Promise.all(Array.from({ length: 50 }, (_, i) => ask(A, 0.0001, ['question', 'summary', 'quiz', 'upload', 'pages'][i % 5])));
  check(`...once they have cost 0.525: 50 more of every kind, all account full (${why(c3)})`, c3.every((r) => r.body?.pool === 'account' && r.body?.reason === 'full' && Number(r.body.spent) === 0.525));
  check('...and the other account still asks', (await ask(B, 0.075)).body?.ok === true);

  console.log('11. a PDF, and one file at a time');
  clear();
  await spent(A, 0.49);
  const pdf = await ask(A, 0.755, 'upload');
  check('0.49 spent: a PDF held at 0.755 passes', pdf.body?.ok === true, pdf.body);
  const p2 = await ask(A, 0.0001, 'upload');
  check('...a second file while it is read is `busy`', p2.body?.pool === 'account' && p2.body?.reason === 'busy', p2.body);
  check('...a question and photographed pages are not', (await ask(A, 0.005)).body?.ok === true && (await ask(A, 0.001, 'pages')).body?.ok === true);
  await settle2(pdf.body.id, 0.001);
  check('...once it is read, the next file passes', (await ask(A, 0.755, 'upload')).body?.ok === true);
  clear();
  await spent(A, 0.5);
  const p3 = await ask(A, 0.755, 'upload');
  check('0.50 spent: nothing passes', p3.body?.reason === 'full' && p3.body?.pool === 'account' && (await ask(A, 0.0001)).body?.reason === 'full', p3.body);
  clear();
  const c4 = await Promise.all(Array.from({ length: 20 }, () => ask(C, 0.3, 'upload')));
  check(`20 files at once from one account: one passes (${why(c4)})`, c4.filter((r) => r.body?.ok).length === 1);

  console.log('12. a call that died, a cost nobody knows, another day');
  clear();
  await ask(A, 0.755, 'upload');
  admin("update public.free_ai_pool set at = at - interval '11 minutes';");
  const d1 = await ask(A, 0.755, 'upload');
  check('a PDF that died eleven minutes ago: the account goes on, the pool has counted 0.755', d1.body?.ok === true && Number(d1.body.spent) === 0.755, d1.body);
  clear();
  const f1 = (await ask(A, 0.755, 'upload')).body;
  check('0.755 of which 0.002 is known: settled once', (await settle2(f1.id, 0.755, 0.002)).body === true && (await settle2(f1.id, 0, 0)).body === false && total() === '0.76 0.00', total());
  const f2 = await ask(A, 0.755, 'upload');
  check('...the account goes on, the pool has all of it', f2.body?.ok === true && Number(f2.body.spent) === 0.755, f2.body);
  clear();
  await spent(A, 0.5);
  admin('update public.free_ai_pool set day = day - 1;');
  check('yesterday does not count', (await ask(A, 0.075)).body?.ok === true);

  console.log('13. deleting the account');
  clear();
  await spent(E, 0.4);
  await ask(E, 0.05);
  const before = total();
  admin(`delete from public.profiles where id = '${E}';`);
  // As GoTrue deletes it: its own role, which may not write the pool itself.
  admin(`set role supabase_auth_admin; delete from auth.users where id = '${E}';`);
  check(`the pool keeps every cent (${before}, then ${total()})`, total() === before && before === '0.45 0.00');
  check('...and names nobody', admin('select count(*) from public.free_ai_pool where user_id is not null;') === '0' && admin('select count(*) from public.free_ai_pool;') === '2');
  const gone = await ask(E, 0.01);
  check('...a call from the account that is gone is not taken', gone.body?.ok === false && gone.body?.reason === 'busy', gone.body);
  clear();
  const deleting = spawn('docker', ['exec', '-i', PG, 'psql', '-U', 'supabase_admin', '-d', 'postgres', '-qtA'], { stdio: ['pipe', 'ignore', 'ignore'] });
  const deleted = new Promise((r) => deleting.on('close', r));
  deleting.stdin.end(`begin; delete from public.profiles where id = '${D}'; delete from auth.users where id = '${D}'; select pg_sleep(6); rollback;`);
  await waitFor('the deletion', () => admin("select count(*) from pg_stat_activity where query like '%pg_sleep(6)%' and state = 'active' and pid <> pg_backend_pid();") !== '0', 10);
  const t1 = performance.now();
  const own = ask(D, 0.01).then((r) => [r, performance.now() - t1]);
  await new Promise((r) => setTimeout(r, 150));
  const [other, otherMs] = await ask(B, 0.01).then((r) => [r, performance.now() - t1]);
  const [mineR, mineMs] = await own;
  check(`while an account is being deleted, its own call gives up (${mineR.body?.code}, ${Math.round(mineMs)} ms) and the others wait no longer (${Math.round(otherMs)} ms)`, mineR.body?.code === '55P03' && other.body?.ok === true && otherMs < 3000);
  await deleted;

  console.log("14. the app's own caller");
  clear();
  await spent(A, 0.5);
  for (const [locale, platform, line] of [['en', 'web', "Your account has used today's limit. Try again tomorrow."], ['en', 'native', "Your account has used today's limit. Try again tomorrow."], ['ar', 'web', AR], ['ar', 'native', AR]]) {
    said.length = 0;
    const x = await openFreeHold(A, 'free', locale, platform, 0.02, 'question');
    const l = said[0] ?? '';
    check(`${locale}, ${platform}: 429 account-day-full and the line alone; one log line that names nobody`, x.status === 429 && x.code === 'account-day-full' && x.error === line && said.length === 1 && l.startsWith('[account-day-full] ') && JSON.parse(l.slice(19)).ceiling_usd === 0.5 && !l.includes(A), { x, said });
  }
  check('Pro passes all the same', (await openFreeHold(A, 'pro', 'en', 'web', 0.02, 'question')).allowed);
  clear(); said.length = 0;
  const u1 = await openFreeHold(A, 'free', 'en', 'web', 0.755, 'upload');
  const u2 = await openFreeHold(A, 'free', 'en', 'web', 0.755, 'upload');
  check('a second file at once: 503, no code, its own log tag', u1.allowed && u2.status === 503 && u2.code === undefined && said.length === 1 && said[0].startsWith('[account-day-busy] '), { u2, said });
  u1.hold.maybe(0.7);
  u1.hold.add(0.0013);
  await u1.hold.close();
  const row = () => admin('select spent_usd || chr(32) || known_usd from public.free_ai_pool where spent_usd is not null order by at desc limit 1;');
  check(`our service never answered: the pool has 0.7013, the account 0.0013 (${row()})`, row() === '0.701300 0.001300');
  const u3 = await openFreeHold(A, 'free', 'en', 'web', 0.075, 'question');
  await u3.hold.paid(Promise.reject(new Error('Connection error.'))).catch(() => {});
  u3.hold.add(0.005);
  await u3.hold.close();
  check(`a broken connection: the pool has the whole hold and what is known, the account what is known (${row()})`, row() === '0.080000 0.005000' || row() === '0.075000 0.005000');
  clear();
  // A cap of 100 here, so that the pool is the limit that is met. The twelfth young account was deleted in section 7.
  const young = await Promise.all(Array.from({ length: 120 }, (_, i) => ask(YOUNG[i % 11], 0.25, 'pages', 100)));
  check(`the young pool holds through the new function: 120 at once of 0.25, exactly 24 pass, the others young busy (${total()}, ${why(young)})`, young.filter((r) => r.body?.ok).length === 24 && total() === '6.00 6.00' && young.filter((r) => r.body?.pool === 'young' && r.body?.reason === 'busy').length === 96, why(young));
  clear();
  admin("insert into public.free_ai_pool (day, young, held_usd, spent_usd) values ((now() at time zone 'utc')::date, true, 6, 6);");
  const w = await openFreeHold(YOUNG[0], 'free', 'en', 'web', 0.02, 'question');
  check("the young pool full, this account's day not: free-day-full, as before", w.status === 429 && w.code === 'free-day-full', w);
  const burst = await Promise.all(Array.from({ length: 80 }, (_, i) => ask(OLD[i % 4], 0.2, 'pages', 100)));
  check(`the pool of all: 80 at once of 0.20 from old accounts, exactly 20 pass (${total()})`, burst.filter((r) => r.body?.ok).length === 20 && total() === '10.00 6.00', why(burst));
  for (const [name, r] of [['no cap', await ask(A, 0.1, 'question', null)], ['a cap of 0', await ask(A, 0.1, 'question', 0)], ['a cap of NaN', await ask(A, 0.1, 'question', 'NaN')], ['an unknown kind', await ask(A, 0.1, 'poem')], ['no kind', await ask(A, 0.1, null)], ['more known than spent', await settle2(randomUUID(), 0.1, 0.2)]]) check(`${name} raises`, r.body?.code === '22023', r.body);
} catch (e) {
  check('the proof ran to its end', false, String(e?.stack ?? e).slice(0, 400));
}
gate.close();
console.log(`\n${pass} passed, ${failures.length} failed (${since()})`);
for (const f of failures) console.log(`  ! ${f}`);
process.exit(failures.length ? 1 : 0);
