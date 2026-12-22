/**
 * D3 item 3, the subject limit held by the database: the PURE half of the
 * proof (Tier 0: no network, no Docker, no credential). The database half is
 * scripts/verify-subject-limit-db.mjs.
 *
 *   A. The migration (supabase/migrations/20261221_subject_limit.sql) cannot
 *      drift from the TypeScript it copies: its Paddle status list equals
 *      ENTITLED_STATUSES (src/lib/entitlement-core.ts), its Apple status list
 *      equals APPLE_ENTITLED_STATUSES (src/lib/apple-iap/rules.ts), both with
 *      a strictly future end (computeTier: a NULL end and a past end are free),
 *      its two numbers equal PRO_LIMITS / FREE_LIMITS .knowledge_bases and its
 *      SQLSTATE equals SUBJECT_LIMIT_DB_CODE (src/lib/limits.ts). The
 *      PRE-CHECK carries the same lists. The rule as the SQL states it agrees
 *      with computeTier and the Apple mapping on a grid of rows.
 *   B. Its shape: VOLATILE (a STABLE function would count with the trigger
 *      statement's old snapshot and the race would return), SECURITY DEFINER,
 *      search_path '', the cross-account passthrough BEFORE the lock, the lock
 *      a TRANSACTION lock (pg_advisory_xact_lock, never pg_advisory_lock:
 *      PostgREST pools connections) taken BEFORE the count, BEFORE INSERT FOR
 *      EACH ROW, never raising 23514 (the name sentence) or 42501 (a
 *      permission refusal), EXECUTE revoked, a rollback line, listed in
 *      supabase/migration-order.txt.
 *   C. Both app insert paths map KF001 to the approved limit sentence, never
 *      the raw database message: the new-subject form and POST /api/sample.
 *   D. subjectLimitRefusal, unit by unit.
 *
 * KF_SUBJECT_LIMIT_PLANT=drift drops 'past_due' from the migration's Paddle
 * list in memory and must FAIL (.github/workflows/typecheck.yml runs it).
 *
 * Usage: node --experimental-strip-types scripts/verify-subject-limit.mjs
 */
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, resolve as resolvePath } from 'node:path';
import { existsSync, readFileSync } from 'node:fs';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => (existsSync(resolvePath(ROOT, p)) ? readFileSync(resolvePath(ROOT, p), 'utf8').replace(/\r\n/g, '\n') : '');
const MIG = '20261221_subject_limit.sql';
const PLANT = process.env.KF_SUBJECT_LIMIT_PLANT ?? '';
const failures = [];
let passed = 0;
const check = (ok, msg, detail = '') => {
  if (ok) { passed += 1; console.log(`  OK    ${msg}`); } else { failures.push(msg); console.log(`  FAIL  ${msg}${detail ? `\n          ${detail}` : ''}`); }
};
const section = (t) => console.log(`\n${t}`);
async function load(p) {
  try { return await import(pathToFileURL(resolvePath(ROOT, p)).href); } catch (e) { check(false, `${p} loads (${String(e.message).split('\n')[0]})`); return null; }
}

const core = await load('src/lib/entitlement-core.ts');
const apple = await load('src/lib/apple-iap/rules.ts');
const limits = await load('src/lib/limits.ts');

let sql = read(`supabase/migrations/${MIG}`);
if (PLANT === 'drift') sql = sql.replace(/'trialing', 'past_due'\)/g, "'trialing')");
if (PLANT) console.log(`PLANT=${PLANT}`);
check(sql.length > 0, `supabase/migrations/${MIG} exists`);

// The executable SQL: every `--` comment line dropped. The PRE-CHECK: its commented block, uncommented.
const lines = sql.split('\n');
const exec = lines.filter((l) => !/^\s*--/.test(l)).join('\n');
const commented = (title) => {
  const s = lines.findIndex((l) => l.startsWith(`-- ${title}`));
  if (s < 0) return '';
  const e = lines.findIndex((l, i) => i > s && l.trim() === '--');
  return lines.slice(s + 1, e < 0 ? undefined : e).map((l) => l.replace(/^-- ?/, '')).join('\n');
};
const pre = commented('PRE-CHECK');
const body = (/as \$\$\n([\s\S]*?)\n\$\$;/.exec(exec) ?? [])[1] ?? '';
const header = (/create or replace function public\.enforce_subject_limit\(\)([\s\S]*?)as \$\$/.exec(exec) ?? [])[1] ?? '';
const listIn = (text, re) => {
  const m = re.exec(text);
  return m ? m[1].split(',').map((s) => s.trim().replace(/^'|'$/g, '')).sort() : null;
};
const same = (a, b) => JSON.stringify([...(a ?? [])].sort()) === JSON.stringify([...(b ?? [])].sort());
const at = (text, needle) => (needle instanceof RegExp ? (needle.exec(text)?.index ?? -1) : text.indexOf(needle));

// --- A. no drift --------------------------------------------------------------------------
section('A. the migration equals the TypeScript it copies:');
const paddle = [...(core?.ENTITLED_STATUSES ?? [])];
const appleList = [...(apple?.APPLE_ENTITLED_STATUSES ?? [])];
const sqlPaddle = listIn(body, /s\.status in \(([^)]*)\)/);
const sqlApple = listIn(body, /a\.status in \(([^)]*)\)/);
check(paddle.length === 4 && same(sqlPaddle, paddle), `the function's Paddle list equals ENTITLED_STATUSES (${paddle.join(',')})`, `sql: ${sqlPaddle}`);
check(appleList.length === 2 && same(sqlApple, appleList), `the function's Apple list equals APPLE_ENTITLED_STATUSES (${appleList.join(',')})`, `sql: ${sqlApple}`);
check(/from public\.subscriptions s\s+where s\.user_id = new\.user_id\s+and s\.status in \([^)]*\)\s+and s\.current_period_end > now\(\)/.test(body),
  'Paddle: the row\'s own account, an entitling status AND current_period_end > now() (a NULL or past end is free, as computeTier)');
check(/from public\.apple_subscriptions a\s+where a\.user_id = new\.user_id\s+and a\.status in \([^)]*\)\s+and a\.expires_at > now\(\)/.test(body),
  'Apple: the row\'s own account, an entitling status AND expires_at > now() (as appleRowsAsEntitlementRows + computeTier)');
check(/v_pro := exists \([\s\S]*?\)\s+or exists \(/.test(body), 'the tier is Pro when EITHER source grants it (entitlementFromRows over both sources\' rows)');
const nums = /v_limit := case when v_pro then (\d+) else (\d+) end;/.exec(body);
check(!!nums && Number(nums[1]) === limits?.PRO_LIMITS?.knowledge_bases && Number(nums[2]) === limits?.FREE_LIMITS?.knowledge_bases,
  `the limits are PRO_LIMITS / FREE_LIMITS .knowledge_bases (${limits?.PRO_LIMITS?.knowledge_bases} / ${limits?.FREE_LIMITS?.knowledge_bases})`, nums ? `${nums[1]} / ${nums[2]}` : 'no case line');
check(limits?.SUBJECT_LIMIT_DB_CODE === 'KF001' && body.includes(`errcode = '${limits?.SUBJECT_LIMIT_DB_CODE}'`),
  `the refusal's SQLSTATE is SUBJECT_LIMIT_DB_CODE (${limits?.SUBJECT_LIMIT_DB_CODE})`);
check(/message = 'subject_limit',\s+detail = v_limit::text;/.test(body), "the refusal's message is 'subject_limit' and its detail the limit as text (what subjectLimitRefusal reads)");
check(/if v_count >= v_limit then/.test(body), 'refused when the count has REACHED the limit (checkKBLimit: allowed iff count < limit)');
const preCte = /with tier as \(([\s\S]*?)\n\)\n/.exec(pre)?.[1] ?? '';
check(same(listIn(preCte, /s\.status in \(([^)]*)\)/), paddle) && same(listIn(preCte, /a\.status in \(([^)]*)\)/), appleList)
  && /s\.current_period_end > now\(\)/.test(preCte) && /a\.expires_at > now\(\)/.test(preCte),
  'the PRE-CHECK counts with the same two lists and the same strict future ends');
check(/where not pro and n > (\d+)/.exec(pre)?.[1] === String(limits?.FREE_LIMITS?.knowledge_bases) && /where pro and n > (\d+)/.exec(pre)?.[1] === String(limits?.PRO_LIMITS?.knowledge_bases),
  'the PRE-CHECK\'s thresholds are the same two limits');

// The rule as the SQL states it, against computeTier and the Apple mapping, on a grid.
if (core?.computeTier && sqlPaddle && sqlApple) {
  const now = Date.now();
  const ends = [null, new Date(now - 86400e3).toISOString(), new Date(now + 86400e3).toISOString()];
  const sqlRule = (list, status, end) => list.includes(status) && end !== null && new Date(end).getTime() > now;
  let agree = 0; let total = 0; const bad = [];
  for (const status of ['pro', 'active', 'trialing', 'past_due', 'canceled', 'paused', 'free', null, '']) {
    for (const end of ends) {
      total += 1;
      const ts = core.computeTier(status, end) === 'pro';
      if (ts === sqlRule(sqlPaddle, status, end)) agree += 1; else bad.push(`paddle ${status}/${end}`);
    }
  }
  for (const status of ['active', 'grace_period', 'billing_retry', 'expired', 'revoked', 'refunded']) {
    for (const end of ends) {
      total += 1;
      const ts = core.computeTier(appleList.includes(status) ? 'active' : 'expired', end) === 'pro';
      if (ts === sqlRule(sqlApple, status, end)) agree += 1; else bad.push(`apple ${status}/${end}`);
    }
  }
  check(agree === total, `the SQL rule and computeTier agree on all ${total} rows of the grid (9 Paddle states, 6 Apple, x NULL / past / future end)`, bad.join(' ; '));
} else check(false, 'the grid could not run (computeTier or a list missing)');
check(read('src/lib/entitlement.ts').includes("APPLE_ENTITLED_STATUSES.has(row?.status as AppleStatus) ? 'active' : 'expired'"),
  'src/lib/entitlement.ts still maps an Apple row by APPLE_ENTITLED_STATUSES to active/expired (the mapping the grid models)');

// --- B. shape -------------------------------------------------------------------------------
section('B. the function and the trigger:');
check(/\blanguage plpgsql\b/.test(header) && /\bvolatile\b/.test(header) && !/\b(stable|immutable)\b/.test(header),
  'plpgsql and VOLATILE, never STABLE or IMMUTABLE (each statement takes a fresh snapshot: the count sees the row the lock waited for)');
check(/\bsecurity definer\b/.test(header) && /set search_path = ''/.test(header), "SECURITY DEFINER with search_path ''");
check(/returns trigger/.test(header), 'returns trigger (not callable through /rpc)');
check(/v_caller uuid := auth\.uid\(\);/.test(body), 'the caller is auth.uid(), schema-qualified');
const iPass = at(body, /if v_caller is not null and new\.user_id is distinct from v_caller then\s+return new;/);
const iLock = at(body, /perform pg_advisory_xact_lock\(hashtextextended\('kf:subject-limit:' \|\| new\.user_id::text, 0\)\);/);
const iTier = at(body, 'v_pro := exists');
const iCount = at(body, /select count\(\*\) into v_count from public\.knowledge_bases k where k\.user_id = new\.user_id;/);
const iRaise = at(body, 'raise exception');
check(iPass >= 0 && iLock >= 0 && iPass < iLock, 'the cross-account passthrough comes BEFORE the lock (no lock, no count, no answer about another account)');
check(iLock >= 0 && iCount >= 0 && iLock < iTier && iLock < iCount && iCount < iRaise, 'the per-account TRANSACTION lock is taken BEFORE the tier read and the count, both before the raise');
check(!/pg_advisory_lock\s*\(|pg_try_advisory|pg_advisory_unlock/.test(exec), 'no session-level advisory lock, no try-lock, no unlock anywhere');
check(!/errcode\s*=\s*'(23514|42501)'/.test(exec) && !/\b(check_violation|insufficient_privilege)\b/.test(exec),
  'never raises 23514 (the form maps it to the NAME sentence) or 42501 (a permission refusal)');
check((exec.match(/raise exception/g) ?? []).length === 1, 'exactly one raise in the file');
check(/drop trigger if exists knowledge_bases_subject_limit on public\.knowledge_bases;\s*create trigger knowledge_bases_subject_limit\s+before insert on public\.knowledge_bases\s+for each row execute function public\.enforce_subject_limit\(\);/.test(exec),
  'BEFORE INSERT ON public.knowledge_bases FOR EACH ROW, dropped first (idempotent); no UPDATE or DELETE');
check(!/before (update|delete)|after (insert|update|delete)|for each statement/i.test(exec), 'no other trigger timing or event');
check(/revoke all on function public\.enforce_subject_limit\(\) from public, anon, authenticated;/.test(exec), 'EXECUTE revoked from public, anon, authenticated');
check(/^begin;$/m.test(exec) && /^commit;$/m.test(exec), 'one transaction (begin; ... commit;)');
check(!/\b(alter table|update public|delete from|insert into|validate constraint|add constraint)\b/i.test(exec), 'touches no existing row and adds no constraint (accounts above the limit keep every subject)');
check(/-- drop trigger if exists knowledge_bases_subject_limit on public\.knowledge_bases; drop function if exists public\.enforce_subject_limit\(\);/.test(sql),
  'a one-line ROLLBACK is recorded');
const manifest = read('supabase/migration-order.txt').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l) => l.split(/\s+/));
check(manifest.some(([f, a]) => f === MIG && a === 'apply')
  && manifest.findIndex(([f]) => f === MIG) > manifest.findIndex(([f]) => f === '20261118_apple_subscriptions.sql')
  && manifest.findIndex(([f]) => f === MIG) > manifest.findIndex(([f]) => f === '20261205_subject_delete_revokes.sql'),
  `supabase/migration-order.txt lists ${MIG} apply, after apple_subscriptions and the subject-delete revokes`);

// --- C. the app's two insert paths -----------------------------------------------------------
section('C. both insert paths map KF001 to the approved limit sentence:');
const form = read('src/app/[locale]/dashboard/knowledge/new/page.tsx');
{
  const iIns = at(form, ".from('knowledge_bases')\n      .insert(");
  const iBlock = at(form, 'if (insertError) {');
  const iMap = at(form, 'subjectLimitRefusal(insertError,');
  const iName = at(form, "if (failure === 'name') {");
  const iBranch = at(form, /\} else if \(dbLimit !== null\) \{\s+showLimit\(dbLimit, dbLimit === PRO_LIMITS\.knowledge_bases \? 'pro' : 'free'\);/);
  const iRaw = at(form, "setError(failure === 'session' ? t.dashboard.newKb.errorAuth : TEMPORARILY_UNAVAILABLE[safeLocale]);");
  check(iIns >= 0 && iBlock > iIns && iMap > iBlock, 'the form: subjectLimitRefusal reads the insert\'s own error');
  check(iName >= 0 && iBranch > iName && iRaw > iBranch, 'the form: KF001 shows the limit sentence (showLimit) BEFORE the fallback, after the name sentence');
  check(!/insertError\.message/.test(form), 'the form: the database\'s own message is never shown');
  const showLimit = /const showLimit = \(n: unknown, plan: unknown\) => \{([\s\S]*?)\n    \};/.exec(form)?.[1] ?? '';
  check(/errorLimitApp/.test(showLimit) && /errorLimitPro/.test(showLimit) && /errorLimitFree/.test(showLimit) && /errorLimitUpgrade/.test(showLimit) && /setLimitReached\(true\)/.test(showLimit),
    'the form: showLimit is the existing sentence (dashboard.newKb.errorLimitApp / Pro / Free + errorLimitUpgrade) and sets limitReached (the #395 offer under it)');
  check((form.match(/showLimit\(/g) ?? []).length === 2, 'the form: the check-limit refusal and the KF001 refusal share the one showLimit');
}
const route = read('src/app/api/sample/route.ts');
{
  const iIns = at(route, ".from('knowledge_bases')\n        .insert(");
  const iMap = at(route, 'subjectLimitRefusal(kbError, limit.limit)');
  const iRet = at(route, /if \(dbLimit !== null\) \{\s+return NextResponse\.json\(\s+\{ success: false, code: SAMPLE_SUBJECT_LIMIT, limit: dbLimit, tier: dbLimit === PRO_LIMITS\.knowledge_bases \? 'pro' : 'free' \},\s+\{ status: 403 \}/);
  const iFail = at(route, 'if (kbError || !createdKb) {');
  check(iIns >= 0 && iMap > iIns && iRet > iMap && iFail > iRet, 'POST /api/sample: KF001 answers 403 subject_limit with the limit and tier BEFORE the generic failure');
  const iOwn = at(route, /if \(!limit\.allowed\) \{\s+return NextResponse\.json\(\s+\{ success: false, code: SAMPLE_SUBJECT_LIMIT, limit: limit\.limit, tier: limit\.tier \},\s+\{ status: 403 \}/);
  check(iOwn >= 0 && iOwn < iIns, 'POST /api/sample: its own count still answers the same code before the insert');
  check(!/kbError\??\.message\b[^;]*NextResponse|details: kbError/.test(route), 'POST /api/sample: the database message never reaches the response');
}

// --- D. subjectLimitRefusal ------------------------------------------------------------------
section('D. subjectLimitRefusal:');
const f = limits?.subjectLimitRefusal;
if (typeof f === 'function') {
  const cases = [
    [{ code: 'KF001', details: '5', message: 'subject_limit' }, 9, 5],
    [{ code: 'KF001', details: '50', message: 'subject_limit' }, 5, 50],
    [{ code: 'KF001', message: 'subject_limit' }, 5, 5],
    [{ code: 'KF001', details: null }, 50, 50],
    [{ code: 'KF001', details: '' }, 5, 5],
    [{ code: 'KF001', details: 'five' }, 5, 5],
    [{ code: 'KF001', details: '5; drop' }, 5, 5],
    [{ code: 'KF001', details: '0' }, 5, 5],
    [{ code: 'KF001', details: '-5' }, 5, 5],
    [{ code: 'KF001', details: '12345' }, 5, 5],
    [{ code: 'KF001', details: 5 }, 50, 50],
    [{ code: '23514', details: '5' }, 5, null],
    [{ code: '42501', details: '5' }, 5, null],
    [{ code: 'kf001', details: '5' }, 5, null],
    [{ message: 'subject_limit', details: '5' }, 5, null],
    [null, 5, null],
    [undefined, 5, null],
  ];
  for (const [e, fb, want] of cases) {
    const got = f(e, fb);
    check(got === want, `subjectLimitRefusal(${JSON.stringify(e) ?? 'undefined'}, ${fb}) = ${want}`, `got ${got}`);
  }
} else check(false, 'subjectLimitRefusal is exported from src/lib/limits.ts');

console.log('');
console.log(`${passed} passed, ${failures.length} failed${PLANT ? `  PLANT=${PLANT}` : ''}`);
if (failures.length) {
  console.log('FAILURES:');
  for (const x of failures) console.log('  - ' + x);
  process.exit(1);
}
