/**
 * Executable proof of supabase/migrations/20261231_funnel_records.sql on
 * Supabase's own postgres image with every migration of the manifest applied
 * in order, and PostgREST with a JWT secret made for the run (the harness of
 * verify-free-ceiling-db.mjs). The app's own writers (src/lib/funnel-server.ts)
 * run against it, so what is proved is what production will do.
 *
 *   1. before the migration every writer answers false, throws nothing and logs
 *      one `kf-funnel-lost` line that names no account;
 *   2. the VERIFY answers the listed rows, after one apply and after two; no
 *      table has a column /privacy does not name (no time beside the day);
 *   3. a student and a visitor read and write nothing, run nothing; the server
 *      neither changes nor deletes a row;
 *   4. where an account was made: the first word stands, thirty at once leave
 *      one row, a platform outside the list is refused;
 *   5. an offer: one row per account, place and UTC day, thirty at once too; the
 *      next day is a new row; the lists of the SQL and of the code are one;
 *   6. /pricing: 120 at once are 120; the day stops at 20,000 and says no more;
 *      ten more after that are quick and change nothing; tomorrow counts;
 *   7. none of it is an iap_events row, and deleting the account removes its own;
 *   8. scripts/sql/read-funnel.sql counts a known world correctly.
 *
 * KF_FUNNEL_DB_PLANT=<name> puts one fault in the migration (PLANTS); the CI
 * job asserts that each fails on the finding it names.
 * KF_FUNNEL_DB_PORT moves the two ports.
 *
 * Requires Docker. Usage: node --experimental-strip-types scripts/verify-funnel-records-db.mjs
 *   … --plants    every planted fault, several at a time
 */
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, resolve as resolvePath } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { pullPinned } from './lib/pinned-image.mjs';
import { installTsxHooks } from './lib/tsx-hooks.mjs';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
const MIG = '20261231_funnel_records.sql';
const PLANTS = {
  skip: { want: 'exactly the listed rows' },
  'student-reads': { from: "grant select, insert on table public.signup_platforms, public.offer_views to service_role;", to: "grant select, insert on table public.signup_platforms, public.offer_views to service_role; grant select on table public.offer_views to authenticated;", want: 'a student reads' },
  'student-counts': { from: 'grant execute on function public.kf_pricing_view() to service_role;', to: 'grant execute on function public.kf_pricing_view() to service_role, anon;', want: 'a visitor runs kf_pricing_view' },
  'no-select': { from: 'grant select, insert on table public.signup_platforms', to: 'grant insert on table public.signup_platforms', want: 'the first word stands' },
  'every-sight': { from: 'primary key (user_id, place, day)', to: 'primary key (user_id, place, day, platform)', want: 'the same place twice in a day is one row' },
  'offer-time': { from: "  platform text not null,\n  primary key (user_id, place, day)", to: "  platform text not null,\n  seen_at timestamptz not null default now(),\n  primary key (user_id, place, day)", want: 'offer_views holds what /privacy names and nothing more' },
  'signup-time': { from: "  platform text not null\n);", to: "  platform text not null,\n  recorded_at timestamptz not null default now()\n);", want: 'signup_platforms holds what /privacy names and nothing more' },
  'place-missing': { from: "'refusal-camera', ", to: '', want: 'every place of the code is one of the table' },
  // Both guards at once: either one alone still stops the day.
  'no-ceiling': { from: `  if exists (select 1 from public.pricing_views p where p.day = v_day and p.views >= 20000) then
    return false;
  end if;
  insert into public.pricing_views as p (day, views) values (v_day, 1)
    on conflict (day) do update set views = p.views + 1 where p.views < 20000;`, to: '  insert into public.pricing_views as p (day, views) values (v_day, 1)\n    on conflict (day) do update set views = least(p.views + 1, 20000);', want: 'says it is full' },
  'lost-count': { from: '    on conflict (day) do update set views = p.views + 1 where p.views < 20000;', to: '    on conflict (day) do nothing;', want: '120 views at once are 120' },
  orphans: { from: 'user_id uuid not null references auth.users (id) on delete cascade,\n  place', to: 'user_id uuid not null,\n  place', want: 'deleting the account removes its rows' },
};
const TAG = process.env.KF_FUNNEL_DB_PLANT || 'real';
if (TAG !== 'real' && !PLANTS[TAG]) { console.error(`unknown KF_FUNNEL_DB_PLANT=${TAG}`); process.exit(2); }

if (process.argv.includes('--plants')) {
  const names = Object.keys(PLANTS);
  let blind = 0;
  const one = (name) => new Promise((done) => {
    const p = spawn(process.execPath, ['--experimental-strip-types', fileURLToPath(import.meta.url)], { env: { ...process.env, KF_FUNNEL_DB_PLANT: name } });
    let out = '';
    for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { out += d; });
    p.on('exit', (code) => {
      const hit = out.split('\n').find((l) => l.startsWith('  FAIL') && l.includes(PLANTS[name].want));
      const ok = code !== 0 && /\d+ passed, \d+ failed/.test(out) && hit;
      if (!ok) blind += 1;
      console.log(ok ? `caught ${name}: ${hit.trim().slice(0, 180)}` : `BLIND  ${name} (exit ${code})\n${out.split('\n').slice(-15).join('\n')}`);
      done();
    });
  });
  await Promise.all([0, 1, 2].map(async (k) => { for (let i = k; i < names.length; i += 3) await one(names[i]); }));
  console.log(blind ? `FAIL: ${blind} planted fault(s) not caught` : `PASS: ${names.length} planted fault(s), each caught by its own finding`);
  process.exit(blind ? 1 : 0);
}

const PG = `kf-funnel-pg-${TAG}`;
const PREST = `kf-funnel-prest-${TAG}`;
const NET = `kf-funnel-net-${TAG}`;
const PORT = Number(process.env.KF_FUNNEL_DB_PORT ?? 3910 + ['real', ...Object.keys(PLANTS)].indexOf(TAG) * 2); // 3910 to 3933
const PG_IMAGE = 'supabase/postgres@sha256:80d7b27c3e8d77cfa7226eee9508671796da214781ff15a35b3670d7ad5ee453';
const PREST_IMAGE = 'postgrest/postgrest:v16.4@sha256:d155c6718ed9a9f990d159a2ab7c0a3f16944dbb6d0a0344557421042acfe0df';

const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], ...opts });
const quiet = (cmd, args) => { try { return run(cmd, args); } catch { return ''; } };
const psqlAs = (user, sql) => run('docker', ['exec', '-i', PG, 'psql', '-U', user, '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-qtA'], { input: sql });
const admin = (sql) => psqlAs('supabase_admin', sql).trim();
function teardown() { quiet('docker', ['rm', '-f', PG, PREST]); quiet('docker', ['network', 'rm', NET]); }
process.on('exit', teardown);
async function waitFor(label, probe, seconds = 150) {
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

const lf = (p) => readFileSync(resolvePath(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const SQL = lf(`supabase/migrations/${MIG}`);
const plant = PLANTS[TAG];
if (plant?.from && SQL.split(plant.from).length !== 2) throw new Error(`the ${TAG} plant does not fit the migration`);
const APPLY = plant?.from ? SQL.replace(plant.from, () => plant.to) : SQL;
const L = SQL.split('\n');
const at = (head) => L.findIndex((l) => l.startsWith(head));
const VERIFY = L.slice(at('-- VERIFY') + 1, at('-- Expected rows') - 1).map((l) => l.replace(/^-- ?/, '')).join('\n');
const WANT = L.slice(at('-- Expected rows') + 1).filter((l) => /^-- {3}\w/.test(l)).map((l) => l.slice(5).replace(/\s*\|\s*/, '|').trim());

teardown();
run('docker', ['network', 'create', NET]);
run('docker', ['run', '-d', '--name', PG, '--network', NET, '-e', 'POSTGRES_PASSWORD=postgres', pullPinned(PG_IMAGE)]);
const PREST_RUN = pullPinned(PREST_IMAGE);
await waitFor('postgres', () => {
  const r = spawnSync('docker', ['logs', PG], { encoding: 'utf8' });
  return ((r.stdout || '') + (r.stderr || '')).includes('init process complete') && spawnSync('docker', ['exec', PG, 'pg_isready', '-h', '127.0.0.1', '-U', 'postgres', '-q']).status === 0;
});
const manifest = lf('supabase/migration-order.txt').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l) => l.split(/\s+/));
check(`supabase/migration-order.txt lists ${MIG}, apply, once`, manifest.filter(([f, a]) => f === MIG && a === 'apply').length === 1);
psqlAs('postgres', manifest.filter(([file, action]) => action === 'apply' && file !== MIG).map(([file]) => lf(`supabase/migrations/${file}`)).join('\n;\n'));
admin(`alter role authenticator password 'testpw';`);
const JWT_SECRET = randomBytes(32).toString('hex'); // never printed, never stored
run('docker', ['run', '-d', '--name', PREST, '--network', NET, '-p', `127.0.0.1:${PORT}:3000`, '-e', `PGRST_DB_URI=postgres://authenticator:testpw@${PG}:5432/postgres`,
  '-e', 'PGRST_DB_SCHEMAS=public', '-e', 'PGRST_DB_ANON_ROLE=anon', '-e', 'PGRST_DB_POOL=30', '-e', `PGRST_JWT_SECRET=${JWT_SECRET}`, PREST_RUN]);
await waitFor('postgrest', async () => { try { return (await fetch(`http://127.0.0.1:${PORT}/profiles?select=id`)).status === 200; } catch { return false; } });
console.log(`  ${since()} the stack is up, every other migration applied`);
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

// supabase-js asks <url>/rest/v1/...; this answers it from PostgREST, headers and all (Prefer is what is proved).
const gate = createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const pick = Object.fromEntries(['authorization', 'prefer', 'content-type', 'accept'].filter((k) => req.headers[k]).map((k) => [k, req.headers[k]]));
  const r = await fetch(`http://127.0.0.1:${PORT}${req.url.replace('/rest/v1', '')}`, { method: req.method, headers: pick, ...(chunks.length ? { body: Buffer.concat(chunks) } : {}) });
  res.writeHead(r.status, { 'Content-Type': 'application/json' });
  res.end(await r.text());
});
await new Promise((ok) => gate.listen(PORT + 1, '127.0.0.1', ok));
process.env.NEXT_PUBLIC_SUPABASE_URL = `http://127.0.0.1:${PORT + 1}`;
process.env.SUPABASE_SERVICE_ROLE_KEY = SERVICE;
installTsxHooks(ROOT, { 'next/server': `export const after = () => {};` });
const F = await import(pathToFileURL(resolvePath(ROOT, 'src/lib/funnel.ts')).href);
const S = await import(pathToFileURL(resolvePath(ROOT, 'src/lib/funnel-server.ts')).href);
const said = [];
const realError = console.error;
console.error = (...a) => { const l = a.join(' '); if (l.includes('kf-funnel')) said.push(l); };

const [A, B, C, D] = Array.from({ length: 4 }, () => randomUUID());
const user = (id, email = `${id}@example.invalid`) => `insert into auth.users (id, email, created_at) values ('${id}', '${email}', now());`;
admin([A, B, C, D].map((id) => user(id)).join('\n'));

try {
  console.log('1. before the migration');
  const lost = [await S.recordSignupPlatform(A, 'web'), await S.recordOfferSeen(A, 'home', 'web'), await S.recordPricingView()];
  check('every writer answers false and throws nothing', lost.every((x) => x === false), lost);
  check('one line each, by its tag, naming no account', said.length === 3 && said.every((l) => JSON.parse(l).tag === 'kf-funnel-lost' && !l.includes(A)), said);
  said.length = 0;

  if (TAG !== 'skip') psqlAs('postgres', APPLY);
  console.log('2. the VERIFY');
  const readVerify = () => { try { return psqlAs('postgres', VERIFY).trim().split('\n'); } catch (e) { return [String(e.stderr).split('\n')[0]]; } };
  check(`the header counts its rows (${WANT.length})`, L[at('-- Expected rows')] === `-- Expected rows (${WANT.length}):` && WANT.length === 25);
  check('after one apply: exactly the listed rows', JSON.stringify(readVerify()) === JSON.stringify(WANT), readVerify());
  if (TAG !== 'skip') psqlAs('postgres', APPLY);
  check('the same after a second apply', JSON.stringify(readVerify()) === JSON.stringify(WANT));
  await waitFor('the new tables in the API', async () => TAG === 'skip' || (await rest('POST', '/rpc/kf_pricing_view')).status === 200, 20);
  admin('truncate public.pricing_views;');

  // docs/copy-drafts/funnel_records.md names the clause of each. A time beside the day is what the text does not say.
  const columns = (t) => admin(`select string_agg(column_name || ' ' || data_type, ', ' order by ordinal_position) from information_schema.columns where table_schema = 'public' and table_name = '${t}';`);
  for (const [t, want] of [['signup_platforms', 'user_id uuid, platform text'], ['offer_views', 'user_id uuid, place text, day date, platform text'], ['pricing_views', 'day date, views integer']]) check(`${t} holds what /privacy names and nothing more`, columns(t) === want, columns(t));

  console.log('3. who may');
  const NEW = { signup_platforms: { user_id: B, platform: 'web' }, offer_views: { user_id: B, place: 'home', platform: 'web' }, pricing_views: { day: '2026-12-31', views: 1 } };
  for (const [who, jwt] of [['a student', token('authenticated', B)], ['a visitor', null]]) {
    for (const [table, row] of Object.entries(NEW)) {
      const col = Object.keys(row)[0];
      const all = [await rest('GET', `/${table}`, null, jwt), await rest('POST', `/${table}`, row, jwt), await rest('PATCH', `/${table}?${col}=eq.${row[col]}`, row, jwt), await rest('DELETE', `/${table}?${col}=eq.${row[col]}`, null, jwt)];
      check(`${who} reads, adds, changes and deletes nothing in ${table} (42501 each)`, all.every((r) => r.body?.code === '42501'), all.map((r) => [r.status, r.body?.code]));
    }
    const f = await rest('POST', '/rpc/kf_pricing_view', null, jwt);
    check(`${who} runs kf_pricing_view: refused (42501)`, f.body?.code === '42501', f);
  }
  await S.recordSignupPlatform(C, 'web');
  for (const [table, patch] of [['signup_platforms', { platform: 'app' }], ['offer_views', { platform: 'app' }], ['pricing_views', { views: 5 }]]) {
    const col = table === 'pricing_views' ? 'views=gt.0' : `user_id=eq.${C}`;
    const all = [await rest('PATCH', `/${table}?${col}`, patch), await rest('DELETE', `/${table}?${col}`)];
    check(`the server neither changes nor deletes a row of ${table} (42501 each)`, all.every((r) => r.body?.code === '42501'), all.map((r) => [r.status, r.body?.code]));
  }

  console.log('4. where an account was made');
  said.length = 0;
  const first = [await S.recordSignupPlatform(A, 'app'), await S.recordSignupPlatform(A, 'web'), await S.recordSignupPlatform(A, 'android')];
  check('the first word stands: app, then web, then android is app, with no error', first.every(Boolean) && admin(`select string_agg(platform, ',') from public.signup_platforms where user_id = '${A}';`) === 'app', [first, said]);
  await Promise.all(Array.from({ length: 30 }, (_, i) => S.recordSignupPlatform(B, F.FUNNEL_PLATFORMS[i % 3])));
  check('thirty at once leave one row', admin(`select count(*) from public.signup_platforms where user_id = '${B}';`) === '1');
  check('a platform outside the list is refused', !(await S.recordSignupPlatform(D, 'windows')) && admin(`select count(*) from public.signup_platforms where user_id = '${D}';`) === '0');

  console.log('5. an offer');
  const each = await Promise.all(F.OFFER_PLACES.map((p) => S.recordOfferSeen(A, p, 'app')));
  check('every place of the code is one of the table', each.every(Boolean), F.OFFER_PLACES.filter((_, i) => !each[i]));
  const listed = [...SQL.match(/place in \(([\s\S]*?)\)/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  check('...and the other way round, ten of them', listed.join() === F.OFFER_PLACES.join() && listed.length === 10, listed);
  check('a place outside the list is refused', !(await S.recordOfferSeen(A, 'direct', 'app')));
  const again = await Promise.all(Array.from({ length: 30 }, () => S.recordOfferSeen(A, 'home', 'web')));
  check('the same place twice in a day is one row (thirty at once), the first platform kept, no error', again.every(Boolean) && admin(`select count(*) || ' ' || min(platform) from public.offer_views where user_id = '${A}' and place = 'home';`) === '1 app', admin(`select count(*) from public.offer_views where user_id = '${A}' and place = 'home';`));
  admin(`update public.offer_views set day = day - 1 where user_id = '${A}' and place = 'home';`);
  await S.recordOfferSeen(A, 'home', 'app');
  check('the next day is a new row, and the day is UTC', admin(`select count(*) || ' ' || bool_and(day in ((now() at time zone 'utc')::date, (now() at time zone 'utc')::date - 1)) from public.offer_views where user_id = '${A}' and place = 'home';`) === '2 true');

  console.log('6. /pricing');
  const views = () => admin(`select coalesce(string_agg(views::text, ','), 'none') from public.pricing_views where day = (now() at time zone 'utc')::date;`);
  const many = await Promise.all(Array.from({ length: 120 }, () => S.recordPricingView()));
  check('120 views at once are 120', many.every(Boolean) && views() === '120', views());
  admin('update public.pricing_views set views = 19998;');
  const last = [];
  for (let i = 0; i < 4; i++) last.push((await rest('POST', '/rpc/kf_pricing_view')).body);
  check('the day stops at 20,000 and says it is full', JSON.stringify(last) === '[true,true,false,false]' && views() === '20000', [last, views()]);
  const from = Date.now();
  await Promise.all(Array.from({ length: 200 }, () => rest('POST', '/rpc/kf_pricing_view')));
  check(`a flood after that changes nothing and does not queue (200 in ${Date.now() - from} ms)`, views() === '20000' && Date.now() - from < 5000);
  check('the table refuses more, whoever writes', (() => { try { admin('update public.pricing_views set views = 20001;'); return false; } catch (e) { return String(e.stderr).includes('pricing_views_views_check'); } })());
  admin('update public.pricing_views set day = day - 1;');
  await S.recordPricingView();
  check('the next day counts from one, in one row', views() === '1' && admin('select count(*) from public.pricing_views;') === '2');
  check('no column of it could hold who', admin(`select string_agg(column_name, ',' order by ordinal_position) from information_schema.columns where table_name = 'pricing_views';`) === 'day,views');

  console.log('7. beside the rest');
  check("not one of these is a paywall event: the 200 a day are the purchase's", admin('select count(*) from public.iap_events;') === '0');

  console.log('8. the funnel');
  // The world it counts: B on the web saw two offers; C (web) saw none; A (app) saw ten and opened the paywall twice; D has no platform. E is the owner's, G bought in Apple's sandbox, F signed up in the app and never opened the mail.
  const [E, F1, G] = [randomUUID(), randomUUID(), randomUUID()];
  admin(user(F1) + user(G) + `update auth.users set raw_user_meta_data = '{"signup_platform": "app"}' where id = '${F1}'; update auth.users set raw_user_meta_data = '{"signup_platform": "a guess"}' where id = '${D}'; insert into public.apple_subscriptions (user_id, original_transaction_id, product_id, environment, status, last_transaction_id, last_signed_at) values ('${G}', '1', 'p', 'Sandbox', 'expired', '1', now());`);
  admin(user(E, 'Owner@Example.invalid') + `insert into public.offer_views (user_id, place, platform) values ('${E}', 'home', 'web'); delete from public.signup_platforms where user_id = '${B}'; insert into public.signup_platforms (user_id, platform) values ('${B}', 'web');`);
  await S.recordOfferSeen(B, 'home', 'web');
  await S.recordOfferSeen(B, 'pricing', 'web');
  admin(`insert into public.iap_events (user_id, event, source) values ('${A}', 'paywall_opened', 'home'), ('${A}', 'paywall_opened', 'home'), ('${A}', 'subscribe_pressed', 'home');`);
  const funnel = lf('scripts/sql/read-funnel.sql').replace("date '2027-01-01'", "(now() at time zone 'utc')::date").replace("'OWNER-ADDRESS-HERE'", "' owner@example.invalid'");
  const rows = psqlAs('postgres', funnel).trim().split('\n');
  const has = (r) => rows.includes(r);
  const wanted = ['0|left out|by address|1', '0|left out|an Apple test purchase|1', '1|signed up on|web|2', '1|signed up on|app|2', '1|signed up on|unknown|1', '2|was shown an offer|app|1', '2|was shown an offer|web|1', '2|was shown an offer|anywhere|2', '3|was shown an offer at|web home|1', '3|was shown an offer at|web pricing|1', '3|was shown an offer at|app refusal-quiz|1', '4|opened the paywall from|home|1', '5|on the paywall|subscribe_pressed|1'];
  check('scripts/sql/read-funnel.sql counts a known world: students once, the owner left out, an unknown platform said to be unknown', wanted.every(has) && rows.filter((r) => r.startsWith('6|')).length === 1, { missing: wanted.filter((r) => !has(r)), rows });
  const code = lf('scripts/sql/read-funnel.sql').replace(/--.*$/gm, '');
  check('...and is one SELECT that changes nothing and names no address', !/\b(insert|update|delete|drop|alter|create|grant|truncate)\b/i.test(code) && (code.match(/;/g) || []).length === 1 && !lf('scripts/sql/read-funnel.sql').includes('@'));

  console.log('9. an account deleted');
  admin(`delete from public.profiles where id in ('${A}', '${B}', '${C}'); delete from auth.users where id in ('${A}', '${B}', '${C}');`);
  check('deleting the account removes its rows from both tables', admin(`select (select count(*) from public.signup_platforms where user_id in ('${A}', '${B}', '${C}')) || ' ' || (select count(*) from public.offer_views where user_id in ('${A}', '${B}', '${C}'));`) === '0 0');
} catch (e) {
  check('the proof ran to its end', false, String(e?.stderr || e?.stack || e).slice(0, 500));
}
console.error = realError;
gate.close();
console.log(`\n${pass} passed, ${failures.length} failed (${since()})`);
for (const f of failures) console.log(`  ! ${f}`);
process.exit(failures.length ? 1 : 0);
