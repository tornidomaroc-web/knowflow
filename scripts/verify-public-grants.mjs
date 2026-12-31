/**
 * Executable proof for register #137 (PR A): the write grants of schema
 * `public` are exactly the intended ones, table by table, role by role, and
 * every path the application really uses still works under them. Against
 * Supabase's own postgres image and every migration in this repository, with
 * no production contact.
 *
 * WHAT IS ASSERTED.
 *   1. THE MATRIX. For each of the 20 tables and each API role (`anon`,
 *      `authenticated`, `service_role`), which of SELECT, INSERT, UPDATE,
 *      DELETE the role holds, read with `has_table_privilege` by the SAME
 *      statement the production read uses (`scripts/sql/read-public-grants.sql`,
 *      section `2.privs`), compared line for line with the matrix declared
 *      below. A migration that creates a table and forgets its REVOKE, or a
 *      REVOKE that over-reaches, both go red here.
 *      The column-level grants (section `9.colacl`) are asserted exactly too
 *      (COLUMN_ACLS): `has_table_privilege` reads only the table-wide
 *      privilege, so a role narrowed to some columns (knowledge_bases UPDATE
 *      on name and icon, 20261203) is checked there.
 *   2. THE POLICY SET. The exact policy names per table (section `3.policies`):
 *      the open `Anyone can join waitlist` is gone and none of the five
 *      hand-made duplicates production carried exists.
 *   3. REFUSALS, THROUGH PostgREST. Every write PR A forbids is attempted as
 *      the role PostgREST would use and must answer 42501 (`permission denied`)
 *      with the table byte-identical: a signed-in student on `waitlist`,
 *      `usage_counters`, `study_events`; `anon` on every table, every verb.
 *      The row-security-only shape (UPDATE/DELETE "no error, 0 rows") is a
 *      failure: it would mean the privilege is back.
 *   4. THE REAL WRITE PATHS. `increment_usage` and `record_study_event`, the
 *      SECURITY DEFINER functions `src/lib/rate-limit.ts` and
 *      `src/lib/study-events.ts` call by `.rpc(...)`, still write for the
 *      signed-in student (and refuse `anon` with their own `not authenticated`,
 *      not with 42501), and the student still reads the rows back. Every verb
 *      `authenticated` KEEPS on the other tables is exercised once as the
 *      student (the inserts, updates and deletes the routes and the ingestion
 *      service perform) and must succeed.
 *
 * The container pattern, the digest, the GoTrue `auth.uid()` substitution and
 * the JWT minting are those of scripts/verify-subscriptions-rls.mjs (register
 * #126), which explains each. Port 3997 (3998 is #126's, 3999 is #125's).
 *
 * Requires Docker. Usage:
 *   node --experimental-strip-types scripts/verify-public-grants.mjs
 */
import { createHmac, randomBytes } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { pullPinned } from './lib/pinned-image.mjs';
import { readFileSync } from 'node:fs';
import { dirname, resolve as resolvePath } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
const PG = 'kf-grants-verify-pg';
const PREST = 'kf-grants-verify-prest';
const NET = 'kf-grants-verify-net';
const PORT = 3997;

// The SAME digests as scripts/gen-db-types.sh and verify-subscriptions-rls.mjs.
const PG_IMAGE = 'supabase/postgres@sha256:80d7b27c3e8d77cfa7226eee9508671796da214781ff15a35b3670d7ad5ee453';
const PREST_IMAGE = 'postgrest/postgrest:v16.4@sha256:d155c6718ed9a9f990d159a2ab7c0a3f16944dbb6d0a0344557421042acfe0df';

// Verbatim from supabase/auth migrations/20220224000811_update_auth_functions.up.sql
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

// --- THE INTENDED WRITERS MATRIX ---------------------------------------------
// One letter per privilege held: r = SELECT, a = INSERT, w = UPDATE, d = DELETE
// (the relacl letters). This is the register's declared state of the grants
// after PR A (docs/db-grants-audit-137.md §2 and §6). PR B narrows
// `authenticated` on six tables; PR C narrows `profiles`. Each must edit this
// table in the same PR, which is the point: a grant moves nowhere unnoticed.
const INTENDED = {
  account_deletion_orphans: { anon: '',     authenticated: '',     service_role: 'rawd' }, // 20260904
  ai_consent_events:        { anon: '',     authenticated: '',     service_role: 'ra' },   // 20261220, the AI permission sheet's events: no student reads or writes
  ai_spend:                 { anon: '',     authenticated: 'r',    service_role: 'ra' },   // 20261115, append-only
  apple_subscriptions:      { anon: '',     authenticated: 'r',    service_role: 'raw' },  // 20261118, iOS 1.1 4d
  chunks:                   { anon: 'r',    authenticated: 'rawd', service_role: 'rawd' },
  conversations:            { anon: 'r',    authenticated: 'raw',  service_role: 'rawd' }, // 20261205 PART B: DELETE revoked (big item 6b, V3)
  documents:                { anon: 'r',    authenticated: 'raw',  service_role: 'rawd' }, // 20261206: DELETE revoked (6b follow-up, V2)
  free_ai_pool:             { anon: '',     authenticated: '',     service_role: '' },     // 20261229, the Free daily ceiling: nobody, only its functions (20261231 added the account's own two)
  iap_events:               { anon: '',     authenticated: '',     service_role: 'ra' },   // 20261220, the paywall's events: no student reads or writes
  knowledge_bases:          { anon: 'r',    authenticated: 'ra',   service_role: 'rawd' }, // 20261203: UPDATE only on (name, icon), COLUMN_UPDATE below; 20261205 PART B: DELETE revoked (6b, V1)
  messages:                 { anon: 'r',    authenticated: 'raw',  service_role: 'rawd' }, // 20261205 PART B: DELETE revoked
  offer_views:              { anon: '',     authenticated: '',     service_role: 'ra' },   // 20261231, the Pro offers a student was shown: no student reads or writes
  pricing_views:            { anon: '',     authenticated: '',     service_role: '' },     // 20261231, a count per day: nobody, only kf_pricing_view()
  profiles:                 { anon: 'r',    authenticated: 'rawd', service_role: 'rawd' },
  quiz_items:               { anon: 'r',    authenticated: 'rawd', service_role: 'rawd' },
  quiz_mistakes:            { anon: '',     authenticated: 'rawd', service_role: 'rawd' }, // 20261201, G3 (RLS own rows)
  quizzes:                  { anon: 'r',    authenticated: 'rawd', service_role: 'rawd' },
  signup_passes:            { anon: '',     authenticated: '',     service_role: '' },     // 20261229, the human check on sign-up: nobody, only its two functions
  signup_platforms:         { anon: '',     authenticated: '',     service_role: 'ra' },   // 20261231, where an account was made: written once, never changed
  study_events:             { anon: 'r',    authenticated: 'r',    service_role: 'rawd' }, // PR A
  subscriptions:            { anon: 'r',    authenticated: 'r',    service_role: 'rawd' }, // 20261004
  usage_counters:           { anon: 'r',    authenticated: 'r',    service_role: 'rawd' }, // PR A
  waitlist:                 { anon: 'r',    authenticated: 'r',    service_role: 'rawd' }, // PR A
};
const VERBS = [['SELECT', 'r'], ['INSERT', 'a'], ['UPDATE', 'w'], ['DELETE', 'd']];
// Column-level grants (section `9.colacl`), exactly. `has_table_privilege` in
// the matrix above reads the TABLE-wide privilege only, so a role that holds
// UPDATE on some columns shows UPDATE=false there; these lines are the rest of
// the truth. 20261203 (subject settings): authenticated may update a subject's
// name and icon, and no other column.
const COLUMN_ACLS = [
  'knowledge_bases.name acl={authenticated=w/postgres}',
  'knowledge_bases.icon acl={authenticated=w/postgres}',
];
const ROLES = ['anon', 'authenticated', 'service_role'];

// The policy names each table must carry, exactly (the migrations' own).
const POLICIES = {
  account_deletion_orphans: [],
  ai_consent_events: [],
  ai_spend: ['Users can read own ai spend'],
  apple_subscriptions: ['Users can view own apple subscription'],
  chunks: ['Users can delete own chunks', 'Users can insert own chunks', 'Users can read own chunks'],
  conversations: ['Users can manage own conversations'],
  documents: ['Users can manage own documents'],
  free_ai_pool: [],
  iap_events: [],
  knowledge_bases: ['Users can manage own KBs'],
  messages: ['Users can manage own messages'],
  offer_views: [],
  pricing_views: [],
  profiles: ['Users can manage own profile'],
  quiz_items: ['Users can manage own quiz_items'],
  quiz_mistakes: ['Users can delete own quiz_mistakes', 'Users can insert own quiz_mistakes', 'Users can read own quiz_mistakes', 'Users can update own quiz_mistakes'],
  quizzes: ['Users can manage own quizzes'],
  signup_passes: [],
  signup_platforms: [],
  study_events: ['Users can read own study events'],
  subscriptions: ['Users can view own subscription'],
  usage_counters: ['Users can read own usage'],
  waitlist: [],
};
// The six PR A drops; production carried all six, the repository only the first.
const DROPPED = ['Anyone can join waitlist', 'Users own profile', 'Users own KBs', 'Users own documents', 'Users own conversations', 'Users own messages'];

const run = (cmd, args, opts = {}) =>
  execFileSync(cmd, args, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'], ...opts });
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

// --- stand up an isolated stack -------------------------------------------
teardown();
console.log('starting throwaway supabase/postgres + postgrest…');
run('docker', ['network', 'create', NET]);
// The pinned images, fetched by digest from the first registry that answers
// (scripts/lib/pinned-image.mjs): Docker Hub alone failed every Docker-backed
// check three times on 2026-10-09. The digests above stay the contract.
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

// --- every migration, in the manifest's order --------------------------------
const manifest = readFileSync(resolvePath(ROOT, 'supabase/migration-order.txt'), 'utf8')
  .split(/\r?\n/)
  .map((l) => l.trim())
  .filter((l) => l && !l.startsWith('#'))
  .map((l) => l.split(/\s+/));
let applied = 0;
for (const [file, action] of manifest) {
  if (action !== 'apply') continue;
  psqlAs('postgres', readFileSync(resolvePath(ROOT, 'supabase/migrations', file), 'utf8'));
  applied += 1;
}
console.log(`applied ${applied} of ${manifest.length} migrations (${manifest.length - applied} skipped by the manifest) (${since()})`);

if (!admin(`select pg_get_functiondef('auth.uid()'::regprocedure);`).includes('request.jwt.claims')) {
  console.log("auth.uid() on this image reads only request.jwt.claim.sub; installing GoTrue's 20220224000811 body");
  admin(GOTRUE_AUTH_UID);
}
admin(`alter role authenticator password 'testpw';`);

// --- PostgREST with a run-only JWT secret --------------------------------------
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
function tokenFor(userId, role = 'authenticated') {
  const head = b64({ alg: 'HS256', typ: 'JWT' });
  const body = b64(role === 'authenticated'
    ? { role, aud: 'authenticated', sub: userId, exp: Math.floor(Date.now() / 1000) + 3600 }
    : { role, exp: Math.floor(Date.now() / 1000) + 3600 });
  return `${head}.${body}.${createHmac('sha256', JWT_SECRET).update(`${head}.${body}`).digest('base64url')}`;
}

let pass = 0;
const failures = [];
function check(name, ok, detail = '', always = false) {
  if (ok) pass += 1;
  else failures.push(`${name}${detail ? `\n      ${detail}` : ''}`);
  console.log(`  ${ok ? 'OK  ' : 'FAIL'}  ${name}${detail && (always || !ok) ? `\n        ${detail}` : ''}`);
}

// --- the expected side of the production read, and the matrix -------------------
const READ_SQL = readFileSync(resolvePath(ROOT, 'scripts/sql/read-public-grants.sql'), 'utf8');
const readOut = psqlAs('postgres', READ_SQL);
// -qtA prints `section|value`, the value carrying its own newlines. Split on the
// section markers, which are the only lines of the form `<digits>.<word>|`.
const sections = {};
let cur = null;
for (const line of readOut.split('\n')) {
  const m = line.match(/^(\d+\.\w+)\|(.*)$/);
  if (m) {
    cur = m[1];
    sections[cur] = m[2] ? [m[2]] : [];
  } else if (cur !== null && line !== '') {
    sections[cur].push(line);
  }
}
console.log('');
console.log('scripts/sql/read-public-grants.sql on the fixture (the expected side of the production read):');
for (const [s, lines] of Object.entries(sections)) {
  console.log(`  ${s}`);
  for (const l of lines) console.log('    ' + l);
}

console.log('');
console.log('1. the grants matrix (section 2.privs against the declared INTENDED table):');
const privs = sections['2.privs'] ?? [];
const tables = Object.keys(INTENDED).sort();
const expectedPrivLines = [];
for (const t of tables) {
  for (const r of ROLES) {
    const held = INTENDED[t][r];
    expectedPrivLines.push(`${t} | ${r}: ${VERBS.map(([v, l]) => `${v}=${held.includes(l)}`).join(' ')}`);
  }
}
check(`the read lists exactly the ${tables.length} declared tables and nothing else`,
  JSON.stringify([...new Set(privs.map((l) => l.split(' | ')[0]))].sort()) === JSON.stringify(tables),
  `live: ${[...new Set(privs.map((l) => l.split(' | ')[0]))].sort().join(', ')}`);
for (const exp of expectedPrivLines) {
  const [head] = exp.split(': ');
  const got = privs.find((l) => l.startsWith(head + ': '));
  check(exp, got === exp, `read: ${got ?? '<missing>'}`);
}
check('no privs line is outside the declared matrix',
  privs.every((l) => expectedPrivLines.includes(l)), privs.filter((l) => !expectedPrivLines.includes(l)).join(' ; '));

const colacl = sections['9.colacl'] ?? [];
check(`section 9.colacl lists exactly the ${COLUMN_ACLS.length} declared column grants (knowledge_bases name and icon to authenticated, 20261203)`,
  JSON.stringify(colacl) === JSON.stringify(COLUMN_ACLS), `read: ${colacl.join(' ; ')}`);

console.log('');
console.log('2. the policy set per table (section 3.policies):');
const pol = (sections['3.policies'] ?? []).map((l) => l.split(' | ')).filter((p) => p.length >= 3);
for (const t of tables) {
  const names = pol.filter((p) => p[0] === t).map((p) => p[1]).sort();
  check(`${t}: policies = [${POLICIES[t].join(', ') || 'none'}]`,
    JSON.stringify(names) === JSON.stringify([...POLICIES[t]].sort()), `read: [${names.join(', ')}]`);
}
for (const d of DROPPED) {
  check(`no policy named "${d}" exists (PR A drops it)`, !pol.some((p) => p[1] === d));
}
// quiz_mistakes (20261201, G3) is the one table whose policies are scoped `to authenticated`
// (stricter than public: anon has no grant on it either). Every other policy stays roles=public.
check('every policy is PERMISSIVE; roles=public, except the four of quiz_mistakes, which are roles=authenticated',
  pol.every((p) => p[2].includes(p[0] === 'quiz_mistakes' ? 'permissive=PERMISSIVE roles=authenticated' : 'permissive=PERMISSIVE roles=public')) &&
  pol.filter((p) => p[0] === 'quiz_mistakes').length === 4,
  pol.filter((p) => !p[2].includes(p[0] === 'quiz_mistakes' ? 'roles=authenticated' : 'roles=public')).map((p) => `${p[0]}: ${p[1]} (${p[2]})`).join(' ; '));

// --- fixture: one student, through the real signup trigger ----------------------------
const A = '0000000a-0000-4000-8000-000000000137';
admin(`insert into auth.users (id, email, raw_user_meta_data) values ('${A}', 'a@example.invalid', '{"full_name":"A"}');`);
check('the signup trigger (handle_new_user, definer) created A\'s profile', admin(`select count(*) from profiles where id = '${A}';`).trim() === '1');

const clientFor = (token) =>
  createClient(`http://localhost:${PORT}`, 'verify-anon-key', {
    auth: { persistSession: false },
    global: {
      fetch: (input, init = {}) => {
        const headers = new Headers(init.headers || {});
        headers.delete('apikey');
        if (token) headers.set('Authorization', `Bearer ${token}`);
        else headers.delete('Authorization');
        return fetch(String(input).replace('/rest/v1', ''), { ...init, headers });
      },
    },
  });
const asA = clientFor(tokenFor(A));
const anon = clientFor(null);

const snapshot = (t) => admin(`select coalesce(md5(string_agg(x::text, ',' order by x::text)), 'empty') from public.${t} x;`).trim();
const snapshotAll = () => Object.fromEntries(tables.map((t) => [t, snapshot(t)]));
const sameAs = (before) => {
  const now = snapshotAll();
  return tables.filter((t) => now[t] !== before[t]);
};

async function refused(name, attempt) {
  const before = snapshotAll();
  const res = await attempt();
  const affected = Array.isArray(res.data) ? res.data.length : 0;
  const moved = sameAs(before);
  // 42501 is also the code of a row-security refusal ("new row violates
  // row-level security policy"); only the GRANT answers "permission denied for
  // table", and that wording is what PR A is for.
  const ok = moved.length === 0 && res.error !== null && res.error.code === '42501' && /permission denied for table/.test(res.error.message);
  check(name, ok,
    `postgrest: ${res.error ? `${res.error.code} ${res.error.message}` : `no error, ${affected} rows affected`} (expected 42501 permission denied for table); tables changed: ${moved.join(', ') || 'none'}`);
}
async function allowed(name, attempt, expect) {
  const res = await attempt();
  const ok = res.error === null && (expect ? expect(res.data) : true);
  check(name, ok, res.error ? `${res.error.code} ${res.error.message}` : `data: ${JSON.stringify(res.data).slice(0, 120)}`);
  return res.data;
}

// --- 3. refusals -------------------------------------------------------------------------
console.log('');
console.log('3. refusals through PostgREST (every one 42501, every table byte-identical):');
// INSERT probes send no RETURNING (supabase-js: `Prefer: return=minimal` when
// `.select()` is absent). With RETURNING, a table without a SELECT policy
// (waitlist) refuses the RETURNING under row security even where the INSERT
// itself would have landed, which would hide the open-INSERT hole PR A closes.
await refused('A INSERTs into waitlist', () => asA.from('waitlist').insert({ email: 'x@example.invalid' }));
await refused('A INSERTs their own usage_counters row', () => asA.from('usage_counters').insert({ user_id: A, query_count: 99 }));
await refused('A UPDATEs usage_counters', () => asA.from('usage_counters').update({ query_count: 0 }).eq('user_id', A).select());
await refused('A DELETEs usage_counters', () => asA.from('usage_counters').delete().eq('user_id', A).select());
await refused('A INSERTs their own study_events row (a forged study day)', () => asA.from('study_events').insert({ user_id: A, kind: 'quiz_submitted' }));
await refused('A UPDATEs study_events', () => asA.from('study_events').update({ kind: 'quiz_submitted' }).eq('user_id', A).select());
await refused('A DELETEs study_events', () => asA.from('study_events').delete().eq('user_id', A).select());
await refused('A INSERTs into account_deletion_orphans (20260904)', () => asA.from('account_deletion_orphans').insert({}));
await refused('A INSERTs into subscriptions (20261004)', () => asA.from('subscriptions').insert({ user_id: A, status: 'active' }));
const probeRow = {
  account_deletion_orphans: {}, ai_consent_events: { user_id: A, event: 'agreed', source: 'ask' }, ai_spend: { user_id: A, kind: 'answer', usd: 0 }, apple_subscriptions: { user_id: A, status: 'active' }, chunks: { chunk_index: 0, content: 'x' }, conversations: { user_id: A }, documents: { filename: 'x' }, free_ai_pool: { day: '2026-12-29', young: false, held_usd: 0.01 }, iap_events: { user_id: A, event: 'paywall_opened' },
  knowledge_bases: { user_id: A, name: 'x' }, messages: { role: 'user', content: 'x' }, offer_views: { user_id: A, place: 'home', platform: 'web' }, pricing_views: { day: '2026-12-31', views: 1 }, profiles: { id: A, email: 'x@example.invalid' },
  quiz_items: { question: 'x', options: ['a'], correct_index: 0, position: 0 }, quiz_mistakes: { user_id: A, quiz_item_id: A, due_on: '2026-12-02' }, quizzes: {}, signup_passes: { token_hash: 'x', email_hash: 'y', expires_at: '2099-01-01' }, signup_platforms: { user_id: A, platform: 'web' }, study_events: { user_id: A, kind: 'quiz_submitted' },
  subscriptions: { user_id: A, status: 'active' }, usage_counters: { user_id: A }, waitlist: { email: 'anon@example.invalid' },
};
// PostgREST refuses an UPDATE or DELETE with no filter (21000) before Postgres
// sees it, so each probe filters on a column the table has; usage_counters is
// the one table without `id`. The value matches nothing; the grant, not the
// row, is what answers.
const NOBODY = '00000000-0000-4000-8000-000000000000';
const KEYS = { usage_counters: 'user_id', quiz_mistakes: 'user_id', offer_views: 'user_id', signup_platforms: 'user_id', signup_passes: 'token_hash', pricing_views: 'day' };
const keyOf = (t) => KEYS[t] ?? 'id';
const probeSet = (t) => (t === 'quizzes' ? { model: 'x' } : t === 'account_deletion_orphans' ? { user_id: NOBODY } : probeRow[t]);
for (const t of tables) {
  await refused(`anon INSERTs into ${t}`, () => anon.from(t).insert(probeRow[t]));
  await refused(`anon UPDATEs ${t}`, () => anon.from(t).update(probeSet(t)).eq(keyOf(t), t === 'pricing_views' ? '1999-01-01' : NOBODY).select());
  await refused(`anon DELETEs ${t}`, () => anon.from(t).delete().eq(keyOf(t), t === 'pricing_views' ? '1999-01-01' : NOBODY).select());
}

// --- 4. the real write paths ---------------------------------------------------------------
console.log('');
console.log('4. the real write paths, as the signed-in student (the definer functions, and every verb authenticated keeps):');
// src/lib/rate-limit.ts:118 and src/lib/study-events.ts:72, the same .rpc calls.
let r = await asA.rpc('increment_usage', { p_kind: 'query' });
check('increment_usage(query) as A writes A\'s counter and returns 1', r.error === null && r.data === 1, r.error ? `${r.error.code} ${r.error.message}` : `returned ${r.data}`);
r = await asA.rpc('increment_usage', { p_kind: 'upload' });
check('increment_usage(upload) as A returns 1', r.error === null && r.data === 1, r.error ? `${r.error.code} ${r.error.message}` : `returned ${r.data}`);
r = await asA.rpc('increment_usage', { p_kind: 'query' });
check('increment_usage(query) again returns 2 (the on-conflict UPDATE path of the definer)', r.error === null && r.data === 2, r.error ? `${r.error.code} ${r.error.message}` : `returned ${r.data}`);
r = await asA.rpc('record_study_event', { p_kind: 'question_asked' });
check('record_study_event(question_asked) as A returns the new row id', r.error === null && /^[0-9a-f-]{36}$/.test(r.data ?? ''), r.error ? `${r.error.code} ${r.error.message}` : `returned ${r.data}`);
r = await asA.from('usage_counters').select('query_count, upload_count').eq('user_id', A);
check('A reads their own usage_counters row back (the dashboard\'s read): query 2, upload 1', r.error === null && r.data?.length === 1 && r.data[0].query_count === 2 && r.data[0].upload_count === 1, r.error ? r.error.message : JSON.stringify(r.data));
r = await asA.from('study_events').select('kind').eq('user_id', A);
check('A reads their one study event back (the streak\'s read)', r.error === null && r.data?.length === 1 && r.data[0].kind === 'question_asked', r.error ? r.error.message : JSON.stringify(r.data));
{
  const before = snapshotAll();
  r = await anon.rpc('increment_usage', { p_kind: 'query' });
  check("anon calls increment_usage: refused by the function's own guard ('not authenticated'), nothing written",
    r.error !== null && /not authenticated/.test(r.error.message) && sameAs(before).length === 0, r.error ? `${r.error.code} ${r.error.message}` : 'no error');
  r = await anon.rpc('record_study_event', { p_kind: 'question_asked' });
  check("anon calls record_study_event: refused by the function's own guard, nothing written",
    r.error !== null && /not authenticated/.test(r.error.message) && sameAs(before).length === 0, r.error ? `${r.error.code} ${r.error.message}` : 'no error');
}
r = await anon.from('usage_counters').select('user_id');
check('anon SELECT on usage_counters is 200 with [] (SELECT stays granted; the policy filters)', r.error === null && r.data.length === 0, r.error ? r.error.message : `${r.data.length} rows`);
r = await anon.from('waitlist').select('email');
check('anon SELECT on waitlist is 200 with [] (no SELECT policy; nothing readable)', r.error === null && r.data.length === 0, r.error ? r.error.message : `${r.data.length} rows`);

// Every verb `authenticated` keeps, once, in the order the routes use them.
const kb = await allowed('A INSERTs a knowledge_bases row (dashboard/knowledge/new)', () => asA.from('knowledge_bases').insert({ user_id: A, name: 'Subject' }).select('id').single(), (d) => !!d?.id);
// 20261203 (subject settings): UPDATE is (name, icon) only; the rest of the row is refused by the grant.
await allowed("A UPDATEs their subject's name and icon (the subject settings sheet, PR 2)", () => asA.from('knowledge_bases').update({ name: 'Subject 1', icon: 'maths' }).eq('id', kb.id).select('name, icon'), (d) => d.length === 1 && d[0].icon === 'maths');
await refused("A UPDATEs their subject's created_at (no column grant)", () => asA.from('knowledge_bases').update({ created_at: '2020-01-01T00:00:00Z' }).eq('id', kb.id).select());
await refused("A UPDATEs their subject's language (no column grant)", () => asA.from('knowledge_bases').update({ language: 'xx' }).eq('id', kb.id).select());
const doc = await allowed('A INSERTs a documents row (/api/ingest)', () => asA.from('documents').insert({ kb_id: kb.id, filename: 'notes.txt' }).select('id').single(), (d) => !!d?.id);
await allowed('A UPDATEs the documents row (/api/ingest, /api/summarize, rename, the ingestion service)', () => asA.from('documents').update({ status: 'ready', embedding_status: 'ready' }).eq('id', doc.id).select('id'), (d) => d.length === 1);

// 20261103 (Option C, PR #297): documents.pages_total / pages_no_text.
{
  const MIG = 'supabase/migrations/20261103_documents_page_counts.sql';
  let rerun = null;
  try { psqlAs('postgres', readFileSync(resolvePath(ROOT, MIG), 'utf8')); } catch (e) { rerun = String(e.stderr || e.message).split('\n')[0]; }
  const cons = admin(`select string_agg(conname || '=' || pg_get_constraintdef(oid), ' ; ' order by conname) from pg_constraint where conrelid = 'public.documents'::regclass and conname like 'documents_pages_%';`).trim();
  check(`${MIG} runs a second time without error, and the two checks exist once each`,
    rerun === null && cons === 'documents_pages_no_text_check=CHECK (((pages_no_text >= 0) AND (pages_no_text <= pages_total))) ; documents_pages_total_check=CHECK ((pages_total >= 0))',
    rerun ?? cons, true);
  // The ingestion service's write (_record_pages), as the uploading student.
  await allowed('A writes pages_total 12 / pages_no_text 3 on their own document (the ingestion service, forwarded JWT)',
    () => asA.from('documents').update({ pages_total: 12, pages_no_text: 3 }).eq('id', doc.id).select('pages_total, pages_no_text'),
    (d) => d.length === 1 && d[0].pages_total === 12 && d[0].pages_no_text === 3);
  for (const [label, set] of [['pages_no_text 13 of 12', { pages_no_text: 13 }], ['pages_total -1', { pages_total: -1, pages_no_text: null }], ['pages_no_text -1', { pages_no_text: -1 }]]) {
    const res = await asA.from('documents').update(set).eq('id', doc.id).select('id');
    check(`A writes ${label}: refused by the check (23514)`, res.error?.code === '23514', res.error ? `${res.error.code} ${res.error.message}` : 'no error');
  }
  // Another student cannot touch them: RLS filters A's row out of B's UPDATE.
  const B = '0000000b-0000-4000-8000-000000000137';
  admin(`insert into auth.users (id, email, raw_user_meta_data) values ('${B}', 'b@example.invalid', '{"full_name":"B"}');`);
  const asB = clientFor(tokenFor(B));
  const res = await asB.from('documents').update({ pages_total: 1, pages_no_text: 1 }).eq('id', doc.id).select('id');
  const still = admin(`select pages_total || '/' || pages_no_text from public.documents where id = '${doc.id}';`).trim();
  check("B's UPDATE of A's page counts matches no row (RLS), and A's 12/3 stand", res.error === null && res.data.length === 0 && still === '12/3', res.error ? res.error.message : `${res.data.length} rows; stored ${still}`);
}
await allowed('A INSERTs chunks (the ingestion service, forwarded JWT)', () => asA.from('chunks').insert([{ document_id: doc.id, kb_id: kb.id, chunk_index: 0, content: 'c0' }, { document_id: doc.id, kb_id: kb.id, chunk_index: 1, content: 'c1' }]).select('id'), (d) => d.length === 2);
// 20261106 (G2): chunks.page_start / page_end / page_kind.
{
  const MIG = 'supabase/migrations/20261106_chunks_pages.sql';
  const migText = readFileSync(resolvePath(ROOT, MIG), 'utf8');
  let rerun = null;
  try { psqlAs('postgres', migText); } catch (e) { rerun = String(e.stderr || e.message).split('\n')[0]; }
  // The file's own VERIFY query (the lines after "-- select c.column_name"),
  // uncommented, and the checks text it says to expect, compared as written.
  const lines = migText.split(/\r?\n/);
  const q0 = lines.findIndex((l) => l.startsWith('-- select c.column_name'));
  const q1 = lines.findIndex((l, i) => i > q0 && l.trim() === '--');
  const verifySql = lines.slice(q0, q1).map((l) => l.replace(/^-- ?/, '')).join('\n');
  const want = lines.filter((l) => /^--   chunks_page_/.test(l)).map((l) => l.replace(/^--   /, '').replace(/;$/, '')).join('; ');
  const rows = admin(verifySql).trim().split(/\r?\n/).map((l) => l.split('|'));
  const shape = rows.map((r) => `${r[0]} ${r[1]} ${r[2]} ${r[3] || 'NULL'} ${r[5]}`).join(', ');
  check(`${MIG} runs a second time without error`, rerun === null, rerun ?? 'ok', true);
  check(`${MIG}'s VERIFY query returns the three columns it promises`, shape === 'page_end integer YES NULL 0, page_kind text YES NULL 0, page_start integer YES NULL 0', shape, true);
  check(`${MIG}'s VERIFY checks text is exactly the expected text written in the file`, rows.length === 3 && rows.every((r) => r[4] === want), rows[0]?.[4] ?? '(no rows)', true);
  // The ingestion service's insert (_persist), as the uploading student, and the Ask route's read (by chunk id).
  const paged = await allowed('A INSERTs chunks with a page, a page range and a slide (the ingestion service, forwarded JWT)',
    () => asA.from('chunks').insert([
      { document_id: doc.id, kb_id: kb.id, chunk_index: 2, content: 'c2', page_start: 12, page_end: 12, page_kind: 'page' },
      { document_id: doc.id, kb_id: kb.id, chunk_index: 3, content: 'c3', page_start: 3, page_end: 4, page_kind: 'page' },
      { document_id: doc.id, kb_id: kb.id, chunk_index: 4, content: 'c4', page_start: 5, page_end: 5, page_kind: 'slide' },
    ]).select('id'), (d) => d.length === 3);
  await allowed('A reads the page columns of their chunks by id (src/app/api/agent/route.ts, chunkPages)',
    () => asA.from('chunks').select('id, page_start, page_end, page_kind').in('id', paged.map((x) => x.id)).order('page_start'),
    (d) => JSON.stringify(d.map((x) => [x.page_start, x.page_end, x.page_kind])) === '[[3,4,"page"],[5,5,"slide"],[12,12,"page"]]');
  for (const [label, row] of [
    ['page_start 0', { page_start: 0, page_end: 1, page_kind: 'page' }],
    ['page_end before page_start', { page_start: 4, page_end: 3, page_kind: 'page' }],
    ["page_kind 'sheet'", { page_start: 1, page_end: 1, page_kind: 'sheet' }],
    ['a page with no kind', { page_start: 1, page_end: 1 }],
    ['a kind with no page', { page_kind: 'slide' }],
  ]) {
    const res = await asA.from('chunks').insert({ document_id: doc.id, kb_id: kb.id, chunk_index: 9, content: 'x', ...row });
    check(`A inserts a chunk with ${label}: refused by a check (23514)`, res.error?.code === '23514', res.error ? `${res.error.code} ${res.error.message}` : 'no error');
  }
  const B = '0000000b-0000-4000-8000-000000000137';
  const asB = clientFor(tokenFor(B));
  const res = await asB.from('chunks').select('id, page_start').in('id', paged.map((x) => x.id));
  check("B reads none of A's chunk pages (RLS: Users can read own chunks)", res.error === null && res.data.length === 0, res.error ? res.error.message : `${res.data.length} rows`);
}
await allowed('A DELETEs chunks (the ingestion service, before re-embedding; the two above and the three G2 rows)', () => asA.from('chunks').delete().eq('document_id', doc.id).select('id'), (d) => d.length === 5);
const conv = await allowed('A INSERTs a conversations row (/api/agent)', () => asA.from('conversations').insert({ kb_id: kb.id, user_id: A }).select('id').single(), (d) => !!d?.id);
await allowed('A INSERTs a messages row (/api/agent)', () => asA.from('messages').insert({ conversation_id: conv.id, role: 'user', content: 'q' }).select('id'), (d) => d.length === 1);
const quiz = await allowed('A INSERTs a quizzes row (/api/quiz/generate)', () => asA.from('quizzes').insert({ document_id: doc.id }).select('id').single(), (d) => !!d?.id);
const qItems = await allowed('A INSERTs quiz_items (/api/quiz/generate)', () => asA.from('quiz_items').insert({ quiz_id: quiz.id, question: 'q', options: ['a', 'b'], correct_index: 0, position: 0 }).select('id'), (d) => d.length === 1);
// G3 (20261201): the verbs authenticated keeps on quiz_mistakes, as /api/quiz/submit
// (upsert) and the review submit of PR 2 (update, delete) use them.
await allowed('A UPSERTs a quiz_mistakes row on their own item (/api/quiz/submit, src/lib/mistakes/record.ts)', () => asA.from('quiz_mistakes').upsert({ user_id: A, quiz_item_id: qItems[0].id, stage: 0, due_on: '2026-12-02' }, { onConflict: 'user_id,quiz_item_id' }).select('stage'), (d) => d.length === 1 && d[0].stage === 0);
await allowed('A UPDATEs it (stage 1, the review submit)', () => asA.from('quiz_mistakes').update({ stage: 1, due_on: '2026-12-05' }).eq('quiz_item_id', qItems[0].id).select('stage'), (d) => d.length === 1 && d[0].stage === 1);
await allowed('A DELETEs it (the fourth right answer in review)', () => asA.from('quiz_mistakes').delete().eq('quiz_item_id', qItems[0].id).select('stage'), (d) => d.length === 1);
await allowed('A DELETEs the quizzes row (/api/quiz/generate on a failed regeneration)', () => asA.from('quizzes').delete().eq('id', quiz.id).select('id'), (d) => d.length === 1);
// 20261206 (6b follow-up, V2): a student no longer deletes a material with the
// session; #47 calls delete_document and /api/sample's rollback deletes its own
// new row, both with the service role. The row is removed by the server below.
await refused('A DELETEs their own documents row (6b follow-up, V2: no ledger, no storage removal)', () => asA.from('documents').delete().eq('id', doc.id).select('id'));
await allowed('the server (service_role) deletes that material through delete_document (#47)', () => clientFor(tokenFor(null, 'service_role')).rpc('delete_document', { p_user: A, p_doc: doc.id }), (d) => d?.deleted === 1);
// Big item 6b PART B (20261205): a student no longer deletes a subject, a
// conversation or a message with the session; the server does, by delete_subject.
await refused('A DELETEs their own messages row (6b PART B)', () => asA.from('messages').delete().eq('conversation_id', conv.id).select('id'));
await refused('A DELETEs their own conversations row (6b PART B, V3: a refunded conversation)', () => asA.from('conversations').delete().eq('id', conv.id).select('id'));
await refused('A DELETEs their own subject (6b PART B, V1: no ledger, no storage sweep)', () => asA.from('knowledge_bases').delete().eq('id', kb.id).select('id'));

// --- 4b. the subject-delete functions (20261205 PART A) ---------------------------------
console.log('');
console.log('4b. delete_subject / delete_document: service_role only; a student, anon and PUBLIC hold no EXECUTE:');
{
  const asService = clientFor(tokenFor(null, 'service_role'));
  const tree = () => admin(`select (select count(*) from public.knowledge_bases where id = '${kb.id}') || '/' || (select count(*) from public.conversations where kb_id = '${kb.id}');`).trim();
  for (const fn of ['delete_subject', 'delete_document']) {
    const got = admin(`select string_agg(r || '=' || has_function_privilege(r, 'public.${fn}(uuid, uuid)', 'EXECUTE')::text, ' ' order by r) from (values ('public'), ('anon'), ('authenticated'), ('service_role')) as b(r);`).trim();
    check(`${fn}: EXECUTE anon=false authenticated=false public=false service_role=true`, got === 'anon=false authenticated=false public=false service_role=true', got);
    const definer = admin(`select prosecdef || ' ' || coalesce(array_to_string(proconfig, ','), '<none>') from pg_proc where oid = 'public.${fn}(uuid, uuid)'::regprocedure;`).trim();
    check(`${fn}: SECURITY DEFINER with search_path pinned to ''`, definer === 'true search_path=""', definer);
  }
  const before = tree();
  for (const [who, client] of [['A', asA], ['anon', anon]]) {
    const res = await client.rpc('delete_subject', { p_user: A, p_kb: kb.id });
    check(`${who} calls delete_subject on A's subject: 42501 permission denied for function, nothing gone`, res.error?.code === '42501' && /permission denied for function/.test(res.error.message) && tree() === before, res.error ? `${res.error.code} ${res.error.message}` : 'no error');
  }
  const d2 = admin(`insert into public.documents (kb_id, filename) values ('${kb.id}', 'y.txt') returning id;`).trim().split(/\s+/)[0];
  const resDoc = await asA.rpc('delete_document', { p_user: A, p_doc: d2 });
  check("A calls delete_document on their own material: 42501", resDoc.error?.code === '42501', resDoc.error ? `${resDoc.error.code} ${resDoc.error.message}` : 'no error');
  await allowed('the server (service_role) deletes the material through delete_document (#47)', () => asService.rpc('delete_document', { p_user: A, p_doc: d2 }), (d) => d?.deleted === 1);
  await allowed('the server (service_role) deletes the subject through delete_subject (/api/subjects/[id])', () => asService.rpc('delete_subject', { p_user: A, p_kb: kb.id }), (d) => d?.deleted === 1);
  check("the subject and its conversation are gone", tree() === '0/0', tree());
}

// --- 5. the AI allowance's ledger (20261115) ---------------------------------------------
console.log('');
console.log('5. the AI allowance ledger: a student reads their own rows and can never write, lower or reset them; the server appends only:');
{
  const MIG = 'supabase/migrations/20261115_ai_spend.sql';
  const migText = readFileSync(resolvePath(ROOT, MIG), 'utf8');
  let rerun = null;
  try { psqlAs('postgres', migText); } catch (e) { rerun = String(e.stderr || e.message).split('\n')[0]; }
  check(`${MIG} runs a second time without error`, rerun === null, rerun ?? 'ok', true);
  // The file's own VERIFY query, uncommented, against the rows it says to expect.
  const lines = migText.split(/\r?\n/);
  const q0 = lines.findIndex((l) => l.startsWith('-- VERIFY'));
  const e0 = lines.findIndex((l) => l.startsWith('-- Expected rows'));
  const verifySql = lines.slice(q0 + 1, e0).map((l) => l.replace(/^-- ?/, '')).join('\n').trim();
  const want = lines.slice(e0 + 1).filter((l) => /^-- {3}\w/.test(l)).map((l) => l.replace(/^-- {3}/, '').replace(/\s+\|\s+/, '|').trim());
  const got = admin(verifySql).trim().split(/\r?\n/).map((l) => l.trim());
  check(`${MIG}'s VERIFY query returns exactly its ${want.length} expected rows`, JSON.stringify(got) === JSON.stringify(want),
    `got:\n          ${got.join('\n          ')}\n        want:\n          ${want.join('\n          ')}`, true);
  check('the "Expected rows (N)" header counts the rows listed', lines[e0] === `-- Expected rows (${want.length}):`, lines[e0]);

  const B = '0000000b-0000-4000-8000-000000000137';
  const asService = clientFor(tokenFor(null, 'service_role'));
  const since = new Date(Date.now() - 30 * 86400000).toISOString();
  await allowed('the server (service_role) appends a row for A (src/lib/ai-allowance-server.ts recordAiSpend)',
    () => asService.from('ai_spend').insert({ user_id: A, kind: 'answer', usd: 0.00525, estimated: false }), () => true);
  await allowed('...and a query embedding, estimated', () => asService.from('ai_spend').insert({ user_id: A, kind: 'query_embed', usd: 0.000004, estimated: true }), () => true);
  await allowed('...and one for B', () => asService.from('ai_spend').insert({ user_id: B, kind: 'summary', usd: 0.0071 }), () => true);
  let r = await asService.rpc('ai_spend_since', { p_user: A, p_since: since });
  check("the server sums A's window: 0.005254 (B's row not in it)", r.error === null && Number(r.data) === 0.005254, r.error ? `${r.error.code} ${r.error.message}` : `returned ${r.data}`);
  r = await asService.rpc('ai_spend_since', { p_user: A, p_since: new Date(Date.now() + 60000).toISOString() });
  check('a window that starts after every row sums to 0', r.error === null && Number(r.data) === 0, r.error ? r.error.message : `returned ${r.data}`);
  for (const [label, usd] of [['-0.01', -0.01], ['-1', -1], ['10.000001', 10.000001], ["'NaN'", 'NaN']]) {
    const res = await asService.from('ai_spend').insert({ user_id: A, kind: 'answer', usd });
    check(`even the server cannot append usd ${label}: refused by ai_spend_usd_check (23514)`, res.error?.code === '23514', res.error ? `${res.error.code} ${res.error.message}` : 'no error');
  }
  // numeric(12, 6) cannot hold an infinity at all: the type refuses it before the check.
  for (const usd of ['Infinity', '-Infinity']) {
    const res = await asService.from('ai_spend').insert({ user_id: A, kind: 'answer', usd });
    check(`even the server cannot append usd '${usd}': refused by the column type (22003 numeric field overflow)`, res.error?.code === '22003', res.error ? `${res.error.code} ${res.error.message}` : 'no error');
  }
  {
    const res = await asService.from('ai_spend').insert({ user_id: A, kind: 'refund', usd: 0 });
    check('a kind outside the five is refused by ai_spend_kind_check (23514)', res.error?.code === '23514', res.error ? `${res.error.code} ${res.error.message}` : 'no error');
  }
  await refused('the server UPDATEs a row down to 0 (append-only)', () => asService.from('ai_spend').update({ usd: 0 }).eq('user_id', A).select());
  await refused('the server DELETEs a row (append-only)', () => asService.from('ai_spend').delete().eq('user_id', A).select());

  r = await asA.from('ai_spend').select('kind, usd').order('kind');
  check("A reads their own two rows, and not B's", r.error === null && JSON.stringify(r.data?.map((x) => x.kind)) === '["answer","query_embed"]', r.error ? r.error.message : JSON.stringify(r.data));
  await refused('A INSERTs a row of their own (usd 0)', () => asA.from('ai_spend').insert({ user_id: A, kind: 'answer', usd: 0 }));
  await refused('A INSERTs a negative row to lower their total', () => asA.from('ai_spend').insert({ user_id: A, kind: 'answer', usd: -5 }));
  await refused('A UPDATEs their rows to 0 (resetting the total)', () => asA.from('ai_spend').update({ usd: 0 }).eq('user_id', A).select());
  await refused('A DELETEs their rows (resetting the total)', () => asA.from('ai_spend').delete().eq('user_id', A).select());
  await refused('A UPSERTs over their own row', () => asA.from('ai_spend').upsert({ id: '00000000-0000-4000-8000-0000000000a1', user_id: A, kind: 'answer', usd: 0 }));
  for (const [who, client] of [['A', asA], ['anon', anon]]) {
    const before = snapshotAll();
    const res = await client.rpc('ai_spend_since', { p_user: A, p_since: since });
    check(`${who} calls ai_spend_since: 42501 permission denied for function, nothing changed`,
      res.error?.code === '42501' && /permission denied for function/.test(res.error.message) && sameAs(before).length === 0,
      res.error ? `${res.error.code} ${res.error.message}` : `returned ${res.data}`);
  }
  r = await anon.from('ai_spend').select('id');
  check('anon SELECT on ai_spend: 42501 permission denied (no SELECT grant at all)', r.error?.code === '42501', r.error ? `${r.error.code} ${r.error.message}` : `${r.data.length} rows`);
  const fns = admin(`select string_agg(p.proname, ',' order by p.proname) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like '%spend%';`).trim();
  check('the only spend function in public is the read, ai_spend_since (no write function exists)', fns === 'ai_spend_since', fns);
  const total = admin(`select sum(usd)::text || '/' || count(*) from public.ai_spend;`).trim();
  check('after every refusal the ledger holds exactly the three appended rows', total === '0.012354/3', total);
  // As account deletion does: the profile first (profiles_id_fkey has no cascade), then the auth user.
  const cascade = admin(`delete from public.profiles where id = '${B}'; delete from auth.users where id = '${B}'; select count(*) from public.ai_spend where user_id = '${B}';`).trim();
  check("deleting B's account removes B's rows (on delete cascade), service_role's missing DELETE notwithstanding", cascade === '0', cascade);
}

// --- 6. the ledger's page_read kind (20261116) ------------------------------------------
console.log('');
console.log('6. the ledger learns page_read (one row per photographed page the page reader billed); nothing else on ai_spend changes:');
{
  const MIG = 'supabase/migrations/20261116_ai_spend_page_read.sql';
  const migText = readFileSync(resolvePath(ROOT, MIG), 'utf8');
  // Section 5 ran 20261115 again, which put the five-kind check back: running
  // this file now is the manifest's own order, and running it twice proves it
  // re-runnable.
  for (const time of ['once', 'a second time']) {
    let err = null;
    try { psqlAs('postgres', migText); } catch (e) { err = String(e.stderr || e.message).split('\n')[0]; }
    check(`${MIG} runs ${time} without error`, err === null, err ?? 'ok', true);
  }
  const lines = migText.split(/\r?\n/);
  const q0 = lines.findIndex((l) => l.startsWith('-- VERIFY'));
  const e0 = lines.findIndex((l) => l.startsWith('-- Expected rows'));
  const verifySql = lines.slice(q0 + 1, e0).map((l) => l.replace(/^-- ?/, '')).join('\n').trim();
  const want = lines.slice(e0 + 1).filter((l) => /^-- {3}\w/.test(l)).map((l) => l.replace(/^-- {3}/, '').replace(/\s+\|\s+/, '|').trim());
  const got = admin(verifySql).trim().split(/\r?\n/).map((l) => l.trim());
  check(`${MIG}'s VERIFY query returns exactly its ${want.length} expected rows (grants, policy, usd check and function unchanged; the kind check has six kinds)`, JSON.stringify(got) === JSON.stringify(want),
    `got:\n          ${got.join('\n          ')}\n        want:\n          ${want.join('\n          ')}`, true);
  check('the "Expected rows (N)" header counts the rows listed', lines[e0] === `-- Expected rows (${want.length}):`, lines[e0]);

  const asService = clientFor(tokenFor(null, 'service_role'));
  const windowStart = new Date(Date.now() - 30 * 86400000).toISOString();
  await allowed('the server (service_role) appends a page_read row (src/lib/page-reader-server.ts, recordAiSpend)',
    () => asService.from('ai_spend').insert({ user_id: A, kind: 'page_read', usd: 0.000759, estimated: false }), () => true);
  const r = await asService.rpc('ai_spend_since', { p_user: A, p_since: windowStart });
  check("A's window now sums 0.006013 (section 5's 0.005254 + the page read's 0.000759)", r.error === null && Number(r.data) === 0.006013, r.error ? `${r.error.code} ${r.error.message}` : `returned ${r.data}`);
  {
    const res = await asService.from('ai_spend').insert({ user_id: A, kind: 'page_reads', usd: 0 });
    check('a kind outside the six is still refused by ai_spend_kind_check (23514)', res.error?.code === '23514', res.error ? `${res.error.code} ${res.error.message}` : 'no error');
  }
  await refused('A INSERTs a page_read row of their own (usd 0)', () => asA.from('ai_spend').insert({ user_id: A, kind: 'page_read', usd: 0 }));
  await refused('the server UPDATEs the page_read row down to 0 (append-only still)', () => asService.from('ai_spend').update({ usd: 0 }).eq('kind', 'page_read').select());
  const total = admin(`select sum(usd)::text || '/' || count(*) from public.ai_spend;`).trim();
  check("the ledger holds A's two earlier rows and the page read: 0.006013/3", total === '0.006013/3', total);
}

// --- 7. the paywall's events (20261220) ---------------------------------------------------
console.log('');
console.log("7. the paywall's events: the server appends, no student reads or writes a row, their own included:");
{
  const MIG = 'supabase/migrations/20261220_iap_events.sql';
  const migText = readFileSync(resolvePath(ROOT, MIG), 'utf8');
  let rerun = null;
  try { psqlAs('postgres', migText); } catch (e) { rerun = String(e.stderr || e.message).split('\n')[0]; }
  check(`${MIG} runs a second time without error`, rerun === null, rerun ?? 'ok', true);
  const lines = migText.split(/\r?\n/);
  const q0 = lines.findIndex((l) => l.startsWith('-- VERIFY'));
  const e0 = lines.findIndex((l) => l.startsWith('-- Expected rows'));
  const verifySql = lines.slice(q0 + 1, e0).map((l) => l.replace(/^-- ?/, '')).join('\n').trim();
  const want = lines.slice(e0 + 1).filter((l) => /^-- {3}\w/.test(l)).map((l) => l.replace(/^-- {3}/, '').replace(/\s+\|\s+/, '|').trim());
  const got = admin(verifySql).trim().split(/\r?\n/).map((l) => l.trim());
  check(`${MIG}'s VERIFY query returns exactly its ${want.length} expected rows`, JSON.stringify(got) === JSON.stringify(want),
    `got:\n          ${got.join('\n          ')}\n        want:\n          ${want.join('\n          ')}`, true);
  check('the "Expected rows (N)" header counts the rows listed', lines[e0] === `-- Expected rows (${want.length}):`, lines[e0]);

  // The lists in the table's checks are the lists the code sends (src/lib/iap/events.ts).
  const ev = readFileSync(resolvePath(ROOT, 'src/lib/iap/events.ts'), 'utf8');
  const listOf = (name) => [...(ev.match(new RegExp(`export const ${name} = \\[([\\s\\S]*?)\\] as const`))?.[1] ?? '').matchAll(/'([^']+)'/g)].map((m) => m[1]);
  const EVENTS = listOf('IAP_EVENTS');
  const SOURCES = listOf('IAP_SOURCES');
  check(`events.ts names ${EVENTS.length} events and ${SOURCES.length} places (11 and 10)`, EVENTS.length === 11 && SOURCES.length === 10, `${EVENTS.length}/${SOURCES.length}`);

  const C = '0000000c-0000-4000-8000-000000000137';
  admin(`insert into auth.users (id, email, raw_user_meta_data) values ('${C}', 'c@example.invalid', '{"full_name":"C"}');`);
  const asService = clientFor(tokenFor(null, 'service_role'));
  for (const event of EVENTS) {
    const res = await asService.from('iap_events').insert({ user_id: A, event, source: 'home', detail: event === 'purchase_failed' ? 'StoreKitError.networkError' : null });
    check(`the server appends "${event}" for A (src/lib/iap/events-server.ts recordIapEvent)`, res.error === null, res.error ? `${res.error.code} ${res.error.message}` : 'ok');
  }
  for (const source of SOURCES) {
    const res = await asService.from('iap_events').insert({ user_id: C, event: 'paywall_opened', source });
    check(`...and a visit from "${source}" for C`, res.error === null, res.error ? `${res.error.code} ${res.error.message}` : 'ok');
  }
  {
    const res = await asService.from('iap_events').insert({ user_id: A, event: 'paywall_opened' });
    const src = admin(`select source from public.iap_events where user_id = '${A}' order by created_at desc, id limit 1;`).trim();
    check('a row with no place is "direct" (the column default)', res.error === null && src === 'direct', res.error ? res.error.message : src);
  }
  const bad = [
    ['an event outside the list', { user_id: A, event: 'receipt_uploaded' }, 'iap_events_event_check'],
    ['a place outside the list', { user_id: A, event: 'paywall_opened', source: 'pricing' }, 'iap_events_source_check'],
    ['a detail of 121 characters', { user_id: A, event: 'purchase_failed', detail: 'x'.repeat(121) }, 'iap_events_detail_length'],
    ['an empty detail', { user_id: A, event: 'purchase_failed', detail: '' }, 'iap_events_detail_length'],
  ];
  for (const [name, row, constraint] of bad) {
    const res = await asService.from('iap_events').insert(row);
    check(`even the server cannot append ${name}: refused by ${constraint} (23514)`, res.error?.code === '23514' && res.error.message.includes(constraint), res.error ? `${res.error.code} ${res.error.message}` : 'no error');
  }
  let r = await asService.from('iap_events').select('id', { count: 'exact', head: true }).eq('user_id', A).gte('created_at', new Date(Date.now() - 86400000).toISOString());
  check("the server counts A's last 24 hours: 12 (the route's daily bound reads this)", r.error === null && r.count === 12, r.error ? r.error.message : `count ${r.count}`);
  await refused('the server UPDATEs a row (append-only)', () => asService.from('iap_events').update({ detail: 'x' }).eq('user_id', A).select());
  await refused('the server DELETEs a row (append-only)', () => asService.from('iap_events').delete().eq('user_id', A).select());

  await refused('A SELECTs iap_events (their own rows included: no grant)', () => asA.from('iap_events').select('id'));
  await refused('A INSERTs an event of their own', () => asA.from('iap_events').insert({ user_id: A, event: 'purchase_succeeded' }));
  await refused("A INSERTs an event for C", () => asA.from('iap_events').insert({ user_id: C, event: 'purchase_succeeded' }));
  await refused('A UPDATEs iap_events', () => asA.from('iap_events').update({ detail: 'x' }).eq('user_id', A).select());
  await refused('A DELETEs iap_events', () => asA.from('iap_events').delete().eq('user_id', A).select());
  await refused('anon SELECTs iap_events', () => anon.from('iap_events').select('id'));
  // RLS is on with no policy: even with a grant added by mistake a student would see nothing.
  const rls = admin(`begin; grant select on public.iap_events to authenticated; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"${A}","role":"authenticated"}', true); select count(*) from public.iap_events; rollback;`).trim().split(/\r?\n/).pop();
  check('with a SELECT grant added by mistake, RLS (no policy) still shows a student 0 rows', rls === '0', rls);
  const totalRows = admin(`select count(*) from public.iap_events;`).trim();
  check('after every refusal the table holds exactly the 22 appended rows', totalRows === '22', totalRows);
  const cascade = admin(`delete from public.profiles where id = '${C}'; delete from auth.users where id = '${C}'; select count(*) from public.iap_events where user_id = '${C}';`).trim();
  check("deleting C's account removes C's rows (on delete cascade)", cascade === '0', cascade);
}

// --- 8. the AI permission sheet's events (20261220, commercial gap step 3) ---------------
console.log('');
console.log("8. the AI permission sheet's events: the server appends, no student reads or writes a row, their own included:");
{
  const MIG = 'supabase/migrations/20261220_ai_consent_events.sql';
  const migText = readFileSync(resolvePath(ROOT, MIG), 'utf8');
  let rerun = null;
  try { psqlAs('postgres', migText); } catch (e) { rerun = String(e.stderr || e.message).split('\n')[0]; }
  check(`${MIG} runs a second time without error`, rerun === null, rerun ?? 'ok', true);
  const lines = migText.split(/\r?\n/);
  const q0 = lines.findIndex((l) => l.startsWith('-- VERIFY'));
  const e0 = lines.findIndex((l) => l.startsWith('-- Expected rows'));
  const verifySql = lines.slice(q0 + 1, e0).map((l) => l.replace(/^-- ?/, '')).join('\n').trim();
  const want = lines.slice(e0 + 1).filter((l) => /^-- {3}\w/.test(l)).map((l) => l.replace(/^-- {3}/, '').replace(/\s+\|\s+/, '|').trim());
  const got = admin(verifySql).trim().split(/\r?\n/).map((l) => l.trim());
  check(`${MIG}'s VERIFY query returns exactly its ${want.length} expected rows`, JSON.stringify(got) === JSON.stringify(want),
    `got:\n          ${got.join('\n          ')}\n        want:\n          ${want.join('\n          ')}`, true);
  check('the "Expected rows (N)" header counts the rows listed', lines[e0] === `-- Expected rows (${want.length}):`, lines[e0]);

  // The lists in the table's checks are the lists the code sends (src/lib/consent-events.ts).
  const ev = readFileSync(resolvePath(ROOT, 'src/lib/consent-events.ts'), 'utf8');
  const listOf = (name) => [...(ev.match(new RegExp(`export const ${name} = \\[([\\s\\S]*?)\\] as const`))?.[1] ?? '').replace(/\/\/.*$/gm, '').matchAll(/'([^']+)'/g)].map((m) => m[1]);
  const EVENTS = listOf('CONSENT_EVENTS');
  const SOURCES = listOf('CONSENT_TRIGGERS');
  check(`consent-events.ts names ${EVENTS.length} events and ${SOURCES.length} triggers (6 and 7)`, EVENTS.length === 6 && SOURCES.length === 7, `${EVENTS.join(',')} / ${SOURCES.join(',')}`);

  const D = '0000000d-0000-4000-8000-000000000137';
  admin(`insert into auth.users (id, email, raw_user_meta_data) values ('${D}', 'd@example.invalid', '{"full_name":"D"}');`);
  const asService = clientFor(tokenFor(null, 'service_role'));
  // The earlier sections offer probeRow only to anon and authenticated, which are refused;
  // count what is here anyway, so the arithmetic below holds whatever they left.
  const before = Number(admin(`select count(*) from public.ai_consent_events where user_id = '${A}';`).trim());
  for (const event of EVENTS) {
    const detail = { sheet_shown: 'first', not_now: 'escape', save_failed: 'http_500', file_tile_pressed: 'sheet-camera' }[event] ?? null;
    const res = await asService.from('ai_consent_events').insert({ user_id: A, event, source: 'upload', detail });
    check(`the server appends "${event}" for A (src/lib/consent-events-server.ts recordConsentEvent)`, res.error === null, res.error ? `${res.error.code} ${res.error.message}` : 'ok');
  }
  for (const source of SOURCES) {
    const res = await asService.from('ai_consent_events').insert({ user_id: D, event: 'sheet_shown', source, detail: 'first' });
    check(`...and a sheet opened by "${source}" for D`, res.error === null, res.error ? `${res.error.code} ${res.error.message}` : 'ok');
  }
  const bad = [
    ['an event outside the list', { user_id: A, event: 'email_seen', source: 'ask' }, 'ai_consent_events_event_check'],
    ['a trigger outside the list', { user_id: A, event: 'sheet_shown', source: 'pricing' }, 'ai_consent_events_source_check'],
    ['a row with no trigger', { user_id: A, event: 'agreed' }, null],
    ['a detail that is text, not a code', { user_id: A, event: 'save_failed', source: 'ask', detail: 'Session expired for a@b.c' }, 'ai_consent_events_detail_code'],
    ['a detail of 25 characters', { user_id: A, event: 'save_failed', source: 'ask', detail: 'x'.repeat(25) }, 'ai_consent_events_detail_code'],
    ['an empty detail', { user_id: A, event: 'save_failed', source: 'ask', detail: '' }, 'ai_consent_events_detail_code'],
  ];
  for (const [name, row, constraint] of bad) {
    const res = await asService.from('ai_consent_events').insert(row);
    const ok = constraint ? res.error?.code === '23514' && res.error.message.includes(constraint) : res.error?.code === '23502';
    check(`even the server cannot append ${name}: refused by ${constraint ?? 'NOT NULL (23502)'}`, ok, res.error ? `${res.error.code} ${res.error.message}` : 'no error');
  }
  const r = await asService.from('ai_consent_events').select('id', { count: 'exact', head: true }).eq('user_id', A).gte('created_at', new Date(Date.now() - 86400000).toISOString());
  check(`the server counts A's last 24 hours: ${before + EVENTS.length} (the route's daily bound reads this)`, r.error === null && r.count === before + EVENTS.length, r.error ? r.error.message : `count ${r.count}`);
  await refused('the server UPDATEs a row (append-only)', () => asService.from('ai_consent_events').update({ detail: 'x' }).eq('user_id', A).select());
  await refused('the server DELETEs a row (append-only)', () => asService.from('ai_consent_events').delete().eq('user_id', A).select());

  await refused('A SELECTs ai_consent_events (their own rows included: no grant)', () => asA.from('ai_consent_events').select('id'));
  await refused('A INSERTs an event of their own', () => asA.from('ai_consent_events').insert({ user_id: A, event: 'agreed', source: 'ask' }));
  await refused('A INSERTs an event for D', () => asA.from('ai_consent_events').insert({ user_id: D, event: 'agreed', source: 'ask' }));
  await refused('A UPDATEs ai_consent_events', () => asA.from('ai_consent_events').update({ detail: 'x' }).eq('user_id', A).select());
  await refused('A DELETEs ai_consent_events', () => asA.from('ai_consent_events').delete().eq('user_id', A).select());
  await refused('anon SELECTs ai_consent_events', () => anon.from('ai_consent_events').select('id'));
  const rls = admin(`begin; grant select on public.ai_consent_events to authenticated; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"${A}","role":"authenticated"}', true); select count(*) from public.ai_consent_events; rollback;`).trim().split(/\r?\n/).pop();
  check('with a SELECT grant added by mistake, RLS (no policy) still shows a student 0 rows', rls === '0', rls);
  const totalRows = admin(`select count(*) from public.ai_consent_events;`).trim();
  check(`after every refusal the table holds exactly the ${before + EVENTS.length + SOURCES.length} appended rows`, totalRows === String(before + EVENTS.length + SOURCES.length), totalRows);
  const cascade = admin(`delete from public.profiles where id = '${D}'; delete from auth.users where id = '${D}'; select count(*) from public.ai_consent_events where user_id = '${D}';`).trim();
  check("deleting D's account removes D's rows (on delete cascade)", cascade === '0', cascade);
}

// --- 9. a question given back (src/lib/question-count-server.ts) --------------------------
console.log('');
console.log('9. the real giveBackQuestion, as the server, among questions being counted on the same row:');
{
  const E = '0000000e-0000-4000-8000-000000000137';
  admin(`insert into auth.users (id, email, raw_user_meta_data) values ('${E}', 'e@example.invalid', '{"full_name":"E"}');`);
  const asE = clientFor(tokenFor(E));
  const ask = () => asE.rpc('increment_usage', { p_kind: 'query' });
  const counted = () => admin(`select query_count from public.usage_counters where user_id = '${E}';`).trim();
  const realFetch = globalThis.fetch;
  process.env.NEXT_PUBLIC_SUPABASE_URL = `http://localhost:${PORT}`;
  process.env.SUPABASE_SERVICE_ROLE_KEY = tokenFor(null, 'service_role');
  // PostgREST alone answers here, with no /rest/v1 in front of it.
  globalThis.fetch = (input, init) => realFetch(String(input).replace('/rest/v1', ''), init);
  const { giveBackQuestion } = await import(new URL('../src/lib/question-count-server.ts', import.meta.url).href);
  const day = admin('select current_date;').trim();
  await Promise.all(Array.from({ length: 15 }, ask));
  check('15 questions at once are counted: 15', counted() === '15', counted());
  const both = await Promise.all(Array.from({ length: 27 }, (_, i) => (i % 9 < 5 ? ask().then((r) => r.error === null) : giveBackQuestion(E, day))));
  check('15 more and 12 given back, all at once: every write lands, and the row reads 18', both.every(Boolean) && counted() === '18', `${both.filter(Boolean).length} of 27, count ${counted()}`);
  globalThis.fetch = realFetch;
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  admin(`delete from public.profiles where id = '${E}'; delete from auth.users where id = '${E}';`);
}

// --- 10. the human check on sign-up (20261229): who may give a pass, who may run the hook ---
console.log('');
console.log('10. the pass on sign-up:');
{
  const FNS = { forget: ['kf_signup_pass_forget(text)', 'service_role'], give: ['kf_signup_pass_give(text, text)', 'service_role'], hook: ['kf_signup_pass_hook(jsonb)', 'supabase_auth_admin'] };
  for (const [fn, only] of Object.values(FNS)) {
    const who = admin(`select coalesce(string_agg(case a.grantee when 0 then 'PUBLIC' else a.grantee::regrole::text end, ',' order by 1), '') from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where p.oid = 'public.${fn}'::regprocedure and a.grantee <> p.proowner;`).trim();
    check(`${fn}: only ${only} may execute it, beside its owner`, who === only, who);
  }
  const asService = clientFor(tokenFor(null, 'service_role'));
  const CALLS = [['anon', anon, 'give'], ['A', asA, 'give'], ['anon', anon, 'hook'], ['A', asA, 'hook'], ['the server', asService, 'hook']];
  for (const [who, c, fn] of CALLS) {
    const res = await (fn === 'give' ? c.rpc('kf_signup_pass_give', { p_email: 'a@example.invalid', p_token: 'x' }) : c.rpc('kf_signup_pass_hook', { event: {} }));
    check(`${who} calls ${FNS[fn][0]}: 42501 permission denied for function`, res.error?.code === '42501' && /permission denied for function/.test(res.error.message), res.error ? `${res.error.code} ${res.error.message}` : 'it ran');
  }
  // 20261231: the sweep is the scheduler's own; the deletion of one address is the server's.
  const sweepers = admin(`select coalesce(string_agg(case a.grantee when 0 then 'PUBLIC' else a.grantee::regrole::text end, ','), '') from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where p.oid = 'public.kf_signup_pass_sweep()'::regprocedure and a.grantee <> p.proowner;`).trim();
  check('kf_signup_pass_sweep(): nobody but its owner may execute it', sweepers === '', sweepers);
  check('no API role may use the scheduler', admin(`select string_agg(r || '=' || has_schema_privilege(r, 'cron', 'USAGE'), ' ') from unnest(array['anon','authenticated','service_role']) r;`).trim() === 'anon=false authenticated=false service_role=false');
  for (const [who, c] of [['anon', anon], ['A', asA]]) {
    const res = await c.rpc('kf_signup_pass_forget', { p_email: 'a@example.invalid' });
    check(`${who} calls kf_signup_pass_forget: 42501`, res.error?.code === '42501', res.error);
  }
  check('no pass was written', admin('select count(*) from public.signup_passes;').trim() === '0');
  await allowed('the server gives a pass', () => asService.rpc('kf_signup_pass_give', { p_email: 'a@example.invalid', p_token: 'x' }), (d) => d === true);
}

const total = pass + failures.length;
console.log('');
console.log(`${pass} passed, ${failures.length} failed, ${total} total (${since()})`);
for (const f of failures) console.log('  ! ' + f);

teardown();
process.exit(failures.length === 0 ? 0 : 1);
