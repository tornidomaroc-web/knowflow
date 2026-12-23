/**
 * Executable proof for register #72b, at the ROUTE level.
 *
 * `verify-checkout-error-classification.mjs` proves the classifier. This proves
 * the handler that uses it: it imports the REAL `POST` from
 * `src/app/api/paddle/checkout/route.ts` and drives every branch, including the
 * three that no other check reaches -- signed out, PADDLE_PRO_PRICE_ID unset,
 * and the happy path.
 *
 * WHAT IS STUBBED, AND WHY THAT IS HONEST. Three imports are replaced: Next's
 * `NextResponse` (so a response can be inspected as data), the Supabase server
 * client (so a session can be present or absent without a database), and the
 * Paddle client (so a chosen error can be thrown without a network call). The
 * handler's own logic -- the auth check, the price-id guard, the classification
 * and the shape of what it returns and logs -- is the real thing, unmodified.
 *
 * NOBODY PAYS TWICE (web limit offer). An account the entitlement code reads as
 * Pro, from Paddle or from Apple, is answered 409 `already_pro` and Paddle is
 * never asked for a transaction. The refusal needs a POSITIVE reading: a read
 * that failed or threw is logged and the student goes on to pay, because the
 * other choice would stop every Free student from buying for as long as a
 * database read fails. The real `src/lib/entitlement.ts` decides, over rows
 * this script hands it.
 *
 * Tier 0: no network, no credential, no checkout, no browser.
 *
 * Usage: node --experimental-strip-types scripts/verify-checkout-route.mjs
 *        … --plants   runs it once per planted fault; each must be caught.
 */
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import { dirname, resolve as resolvePath } from 'node:path';
import { fileURLToPath } from 'node:url';
import { installPlant, runPlants } from './lib/plant.mjs';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');

const ROUTE = 'src/app/api/paddle/checkout/route.ts';
const PLANTS = {
  'no-guard': { file: ROUTE, from: "if (alreadyPro) {", to: 'if (false) {', want: 'Pro from Paddle: status 200 != 409' },
  'paddle-only': { file: ROUTE, from: "entitlement.tier === 'pro'", to: 'sources.paddle', want: 'Pro from Apple: status 200 != 409' },
  'closed-on-error': { file: ROUTE, from: 'alreadyPro = false;', to: 'alreadyPro = true;', want: 'the entitlement read threw: status 409 != 200' },
};
if (process.argv.includes('--plants')) runPlants(fileURLToPath(import.meta.url), 'KF_CHECKOUT_PLANT', PLANTS, /FAIL: \d+ problem/);

const FREE_ROWS = { subscriptions: { data: [], error: null }, apple_subscriptions: { data: [], error: null } };
const state = { throw: null, user: { id: 'user-123' }, rows: FREE_ROWS, created: 0 };
globalThis.__checkoutRouteStub = state;

const NEXT_SERVER = `
export const NextResponse = {
  json(body, init) { return { status: (init && init.status) || 200, body }; },
};`;
const SUPABASE_STUB = `
export async function createClient() {
  const s = globalThis.__checkoutRouteStub;
  return {
    auth: { getUser: async () => ({ data: { user: s.user } }) },
    from(table) {
      if (s.rows === 'throw') throw new Error('socket closed');
      return { select: () => ({ eq: async (col, id) => (col === 'user_id' && id === s.user.id ? s.rows[table] : { data: null, error: { code: 'WRONG', message: 'not this account' } }) }) };
    },
  };
}`;
const PADDLE_STUB = `
export const paddleClient = {
  transactions: {
    create: async () => {
      globalThis.__checkoutRouteStub.created += 1;
      const e = globalThis.__checkoutRouteStub.throw;
      if (e) throw e;
      return { id: 'txn_stubbed_success' };
    },
  },
};`;

const inline = (src) => 'data:text/javascript,' + encodeURIComponent(src);

registerHooks({
  resolve(spec, ctx, next) {
    if (spec === 'next/server') return { url: inline(NEXT_SERVER), shortCircuit: true };
    if (spec === '@/lib/supabase/server') return { url: inline(SUPABASE_STUB), shortCircuit: true };
    if (spec === '@/lib/paddle') return { url: inline(PADDLE_STUB), shortCircuit: true };
    if (spec.startsWith('@/')) {
      const base = resolvePath(ROOT, 'src', spec.slice(2));
      return { url: pathToFileURL(/\.[a-z]+$/i.test(base) ? base : base + '.ts').href, shortCircuit: true };
    }
    return next(spec, ctx);
  },
});

installPlant(ROOT, PLANTS, process.env.KF_CHECKOUT_PLANT);

const { POST } = await import(
  pathToFileURL(resolvePath(ROOT, 'src/app/api/paddle/checkout/route.ts')).href
);

/** Shaped like the SDK's ApiError. Real shapes are captured in the sibling script. */
function apiError(code, detail) {
  const e = new Error(detail);
  e.name = 'ApiError';
  Object.assign(e, {
    code,
    type: 'request_error',
    detail,
    documentationUrl: `https://developer.paddle.com/v1/errors/${code}`,
    retryAfter: null,
  });
  return e;
}

const logs = [];
const realError = console.error;
console.error = (...a) => logs.push(a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '));

const failures = [];

async function check(label, opts, expect) {
  const { user = { id: 'user-123' }, err = null, unsetPrice = false, rows = {} } = opts;
  state.rows = rows === 'throw' ? 'throw' : { ...FREE_ROWS, ...rows };
  state.created = 0;
  state.user = user;
  state.throw = err;
  // NB: an explicit flag, not `priceId: undefined` -- that would trigger a
  // destructuring default and silently test the configured case instead. Found
  // by running this harness, which is the point of having it.
  if (unsetPrice) delete process.env.PADDLE_PRO_PRICE_ID;
  else process.env.PADDLE_PRO_PRICE_ID = 'pri_real_configured';

  logs.length = 0;
  const res = await POST();
  const logged = logs.join(' | ');

  realError(`===== ${label}`);
  realError(`  HTTP ${res.status}  body=${JSON.stringify(res.body)}`);
  realError(`  logged: ${logged || '(nothing)'}`);
  realError('');

  if (res.status !== expect.status) failures.push(`${label}: status ${res.status} != ${expect.status}`);
  if (res.body.error !== expect.error) failures.push(`${label}: error ${res.body.error} != ${expect.error}`);
  if (expect.logContains && !logged.includes(expect.logContains)) {
    failures.push(`${label}: log missing ${expect.logContains}`);
  }
  if (expect.created !== undefined && state.created !== expect.created) failures.push(`${label}: Paddle was asked for ${state.created} transaction(s), want ${expect.created}`);
  if (expect.noLog && logged) failures.push(`${label}: expected no log, got one`);
  // Paddle prose must never reach the browser.
  if (/price_ids|Authentication header|developer\.paddle\.com/.test(JSON.stringify(res.body))) {
    failures.push(`${label}: upstream detail leaked into the response body`);
  }
  // Every failure response must carry a reference the user can quote.
  if (res.status >= 500 && typeof res.body.reference !== 'string') {
    failures.push(`${label}: failure response carries no reference`);
  }
}

await check('signed out', { user: null }, { status: 401, error: 'unauthorized', noLog: true });
await check('PADDLE_PRO_PRICE_ID unset', { unsetPrice: true }, { status: 500, error: 'checkout_misconfigured', logContains: 'PADDLE_PRO_PRICE_ID is not set' });
await check('happy path', {}, { status: 200, error: undefined, noLog: true });
await check('bad price id', { err: apiError('transaction_price_not_found', 'One or more provided price_ids could not be found, provided: pri_x') }, { status: 500, error: 'checkout_misconfigured', logContains: 'transaction_price_not_found' });
await check('rejected credential', { err: apiError('authentication_malformed', 'Authentication header included, but incorrectly formatted.') }, { status: 500, error: 'checkout_misconfigured', logContains: 'authentication_malformed' });
await check('rate limited', { err: apiError('too_many_requests', 'Too many requests.') }, { status: 503, error: 'checkout_unavailable', logContains: 'too_many_requests' });
await check('transport failure', { err: new TypeError('fetch failed') }, { status: 503, error: 'checkout_unavailable', logContains: 'transport' });

// ── An account that is already Pro is never charged again ──
const LATER = new Date(Date.now() + 20 * 86400000).toISOString();
const BEFORE = new Date(Date.now() - 86400000).toISOString();
const paddle = (...r) => ({ subscriptions: { data: r.map(([status, current_period_end]) => ({ status, current_period_end })), error: null } });
const apple = (...r) => ({ apple_subscriptions: { data: r.map(([status, expires_at]) => ({ status, expires_at })), error: null } });
const DOWN = { data: null, error: { code: '57014', message: 'canceling statement due to statement timeout' } };
const refused = { status: 409, error: 'already_pro', created: 0 };
const pays = { status: 200, error: undefined, created: 1 };
await check('Pro from Paddle', { rows: paddle(['active', LATER]) }, { ...refused, noLog: true });
await check('Pro from Apple', { rows: apple(['active', LATER]) }, { ...refused, noLog: true });
await check('Pro from an older row beside a cancelled one', { rows: paddle(['canceled', BEFORE], ['active', LATER]) }, refused);
await check('Pro from Apple while the Paddle read fails', { rows: { subscriptions: DOWN, ...apple(['active', LATER]) } }, refused);
await check('Free, never subscribed', {}, { ...pays, noLog: true });
await check('Pro that ended', { rows: { ...paddle(['active', BEFORE]), ...apple(['expired', BEFORE]) } }, pays);
await check('both reads failed', { rows: { subscriptions: DOWN, apple_subscriptions: DOWN } }, { ...pays, logContains: 'entitlement read failed' });
await check('the entitlement read threw', { rows: 'throw' }, { ...pays, logContains: 'could not read the plan' });
await check('signed out, before any read', { user: null, rows: 'throw' }, { status: 401, error: 'unauthorized', created: 0, noLog: true });

console.error = realError;

if (failures.length === 0) {
  console.log('PASS: every route branch is verified against the real handler; an account that is Pro is refused before Paddle is asked, and a failed read never stops a Free student.');
  process.exit(0);
}
console.log(`FAIL: ${failures.length} problem(s)`);
for (const f of failures) console.log('  ! ' + f);
process.exit(1);
