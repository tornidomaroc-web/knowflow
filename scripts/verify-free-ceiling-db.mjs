/**
 * Executable proof of the Free daily ceiling's SQL
 * (supabase/migrations/20261229_free_daily_ceiling.sql) on Supabase's own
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
 *
 * Forced cases, each of which the CI job asserts FAILS:
 *   KF_CEILING_PLANT=skip      the migration left out;
 *   KF_CEILING_PLANT=no-lock   without the lock, and a pause before the insert;
 *   KF_CEILING_PLANT=one-pool  young accounts not held to their own pool.
 *
 * Requires Docker. Usage: node --experimental-strip-types scripts/verify-free-ceiling-db.mjs
 */
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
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
const PLANTS = ['skip', 'no-lock', 'one-pool'];
if (TAG !== 'real' && !PLANTS.includes(TAG)) { console.error(`unknown KF_CEILING_PLANT=${TAG}`); process.exit(2); }
const PORT = 3980 + ['real', ...PLANTS].indexOf(TAG) * 2; // 3980 to 3987; the other proofs use 3991 up
const MIG = '20261229_free_daily_ceiling.sql';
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

const SQL = readFileSync(resolvePath(ROOT, 'supabase/migrations', MIG), 'utf8').replace(/\r\n/g, '\n');
const LINES = SQL.split('\n');
const from = (head) => LINES.findIndex((l) => l.startsWith(head));
const VERIFY = LINES.slice(from('-- VERIFY') + 1, from('-- Expected rows') - 1).map((l) => l.replace(/^-- ?/, '')).join('\n');
const EXPECTED = LINES.slice(from('-- Expected rows') + 1).filter((l) => l.startsWith('--   ')).map((l) => l.slice(5).split('|').map((x) => x.trim()).join('|'));
function planted() {
  let out = SQL;
  if (TAG === 'no-lock') out = SQL.replace(/ {6}perform pg_advisory_xact_lock[^\n]*\n/, '      null;\n').replace('  insert into public.free_ai_pool (day', '  perform pg_sleep(0.3);\n  insert into public.free_ai_pool (day');
  if (TAG === 'one-pool') out = SQL.replace("when v_young and v_spent_young + v_held_young + p_usd > p_young then 'young' end", 'end');
  if (TAG !== 'real' && out === SQL) throw new Error(`the ${TAG} plant changed nothing`);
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
check(`supabase/migration-order.txt lists ${MIG}, apply, once`, manifest.filter(([f, a]) => f === MIG && a === 'apply').length === 1);
// One psql for all of them: an exec per file takes minutes under a slow container runtime.
psqlAs('postgres', manifest.filter(([file, action]) => action === 'apply' && file !== MIG).map(([file]) => readFileSync(resolvePath(ROOT, 'supabase/migrations', file), 'utf8')).join('\n;\n'));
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
const EDGE_IN = randomUUID();
const EDGE_OUT = randomUUID();
const user = (id, age) => `insert into auth.users (id, email, created_at) values ('${id}', '${id}@example.invalid', now() - interval '${age}');`;
admin([...YOUNG.map((id) => user(id, '1 day')), ...OLD.map((id) => user(id, '30 days')), user(EDGE_IN, '6 days 23 hours'), user(EDGE_OUT, '7 days 1 minute')].join('\n'));

console.log(`  ${since()} postgrest ready`);
console.log('1. without the migration');
{
  const r = await openFreeHold(YOUNG[0], 'free', 'en', 'web', 0.01);
  check('a Free call is refused with 503, no refusal code (so no offer), and it is logged', !r.allowed && r.status === 503 && r.code === undefined && said.some((l) => l.startsWith('[free-ceiling-unread]')), { r, said });
  const before = said.length;
  const p = await openFreeHold(YOUNG[0], 'pro', 'en', 'web', 0.01);
  check('Pro passes and is not asked', p.allowed && said.length === before);
}

const readVerify = () => { try { return psqlAs('postgres', VERIFY).trim().split('\n').sort(); } catch (e) { return [String(e.stderr).split('\n')[0]]; } };
const reload = async () => { await waitFor('the new functions', async () => (await settle(randomUUID(), 0)).status === 200, 20); };
if (TAG !== 'skip') { psqlAs('postgres', planted()); await reload(); }
try {
  console.log('2. the VERIFY');
  check('the header counts its rows', LINES[from('-- Expected rows')] === `-- Expected rows (${EXPECTED.length}):` && EXPECTED.length === 11);
  check('after one apply: exactly the listed rows', JSON.stringify(readVerify()) === JSON.stringify([...EXPECTED].sort()), readVerify());
  if (TAG !== 'skip') psqlAs('postgres', planted());
  check('after a second apply: the same', JSON.stringify(readVerify()) === JSON.stringify([...EXPECTED].sort()));

  console.log('3. who may');
  for (const [who, jwt] of [['a student', token('authenticated', OLD[0])], ['anon', null]]) {
    const a = await rest('POST', '/rpc/free_ai_reserve', { p_user: OLD[0], p_usd: 1, p_all: 10, p_young: 6, p_young_days: 7 }, jwt);
    const b = await rest('POST', '/rpc/free_ai_settle', { p_id: randomUUID(), p_usd: 0 }, jwt);
    check(`${who} runs neither function (42501)`, a.body?.code === '42501' && b.body?.code === '42501', [a, b]);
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
  const r = await openFreeHold(YOUNG[0], 'free', 'en', 'web', 0.02);
  check('openFreeHold: 429, code free-day-full, the sentence', r.status === 429 && r.code === 'free-day-full' && /^The Free plan has reached today's limit\. It resets in about \d+ (hour|hours|minute|minutes)\.$/.test(r.error), r);
  const line = said.find((l) => l.startsWith('[free-ceiling-hit] ')) ?? '';
  check('...one [free-ceiling-hit] line: the pool, the total, the ceiling, and no account', said.length === 1 && JSON.parse(line.slice(19)).pool === 'young' && JSON.parse(line.slice(19)).spent_usd === 6 && JSON.parse(line.slice(19)).ceiling_usd === 6 && !line.includes(YOUNG[0]), said);
  const o = await openFreeHold(OLD[0], 'free', 'en', 'web', 0.02);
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
} catch (e) {
  check('the proof ran to its end', false, String(e?.stack ?? e).slice(0, 400));
}
gate.close();
console.log(`\n${pass} passed, ${failures.length} failed (${since()})`);
for (const f of failures) console.log(`  ! ${f}`);
process.exit(failures.length ? 1 : 0);
