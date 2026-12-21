/**
 * THE COMMERCIAL GAP, STEP 3: the proof (the AI permission sheet).
 *
 *   A. The lists: the code's events, triggers and detail codes are the
 *      table's checks (supabase/migrations/20261220_ai_consent_events.sql).
 *   B. What a row may hold: `readConsentEvent` takes each event's own codes
 *      only, no free text, and drops anything else in the body (a user_id).
 *   C. Why a save failed: `saveConsent` says no_session / http_<status> /
 *      network; `isSessionGone` is no_session, 401 and 403; the boolean
 *      `saveConsentToAccount` is unchanged for its other readers.
 *   D. The sender never throws and is never awaited; a "save failed, signed
 *      out" waits in the tab and is sent only for the same account.
 *   E. The writer: never throws, stops at 100 a day, four columns.
 *   F. The route: the account is the session's; 204 before the write.
 *   G. The sheet: the scrim does not answer it (Escape and "Not now" do);
 *      the signed-out state draws the approved line (dashboard.aiConsent.signedOut)
 *      and "Sign in" in place of
 *      "I agree", and the ordinary state is unchanged; no wording change.
 *   H. The wiring: every gate names its trigger; the file tile notes itself
 *      only without the permission and never in a preview.
 *   I. The copy: the /privacy sentence and the signed-out line are the
 *      record's, byte for byte, and both are marked approved (owner,
 *      2026-12-20); the line lives in the dictionaries and nowhere else in
 *      src/, and its batch (docs/copy/ARABIC_STRINGS_app_v22.md) holds it too.
 *
 * KF_CONSENT_PLANT=1 gives the sheet its scrim back (the provider read
 * without `scrimCloses={false}`) and must FAIL (.github/workflows/typecheck.yml
 * runs it first).
 *
 * Tier 0: no network, no credential, no database, no app.
 * Usage: node --experimental-strip-types scripts/verify-consent-events.mjs
 */
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, resolve as resolvePath } from 'node:path';
import { existsSync, readFileSync } from 'node:fs';
import { installTsxHooks } from './lib/tsx-hooks.mjs';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => (existsSync(resolvePath(ROOT, p)) ? readFileSync(resolvePath(ROOT, p), 'utf8').replace(/\r\n/g, '\n') : '');
const failures = [];
let passed = 0;
const check = (ok, msg) => {
  if (ok) { passed += 1; console.log(`  OK    ${msg}`); } else { failures.push(msg); console.log(`  FAIL  ${msg}`); }
};
const section = (t) => console.log(`\n${t}`);
async function load(p) {
  try { return await import(pathToFileURL(resolvePath(ROOT, p)).href); } catch (e) { check(false, `${p} loads (${String(e.message).split('\n')[0]})`); return null; }
}
const PLANT = process.env.KF_CONSENT_PLANT === '1';

installTsxHooks(ROOT, {
  '@/lib/supabase/client': 'export function createClient(){ throw new Error("no Supabase in a proof"); }',
  '@/lib/supabase/server': 'export async function createClient(){ throw new Error("no Supabase in a proof"); }',
});
globalThis.__tsxHooksParams = { locale: 'en' };

const UID = '0b9d4c4e-6a51-4e8e-9d1f-2b7c1a3e5f60';
const OTHER = '7f1e2d3c-4b5a-4968-8776-a5b4c3d2e1f0';
const React = (await import(pathToFileURL(resolvePath(ROOT, 'node_modules/react/index.js')).href)).default;
const { renderToStaticMarkup } = await import(pathToFileURL(resolvePath(ROOT, 'node_modules/react-dom/server.node.js')).href);
const h = React.createElement;
const i18n = await load('src/lib/i18n/index.ts');
const EV = await load('src/lib/consent-events.ts');
const REP = await load('src/lib/consent-events-report.ts');
const ES = await load('src/lib/consent-events-server.ts');
const SAVE = await load('src/lib/ai-consent-save.ts');
const PROV = await load('src/components/ai-consent/AiConsentProvider.tsx');
const PP = await load('src/components/platform/PlatformProvider.tsx');
const PRIV = await load('src/app/[locale]/(site)/privacy/page.tsx');
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
const MIG = read('supabase/migrations/20261220_ai_consent_events.sql');
const RECORD = read('docs/copy-drafts/ai_consent_events.md');

// ---- A. the lists ------------------------------------------------------------------------
section('A. The code\'s lists are the table\'s checks');
if (EV) {
  const sqlList = (constraint) => [...(MIG.match(new RegExp(`${constraint}\\s+check \\(\\w+ in \\(([\\s\\S]*?)\\)\\);`))?.[1] ?? '').matchAll(/'([^']+)'/g)].map((m) => m[1]);
  check(JSON.stringify(sqlList('ai_consent_events_event_check')) === JSON.stringify([...EV.CONSENT_EVENTS]), `the six events, in order: ${EV.CONSENT_EVENTS.join(', ')}`);
  check(JSON.stringify(sqlList('ai_consent_events_source_check')) === JSON.stringify([...EV.CONSENT_TRIGGERS]), `the seven triggers, in order: ${EV.CONSENT_TRIGGERS.join(', ')}`);
  const pattern = MIG.match(/detail ~ '([^']+)'/)?.[1];
  const re = pattern ? new RegExp(pattern) : null;
  const codes = ['first', 'photos-again', 'button', 'escape', 'no_session', 'network', 'http_401', 'http_403', 'http_500', 'http_599', 'tile', 'add', 'sheet-file', 'sheet-camera'];
  check(re !== null && codes.every((c) => re.test(c)), 'every detail code the code can send passes the table\'s detail check');
  check(re !== null && !re.test('Session expired for a@b.c') && !re.test('x'.repeat(25)) && !re.test('') && !re.test('NO_SESSION'), 'the table refuses text, more than 24 characters, an empty detail, capitals');
  check(/references auth\.users\(id\) on delete cascade/.test(MIG) && /enable row level security/.test(MIG) && !/create policy/i.test(MIG) && /revoke all on table public\.ai_consent_events from public, anon, authenticated, service_role;/.test(MIG) && /grant select, insert on table public\.ai_consent_events to service_role;/.test(MIG), 'the migration: cascade on account delete, RLS on, no policy, every grant revoked, service_role SELECT + INSERT only');
  check(/-- VERIFY/.test(MIG) && /-- ROLLBACK/.test(MIG) && /drop table if exists public\.ai_consent_events;/.test(MIG), 'the migration carries its VERIFY block and its rollback line');
  check(read('supabase/migration-order.txt').includes('20261220_ai_consent_events.sql  apply') && read('supabase/database.types.ts').includes('ai_consent_events: {'), 'listed in migration-order.txt and in database.types.ts');
}

// ---- B. what a row may hold ----------------------------------------------------------------
section('B. What a row may hold: codes only');
if (EV) {
  const r = EV.readConsentEvent;
  check(JSON.stringify(r({ event: 'sheet_shown', trigger: 'upload', detail: 'first' })) === '{"event":"sheet_shown","trigger":"upload","detail":"first"}', 'a sheet shown on an upload, first ask');
  check(r({ event: 'sheet_shown', trigger: 'camera', detail: 'photos-again' })?.detail === 'photos-again' && r({ event: 'sheet_shown', trigger: 'ask', detail: 'escape' }) === null, 'each event takes its own codes, not another event\'s');
  check(r({ event: 'not_now', trigger: 'ask', detail: 'button' }) && r({ event: 'not_now', trigger: 'ask', detail: 'escape' }) && r({ event: 'not_now', trigger: 'ask', detail: 'scrim' }) === null && r({ event: 'not_now', trigger: 'ask' }) === null, '"not now" is the button or Escape: no scrim, and never without a code');
  check(r({ event: 'save_failed', trigger: 'sample', detail: 'no_session' }) && r({ event: 'save_failed', trigger: 'sample', detail: 'http_503' }) && r({ event: 'save_failed', trigger: 'sample', detail: 'http_5031' }) === null && r({ event: 'save_failed', trigger: 'sample', detail: 'JWT expired' }) === null, 'a save failure is no_session, network or http_<3 digits>: never the server\'s message');
  check(r({ event: 'file_tile_pressed', trigger: 'upload', detail: 'tile' }) && r({ event: 'file_tile_pressed', trigger: 'camera', detail: 'sheet-camera' }) && r({ event: 'file_tile_pressed', trigger: 'upload', detail: 'report.pdf' }) === null, 'the tile is one of the four controls, never a file name');
  check(r({ event: 'agreed', trigger: 'quiz', detail: 'anything at all' })?.detail === null && r({ event: 'superseded', trigger: 'ask', detail: 'x' })?.detail === null, 'a detail on an event that takes none is dropped');
  const got = r({ event: 'agreed', trigger: 'summary', user_id: OTHER, email: 'a@b.c', extra: 1 });
  check(got && JSON.stringify(Object.keys(got).sort()) === '["detail","event","trigger"]', 'event, trigger and detail only: a user_id, an email or anything else in the body is dropped');
  check(r({ event: 'paywall_opened', trigger: 'ask' }) === null && r({ event: 'agreed', trigger: 'pricing' }) === null && r({ event: 'agreed' }) === null && r(null) === null && r('agreed') === null && r([]) === null, 'an event or a trigger outside the lists, or no trigger: nothing is written');
  check(EV.CONSENT_EVENTS_PER_DAY === 100, 'the daily bound is 100 rows an account');
}

// ---- C. why a save failed ----------------------------------------------------------------------
section('C. Why "I agree" was not saved');
if (SAVE && EV) {
  const realFetch = globalThis.fetch;
  const sb = (session, throws = false, { error = null, refreshed = null, refreshError = null } = {}) => ({ auth: {
    getSession: async () => { if (throws) throw new Error('storage failed'); return { data: { session }, error }; },
    refreshSession: async () => { sb.refreshes += 1; return { data: { session: refreshed }, error: refreshError }; },
  } });
  sb.refreshes = 0;
  const retryable = { name: 'AuthRetryableFetchError', status: 0, message: 'Failed to fetch' };
  const dead = { name: 'AuthApiError', status: 400, message: 'Invalid Refresh Token: Refresh Token Not Found' };
  const calls = [];
  const answer = (status) => { globalThis.fetch = async (url, init) => { calls.push([url, init]); return { ok: status >= 200 && status < 300, status }; }; };
  try {
    answer(200);
    check((await SAVE.saveConsent(sb(null), { a: 1 })) === 'no_session' && calls.length === 0, 'no session in the browser: no_session, and no request leaves');
    check((await SAVE.saveConsent(sb(null, true), { a: 1 })) === 'network', 'getSession that throws (storage, a bug): network, never "signed out"');
    check((await SAVE.saveConsent(sb(null, false, { error: retryable }), { a: 1 })) === 'network', 'a refresh that failed for lack of connection (session kept by auth-js): network, NOT no_session');
    check((await SAVE.saveConsent(sb(null, false, { error: { name: 'AuthApiError', status: 503 } }), { a: 1 })) === 'network', 'a refresh the auth server answered 5xx: network');
    check((await SAVE.saveConsent(sb(null, false, { error: dead }), { a: 1 })) === 'no_session', 'a refresh token the server refuses: no_session (truly signed out)');
    check((await SAVE.saveConsent(sb({ access_token: 't' }), { a: 1 })) === 'ok' && calls.length === 1 && calls[0][1].method === 'PUT' && String(calls[0][0]).endsWith('/auth/v1/user'), 'saved: ok, one PUT /auth/v1/user (the cookie-safe write of #392)');
    answer(401);
    sb.refreshes = 0;
    check((await SAVE.saveConsent(sb({ access_token: 't' }, false, { error: null, refreshError: dead }), { a: 1 })) === 'http_401' && sb.refreshes === 1, 'a refused token, and the forced refresh fails: http_401 (one refresh tried first)');
    check((await SAVE.saveConsent(sb({ access_token: 't' }, false, { refreshError: retryable }), { a: 1 })) === 'network', 'a refused token whose refresh fails for lack of connection: network');
    calls.length = 0;
    let n = 0;
    globalThis.fetch = async (url, init) => { calls.push([url, init]); n += 1; return n === 1 ? { ok: false, status: 403 } : { ok: true, status: 200 }; };
    check((await SAVE.saveConsent(sb({ access_token: 'old' }, false, { refreshed: { access_token: 'new' } }), { a: 1 })) === 'ok' && calls.length === 2 && calls[1][1].headers.Authorization === 'Bearer new', 'a 403 for a token the clock thought fresh: one refresh, one more PUT with the new token, saved');
    answer(500);
    sb.refreshes = 0;
    await SAVE.saveConsent(sb({ access_token: 't' }), { a: 1 });
    check(sb.refreshes === 0, 'a 500 is not retried and forces no refresh');
    answer(500);
    check((await SAVE.saveConsent(sb({ access_token: 't' }), { a: 1 })) === 'http_500', 'a server error: http_500');
    globalThis.fetch = async () => { throw new TypeError('Load failed'); };
    check((await SAVE.saveConsent(sb({ access_token: 't' }), { a: 1 })) === 'network', 'no connection: network');
    answer(204);
    check((await SAVE.saveConsentToAccount(sb({ access_token: 't' }), {})) === true && (await SAVE.saveConsentToAccount(sb(null), {})) === false, 'saveConsentToAccount still answers true / false');
  } finally {
    globalThis.fetch = realFetch;
  }
  check(EV.isSessionGone('no_session') && EV.isSessionGone('http_401') && EV.isSessionGone('http_403') && !EV.isSessionGone('http_500') && !EV.isSessionGone('network') && !EV.isSessionGone('ok'), 'only signing in again ends: no_session, 401, 403');
}

// ---- D. the sender and the held event -----------------------------------------------------
section('D. The sender, and the "save failed, signed out" held for the same account');
if (REP) {
  const sent = [];
  const fetcher = (url, init) => { sent.push([url, init]); return Promise.resolve({ status: 204 }); };
  REP.reportConsentEvent('sheet_shown', 'upload', 'first', fetcher);
  const [url, init] = sent[0] || [];
  check(url === '/api/consent/event' && init?.method === 'POST' && init?.keepalive === true && init?.credentials === 'same-origin' && init?.body === '{"event":"sheet_shown","trigger":"upload","detail":"first"}', 'posts one event to /api/consent/event, same-origin, keepalive');
  let threw = false;
  try {
    REP.reportConsentEvent('agreed', 'ask', null, () => { throw new Error('boom'); });
    REP.reportConsentEvent('agreed', 'ask', null, () => Promise.reject(new Error('offline')));
    REP.reportConsentEvent('agreed', 'ask', null, () => undefined);
  } catch { threw = true; }
  check(!threw, 'a fetch that throws, rejects or returns nothing: the sender never throws');
  let refused = 0;
  REP.reportConsentEvent('sheet_shown', 'ask', 'first', () => Promise.resolve({ status: 401 }), () => { refused += 1; });
  REP.reportConsentEvent('sheet_shown', 'ask', 'first', () => Promise.resolve({ status: 204 }), () => { refused += 1; });
  REP.reportConsentEvent('sheet_shown', 'ask', 'first', () => Promise.resolve({ status: 401 }), () => { throw new Error('x'); });
  await new Promise((r) => setTimeout(r, 10));
  check(refused === 1, 'a 401 (no session) calls back once so the event can be held; a 204 does not; a throwing callback is swallowed');

  const store = new Map();
  globalThis.sessionStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  try {
    REP.holdConsentEvent(UID, 'save_failed', 'upload', 'no_session');
    const raw = store.get('kf-consent-pending') || '';
    check(raw.includes('"no_session"') && raw.includes(UID) && !/name|email|token/i.test(raw), 'held in the tab: the code and the account id, nothing else');
    const s2 = [];
    check(REP.flushConsentEvents(OTHER, (u, i) => { s2.push(i); return Promise.resolve(); }) === 0 && s2.length === 0 && !store.has('kf-consent-pending'), 'another account signs in on this tab: nothing is sent, and the held event is forgotten');
    REP.holdConsentEvent(UID, 'save_failed', 'ask', 'http_401');
    const s3 = [];
    check(REP.flushConsentEvents(UID, (u, i) => { s3.push(i); return Promise.resolve(); }) === 1 && s3[0]?.body === '{"event":"save_failed","trigger":"ask","detail":"http_401"}' && !store.has('kf-consent-pending'), 'the same account signed in again: sent once, then forgotten');
    for (let i = 0; i < 9; i += 1) REP.holdConsentEvent(UID, 'save_failed', 'quiz', 'no_session');
    check(JSON.parse(store.get('kf-consent-pending')).length === 6, 'at most six are held');
    REP.holdConsentEvent(UID, 'save_failed', 'quiz', 'the message the server wrote');
    REP.holdConsentEvent('', 'save_failed', 'quiz', 'no_session');
    check(JSON.parse(store.get('kf-consent-pending')).length === 6, 'a detail that is not a code, or no account: nothing is held');
    store.set('kf-consent-pending', JSON.stringify([{ uid: UID, event: 'save_failed', trigger: 'ask', detail: 'a@b.c' }, 'junk', { uid: UID, event: 'agreed', trigger: 'ask' }]));
    const s4 = [];
    check(REP.flushConsentEvents(UID, (u, i) => { s4.push(i); return Promise.resolve(); }) === 1 && s4[0]?.body.includes('"agreed"'), 'a tampered note sends only what passes readConsentEvent');
    globalThis.sessionStorage = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }, removeItem() { throw new Error('denied'); } };
    let t2 = false;
    try { REP.holdConsentEvent(UID, 'save_failed', 'ask', 'no_session'); REP.flushConsentEvents(UID, fetcher); } catch { t2 = true; }
    check(!t2, 'storage refused (a private tab): nothing throws');
  } finally {
    delete globalThis.sessionStorage;
  }
}

// ---- E. the writer -------------------------------------------------------------------------
section('E. The writer');
if (ES && EV) {
  const admin = ({ count = 0, countError = null, insertError = null, throws = false } = {}) => {
    const log = { inserts: [], counted: [] };
    const client = {
      from(table) {
        if (throws) throw new Error('socket closed');
        return {
          select: (cols, opts) => ({ eq: (c1, v1) => ({ gte: async (c2, v2) => { log.counted.push([table, cols, opts, c1, v1, c2, v2]); return { count: countError ? null : count, error: countError }; } }) }),
          insert: async (row) => { log.inserts.push([table, row]); return { error: insertError }; },
        };
      },
    };
    return { client, log };
  };
  const input = { event: 'save_failed', trigger: 'upload', detail: 'http_500' };
  const errs = [];
  const keep = console.error;
  console.error = (m) => errs.push(String(m));
  try {
    const a = admin();
    const NOW = Date.UTC(2026, 11, 20, 12);
    check((await ES.recordConsentEvent(UID, input, a.client, () => NOW)) === 'written', 'the writer writes a row');
    const row = a.log.inserts[0]?.[1] || {};
    check(a.log.inserts[0]?.[0] === 'ai_consent_events' && JSON.stringify(Object.keys(row).sort()) === '["detail","event","source","user_id"]' && row.user_id === UID && row.source === 'upload' && row.detail === 'http_500', 'into ai_consent_events, four columns: user_id, event, source (the trigger), detail');
    const c = a.log.counted[0];
    check(c && c[0] === 'ai_consent_events' && c[2]?.head === true && c[3] === 'user_id' && c[4] === UID && c[6] === new Date(NOW - 86400000).toISOString(), "after a head count of this account's last 24 hours");
    const full = admin({ count: 100 });
    check((await ES.recordConsentEvent(UID, input, full.client)) === 'dropped' && full.log.inserts.length === 0, 'at 100 rows in 24 hours the event is dropped');
    check((await ES.recordConsentEvent(UID, input, admin({ count: 99 }).client)) === 'written', 'at 99 it is still written');
    const before = errs.length;
    const ce = admin({ countError: { message: 'relation "public.ai_consent_events" does not exist' } });
    const results = [await ES.recordConsentEvent(UID, input, ce.client), await ES.recordConsentEvent(UID, input, admin({ insertError: { message: 'denied' } }).client), await ES.recordConsentEvent(UID, input, admin({ throws: true }).client), await ES.recordConsentEvent(UID, input, null)];
    check(JSON.stringify(results) === '["lost","lost","lost","lost"]' && ce.log.inserts.length === 0, 'the table missing, an insert refused, a thrown client, no service role: "lost", never a throw');
    const logged = errs.slice(before).map((e) => { try { return JSON.parse(e); } catch { return null; } });
    check(logged.length === 4 && logged.every((l) => l && l.tag === 'kf-consent-event-lost' && l.event === 'save_failed' && !JSON.stringify(l).includes(UID)), 'each loss is one tagged line: the event and the reason, no account');
  } finally {
    console.error = keep;
  }
}

// ---- F. the route --------------------------------------------------------------------------
section('F. The route');
{
  const route = read('src/app/api/consent/event/route.ts');
  check(/const \{\s*data: \{ user \},\s*\} = await supabase\.auth\.getUser\(\);\s*if \(!user\) return empty\(401\);/.test(route), 'no session, 401, before the body is read');
  check(/const userId = user\.id;\s*after\(\(\) => recordConsentEvent\(userId, input\)\);\s*return empty\(204\);/.test(route) && !/await recordConsentEvent/.test(route), "the account is the session's; the row is written after() the 204, never awaited");
  check(/const input = readConsentEvent\(body\);\s*if \(!input\) return empty\(400\);/.test(route) && /MAX_BODY_BYTES = 1024/.test(route) && /return empty\(413\)/.test(route), 'the body is checked (400), and capped at 1 KB (413)');
  const exports = [...route.matchAll(/^export\s+(?:const|async function|function)\s+(\w+)/gm)].map((m) => m[1]);
  check(JSON.stringify(exports) === '["runtime","POST"]', 'the route file exports only runtime and POST (a route file may export nothing else)');
}

// ---- G. the sheet -----------------------------------------------------------------------------
section('G. The sheet: the scrim, the signed-out state');
let provSrc = read('src/components/ai-consent/AiConsentProvider.tsx');
if (PLANT) provSrc = provSrc.replace(/^(\s*)scrimCloses=\{false\}\n/m, '');
{
  const sheet = read('src/components/ui/Sheet.tsx');
  check(/onClick=\{scrimCloses \? onClose : undefined\}/.test(sheet) && /scrimCloses = true/.test(sheet), 'Sheet: the scrim closes only when scrimCloses (on by default: every other sheet as before)');
  check(/if \(e\.key === 'Escape'\) \{\s*onCloseRef\.current\(\);/.test(sheet), 'Sheet: Escape still closes, whatever the scrim does');
  const sheetTag = provSrc.match(/<Sheet\n[\s\S]*?\n\s*>\n/)?.[0] ?? '';
  check(sheetTag.split('\n').some((l) => l.trim() === 'scrimCloses={false}'),'the permission sheet passes scrimCloses={false}: a tap outside it answers nothing');
  check(/if \(!pending\.current && !preview\) return;\s*note\('not_now', how\);/.test(provSrc), '"not now" is counted once per ask (a second press or a held Escape is not)');
  check(/onClose=\{\(\) => !busy && decline\('escape'\)\}/.test(provSrc) && /onClick=\{\(\) => decline\('button'\)\}/.test(provSrc), 'Escape and "Not now" are the two ways to decline, each noted as itself');
  // Every file under src/ that names scrimCloses: the Sheet itself and the permission sheet, nobody else.
  const { execFileSync } = await import('node:child_process');
  const naming = execFileSync('git', ['grep', '-l', 'scrimCloses', '--', 'src'], { cwd: ROOT, encoding: 'utf8' }).trim().split('\n').filter(Boolean).sort();
  check(JSON.stringify(naming) === JSON.stringify(['src/components/ai-consent/AiConsentProvider.tsx', 'src/components/ui/Sheet.tsx']), `the other sheets are untouched, their scrim still closes them (scrimCloses named only by: ${naming.join(', ')})`);
}
if (PROV && i18n && EV) {
  for (const locale of ['en', 'ar']) {
    const t = i18n.useTranslation(locale);
    const props = { initialConsented: false, labels: t.dashboard.aiConsent, privacyHref: `/${locale}/privacy`, signIn: EV.consentSignIn(locale, t.nav.signIn), preview: true };
    const ask = renderToStaticMarkup(h(PROV.AiConsentProvider, props, h('main', null)));
    const out = renderToStaticMarkup(h(PROV.AiConsentProvider, { ...props, previewSignedOut: true }, h('main', null)));
    check(ask.includes('data-kf-scrim-closes="false"') && ask.includes('data-kf-sheet-scrim=""'), `${locale}: the drawn sheet's scrim says it does not close`);
    check(ask.includes('data-kf-consent="accept"') && !ask.includes('data-kf-consent-signed-out') && !ask.includes('data-kf-consent="sign-in"'), `${locale}: the ordinary sheet keeps "I agree" and shows no sign-in`);
    const L = t.dashboard.aiConsent;
    const words = [L.title, L.intro, L.anthropic, L.voyage, L.notSent, L.withdrawHint, L.privacyLink, L.accept, L.notNow].every((w) => text(ask).replace(/\u2060/g, '').includes(w.replace(/\u2060/g, '')) || text(ask).replace(/[\u2060\u00a0]/g, ' ').replace(/\s+/g, ' ').includes(w.replace(/\s+/g, ' ')));
    check(words, `${locale}: the sheet's approved words are all there (no wording change)`);
    check(out.includes('data-kf-consent-signed-out=""') && /role="alert"/.test(out) && !out.includes('data-kf-consent="accept"') && out.includes('data-kf-consent="not-now"'), `${locale}: signed out: the alert, no "I agree", "Not now" kept`);
    const link = out.match(/<a data-kf-consent="sign-in" href="([^"]+)"[^>]*>([^<]*)<\/a>/);
    check(link && link[1] === `/${locale}/login` && link[2] === t.nav.signIn, `${locale}: signed out: "${t.nav.signIn}" is a plain link to /${locale}/login`);
    const flat = (s) => s.replace(/[\u2060\u00a0]/g, ' ').replace(/\s+/g, ' ');
    check(typeof L.signedOut === 'string' && L.signedOut.length > 0 && flat(text(out)).includes(flat(L.signedOut)) && !flat(text(out)).includes(flat(L.saveFailed)), `${locale}: signed out: the approved line (dashboard.aiConsent.signedOut), not "please try again"`);
    check(out.includes('Anthropic') && out.includes('Voyage AI'), `${locale}: signed out: both companies still named`);
  }
}

// ---- H. the wiring -------------------------------------------------------------------------
section('H. The wiring');
{
  const calls = {
    'src/components/upload/DropZone.tsx': "trigger: 'upload'",
    'src/components/upload/CameraPages.tsx': "trigger: 'camera'",
    'src/components/dashboard/SampleFileButton.tsx': "trigger: 'sample'",
    'src/components/agent/ChatBox.tsx': "trigger: 'ask'",
    'src/components/summary/SummarySection.tsx': "trigger: 'summary'",
    'src/components/quiz/QuizSection.tsx': "trigger: 'quiz'",
    'src/components/ai-consent/AiConsentCard.tsx': "trigger: 'settings'",
  };
  for (const [file, want] of Object.entries(calls)) {
    const src = read(file);
    const gates = [...src.matchAll(/\b(?:ensure|ensureAiConsent)\(([^()]*(?:\([^()]*\)[^()]*)*)\)/g)].map((m) => m[1]);
    check(gates.length === 1 && gates[0].includes(want), `${file}: its one gate names ${want}`);
  }
  check(/ensure: \(held: \{ name: string \} \| null, opts: \{ photos\?: boolean; trigger: ConsentTrigger \}\) => Promise<boolean>;/.test(provSrc), 'the trigger is required by the type: a new gate cannot forget it');
  check(/note\('sheet_shown', consentedRef\.current \? 'photos-again' : 'first'\)/.test(provSrc) && /if \(pending\.current\) note\('superseded'\);/.test(provSrc) && /note\('agreed'\);/.test(provSrc), 'shown, superseded and agreed are noted');
  check(/if \(isSessionGone\(result\)\) \{[\s\S]*?holdConsentEvent\(userId, 'save_failed', triggerRef\.current, result\);\s*setSignedOut\(true\);\s*\} else \{\s*note\('save_failed', result\);\s*setFailed\(true\);/.test(provSrc) && /reportConsentEvent\(event, trigger, detail, fetch, \(\) => \{\s*if \(userId\) holdConsentEvent\(userId, event, trigger, detail\);/.test(provSrc), 'a failed save: signed out holds the event and shows sign-in; any other failure is noted now and keeps "please try again"');
  check(/const send = useCallback\([\s\S]*?if \(preview\) return;\s*reportConsentEvent/.test(provSrc) && /const note = useCallback\([\s\S]*?=> send\(event, triggerRef\.current, detail\)/.test(provSrc) && /if \(!preview && userId\) flushConsentEvents\(userId\);/.test(provSrc), 'a preview sends nothing; the dashboard flushes what this tab held for its account');
  check(/if \(preview \|\| consentedRef\.current\) return;\s*send\('file_tile_pressed'/.test(provSrc), 'the file tile is noted only without the permission, never in a preview');
  const dz = read('src/components/upload/DropZone.tsx');
  check(['tile', 'add', 'sheet-file', 'sheet-camera'].every((c) => dz.includes(`noteFileTile('${c}')`) && dz.includes(`data-kf-upload="${c}"`)), 'the drop zone notes each of its four controls');
  check(/fileInputRef\.current\?\.click\(\); noteFileTile\('tile'\);/.test(dz) && /fileInputRef\.current\?\.click\(\); noteFileTile\('sheet-file'\);/.test(dz), 'the picker opens first, inside the tap; the note follows');
  const layout = read('src/app/[locale]/dashboard/layout.tsx');
  check(/signIn=\{consentSignIn\(safeLocale, t\.nav\.signIn\)\}\s*userId=\{user\.id\}/.test(layout), 'the dashboard passes the sign-in way and the account id');
  check(/AI_CONSENT_VERSION = 1;/.test(read('src/lib/ai-consent.ts')) && /PAGE_READ_CONSENT_VERSION = 2;/.test(read('src/lib/ai-consent.ts')), 'no consent version bump (1 and 2, as before)');
}

// ---- I. the copy -----------------------------------------------------------------------------
section('I. The copy: the record, byte for byte, approved by the owner 2026-12-20');
{
  check(/^# .*\(APPROVED 2026-12-20, SHIPPED with #397\)\s*$/m.test(RECORD) && /\*\*Status: APPROVED by the owner 2026-12-20\*\*/.test(RECORD) && !/NOT APPROVED|Status: DRAFT/.test(RECORD), 'docs/copy-drafts/ai_consent_events.md is marked approved (2026-12-20, shipped with #397), with no DRAFT status left');
  const row = RECORD.split('\n').find((l) => l.startsWith('| none (hard-coded') && l.includes('data-kf-privacy-consent-events')) || '';
  const approved = row.replace(/\s*\|\s*$/, '').split(' | ').pop() || '';
  check(approved.startsWith('When KnowFlow asks your permission') && approved.endsWith('it is deleted with your account.'), 'the approved /privacy sentence is read whole from the record');
  if (PRIV && PP) {
    for (const locale of ['en', 'ar']) {
      for (const platform of ['web', 'native']) {
        const html = renderToStaticMarkup(h(PP.PlatformProvider, { platform }, await PRIV.default({ params: Promise.resolve({ locale }) })));
        const m = html.match(/<p class="mb-6" data-kf-privacy-consent-events="">([^<]*)<\/p>/);
        const drawn = (m?.[1] || '').replace(/&#x27;|&#39;/g, "'");
        check(drawn === approved, `/privacy ${locale} ${platform}: the drawn sentence is the record's, byte for byte`);
      }
    }
  }
  const page = read('src/app/[locale]/(site)/privacy/page.tsx');
  const at = page.indexOf('data-kf-privacy-consent-events');
  const comment = at < 0 ? '' : page.slice(page.lastIndexOf('{/*', at), at);
  check(comment.includes('public.ai_consent_events') && comment.includes('Approved by the owner 2026-12-20, as drafted: docs/copy-drafts/ai_consent_events.md is the record.') && !/DRAFT/.test(comment), 'its comment says approved and points to the record, with no DRAFT mark');
  check(!/\{\/\* DRAFT \(Sign in with Apple|\{\/\* DRAFT \(the camera screen\)/.test(page), 'the two stale DRAFT comments (Sign in with Apple, the camera; both approved) are gone');
  if (i18n) {
    const lines = RECORD.split('\n').find((l) => l.startsWith('| line |')) || '';
    const [, en, ar] = lines.split(' | ').map((c) => c.replace(/^\|\s*|\s*\|$/g, ''));
    const D = { en: i18n.useTranslation('en').dashboard.aiConsent.signedOut, ar: i18n.useTranslation('ar').dashboard.aiConsent.signedOut };
    check(typeof en === 'string' && en.length > 0 && en === D.en && ar === D.ar, 'dashboard.aiConsent.signedOut in en.ts and ar.ts is the record\'s line, byte for byte, both languages');
    check(!/[A-Za-z]/.test(D.ar) && !/\u2014/.test(D.ar + D.en), 'no Latin in the Arabic, no em dash');
    check(!/\b(pro|plan|price|free|upgrade|subscri)/i.test(D.en + approved.replace(/Anthropic and Voyage AI/, '')), 'no plan, price, free, upgrade or Pro word');
    // The line lives in the dictionaries now, and only there: no second copy in src/.
    const { execFileSync } = await import('node:child_process');
    const files = execFileSync('git', ['ls-files', '--', 'src'], { cwd: ROOT, encoding: 'utf8' }).trim().split('\n').filter(Boolean);
    const holding = (t) => files.filter((p) => read(p).includes(t)).sort();
    check(!!EV && !('SIGNED_OUT_LINE' in EV) && JSON.stringify(holding(D.en)) === JSON.stringify(['src/lib/i18n/locales/en.ts']) && JSON.stringify(holding(D.ar)) === JSON.stringify(['src/lib/i18n/locales/ar.ts']), 'the line lives only in the dictionaries: SIGNED_OUT_LINE is gone, and no other file under src/ holds either language');
    const batch = read('docs/copy/ARABIC_STRINGS_app_v22.md');
    check(batch.includes(`\n| \`dashboard.aiConsent.signedOut\` | ${D.ar} | (new key) |\n`) && batch.includes(`\n- \`dashboard.aiConsent.signedOut\`: ${D.en}\n`) && /^\*\*APPROVED by the owner 2026-12-20\*\*/m.test(batch), 'its batch, docs/copy/ARABIC_STRINGS_app_v22.md, is marked approved and holds the same line, Arabic row and English bullet');
  }
}

console.log(`\n${passed} passed, ${failures.length} failed${PLANT ? ' (PLANTED run: this must fail)' : ''}`);
if (failures.length) {
  for (const f of failures) console.log('  ! ' + f);
  process.exit(1);
}
