/**
 * Executable proof that a screen the student has just changed IS DRAWN AGAIN,
 * on the production build, without a reload: Pro after a purchase, a restore
 * or a launch sync; the home after a subject is deleted, renamed or its files
 * change; the streak once the time zone is known; Settings after the student
 * cancels a Paddle subscription or, on the web, takes that back; and on the web, the dashboard of a student
 * who has just paid on /pricing, whenever Paddle's webhook lands.
 *
 * AND THAT AN OFFER IS NOTED WHEN IT IS SEEN (`seen-*`, src/lib/funnel-report.ts):
 * a real browser scrolls, covers and hides it, and the real routes answer. The
 * browser says it is driven by a program, and then nothing is sent; these four
 * scenarios take that word away.
 *
 * WHY. On Next 15.5 the answer to a bare router.refresh() can arrive in full
 * and never be drawn (src/lib/use-redraw.ts, PR #404), and a refresh still on
 * its way is dropped when the student leaves the screen. Neither shows in a
 * proof that reads the source or drives the flow with fakes.
 *
 * REAL HERE: `next build` + `next start` (layout, home, paywall, settings,
 * subject page, middleware, the entitlement read) in Chromium and, with
 * KF_REDRAW_ENGINE=webkit, WebKit, with the iOS app's user agent.
 *
 * STUBBED, by the one server in this file, which stands in front of the app:
 *   - StoreKit: `window.Capacitor` answers as KnowFlowStore does. NO purchase.
 *   - POST /api/apple/iap/verify: answers what the scenario says and, for Pro,
 *     puts the apple_subscriptions row the real route writes. The route itself
 *     is held by verify-apple-iap's own proof.
 *   - Supabase: the few reads these screens make, from memory (no container).
 *   - POST /api/account/subscription/cancel: the subscription is set to end.
 *     PADDLE ITSELF: the app's own read of it (readPaddleLines, the
 *     real SDK) is sent to this file; a request to Paddle never leaves.
 *     /resume is NOT stubbed: the real route runs, and its PATCH comes here.
 *   - DELETE /api/subjects/[id] and /api/documents/[id]: the rows go away.
 *   - Paddle's overlay (`window.PaddleBillingV1`, what paddle-js looks for
 *     before it loads the real script) reports a completed payment, and POST
 *     /api/paddle/checkout hands out a transaction. NO payment. The webhook is
 *     the subscription row, written when the scenario says.
 * NOT COVERED: a reload before the webhook. The server still says Free, so its
 * markup shows Upgrade until React hydrates; /pricing keeps the button off.
 * NOT REACHED: StoreKit, Apple, the Capacitor shell, a phone, Paddle, any AI.
 *
 * THE DELAY IS ON THE SERVER'S SIDE and the answer is streamed as it is, or in
 * small pieces ("pieces"). Chromium's own latency emulation is NOT used: it
 * hands the answer over in another shape, and with it the fault does not show.
 *
 * PLANT (KF_REDRAW_PLANT=faults): the source is changed for the build and put
 * back; seven faults at once, each of which must fail the check it names.
 *
 * SAFETY: refuses to run where an .env file could give the server a real key,
 * and drops every such variable from the server's environment.
 *
 * Usage: node --experimental-strip-types scripts/verify-redraw.mjs
 *   PW_DIR                a folder holding node_modules/playwright
 *   KF_REDRAW_BUILT=1     use the .next that is there (no plant)
 *   KF_REDRAW_ENGINE      chromium (default) or webkit
 *   KF_REDRAW_ONLY=a,b    some scenarios, by key
 *   KF_REDRAW_MATRIX=6    measure instead: every shape, this many times, counts only
 */
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createServer, request as httpRequest } from 'node:http';
import { dirname, join, resolve as resolvePath } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
for (const f of ['.env', '.env.local', '.env.production', '.env.production.local']) {
  if (existsSync(resolvePath(ROOT, f))) {
    console.error(`${f} is here: the server under test would load it. Run from a checkout without one.`);
    process.exit(2);
  }
}
// A build holds its whole list: each breaks its own check and no other's (typecheck.yml asks for each by name).
const PLANTS = {
  // The web, a second build: the first one's faults and these would answer for each other.
  web: [
    // The dashboard learns that the plan is Pro and is not drawn again.
    ['src/components/iap/WebOffer.tsx', '  useEffect(() => { if (pro) redraw(); }, [pro, pathname, redraw]);\n', ''],
    // The offer under a limit does not know of the payment.
    ['src/components/iap/WebOffer.tsx', 'offer: web.offer && !paid', 'offer: web.offer'],
    // Nor does the plan card's Upgrade.
    ['src/components/dashboard/PlanCard.tsx', '<UntilPaid>{offer}</UntilPaid>', 'offer'],
    // An offer's own button is not watched.
    ['src/components/iap/OfferLink.tsx', 'return <Link ref={ref} {...link} />;', 'return <Link {...link} />;'],
    // A view of /pricing says who it is.
    ['src/lib/funnel-report.ts', "{ credentials: 'omit' }", "{ credentials: 'same-origin' }"],
  ],
  faults: [
    // The answer to Restore, pressed at the foot, is left where it is: above the screen.
    ['src/components/iap/Paywall.tsx', "if (pressed.current) answer.current?.scrollIntoView({ block: 'nearest' });", ''],
    // Pro is asked for once and the offer trusts the old layout: what the student's next tap throws away.
    ['src/components/iap/IapProvider.tsx', '  }, [paid, offer, pathname, redraw]);', '  }, [paid, offer, redraw]);'],
    ['src/components/iap/IapProvider.tsx', 'const selling = offer && !paid;', 'const selling = offer;'],
    // The purchases StoreKit holds are asked for at launch only.
    ['src/components/iap/IapProvider.tsx', "    document.addEventListener('visibilitychange', front);\n", ''],
    // The home is not drawn again once the zone is known. NOT the bare refresh
    // itself: whether that is drawn is a matter of chance (2 of 7 lost on a
    // quiet machine, 22 of 24 on a busy one), so the browser cannot be asked
    // to catch it every time. BARE, below, refuses it in the source instead.
    // A cancelled subscription goes on saying "Renews" above the card that says it is cancelled.
    ['src/components/dashboard/CancelSubscriptionCard.tsx', '      setBusy(false);\n      redraw();\n', '      setBusy(false);\n'],
    // Nor does one taken back stop saying "Ends on".
    ['src/components/dashboard/CancelSubscriptionCard.tsx', '    setDone(false);\n    redraw();\n', '    setDone(false);\n'],
    // A later try's "nothing was changed" replaces "could not confirm".
    ['src/components/dashboard/ResumeSubscription.tsx', 'unsure.current = true;', 'unsure.current = false;'],
    ['src/components/dashboard/TimeZoneSync.tsx', '    redraw();\n  }, [redraw]);', '  }, [redraw]);'],
  ],
};
const PLANT = process.env.KF_REDRAW_PLANT || '';
if (PLANT && !PLANTS[PLANT]) throw new Error(`unknown KF_REDRAW_PLANT=${PLANT}`);
const ENGINE = process.env.KF_REDRAW_ENGINE || 'chromium';
const MATRIX = Number(process.env.KF_REDRAW_MATRIX || 0);
const ONLY = (process.env.KF_REDRAW_ONLY || '').split(',').filter(Boolean);
const PORT = Number(process.env.KF_REDRAW_PORT || 3990);
const APP = `http://127.0.0.1:${PORT}`;
const NEXT_PORT = PORT + 1;

const t0 = Date.now();
const since = () => `${((Date.now() - t0) / 1000).toFixed(1)}s`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0;
const failures = [];
function check(name, ok, detail = '') {
  if (ok) pass += 1; else failures.push(name);
  console.log(`  ${ok ? 'OK  ' : 'FAIL'}  ${name}${!ok && detail ? `\n        ${String(detail).slice(0, 600)}` : ''}`);
}

// --- a bare router.refresh() is refused in the source ---------------------------------------
/** The only files that may hold one, and why. Anything else goes through useRedraw(). */
const BARE = {
  'src/lib/use-redraw.ts': 'the one that sees it to the screen',
  'src/lib/subject-delete-client.ts': 'after a replace to the home: drawn 60 times in 60',
  'src/components/materials/SubjectSettings.tsx': 'redraws nothing on its own screen; the next home is asked for afresh',
  'src/components/upload/DropZone.tsx': 'only without onSuccess, which its one real caller passes',
};
const isBare = (text) => /\brouter\s*\??\.\s*refresh\s*\(/.test(text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, ''));
if (!MATRIX) {
  const bare = readdirSync(resolvePath(ROOT, 'src'), { recursive: true }).map((f) => `src/${String(f).replaceAll('\\', '/')}`)
    .filter((f) => /\.tsx?$/.test(f) && isBare(readFileSync(resolvePath(ROOT, f), 'utf8'))).sort();
  check('a bare router.refresh() stands only where it was measured or draws nothing', bare.join() === Object.keys(BARE).sort().join(), `found in: ${bare.join(', ')}`);
  check('  and that check is not blind: it sees one in code, not one in a comment', isBare('if (pro) router.refresh();') && !isBare('/** router.refresh() */ // router.refresh()'));
}

// --- the build ------------------------------------------------------------------------------
const NEXT = resolvePath(ROOT, 'node_modules/next/dist/bin/next');
const clean = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/SUPABASE|ANTHROPIC|INGESTION|VOYAGE|PADDLE|APPLE|VERCEL|TOKEN|SECRET|KEY|PASSWORD/i.test(k)));
// The address is part of the build, so a build serves one port.
const PUBLIC = { ...clean, NEXT_TELEMETRY_DISABLED: '1', NEXT_PUBLIC_SUPABASE_URL: APP, NEXT_PUBLIC_SUPABASE_ANON_KEY: 'redraw-anon-placeholder', NEXT_PUBLIC_SITE_URL: APP };
let restore = () => {};
let app = null;
process.on('exit', () => { restore(); app?.kill(); });
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(130));
function build() {
  if (PLANT) {
    const was = [...new Set(PLANTS[PLANT].map(([file]) => file))].map((file) => [resolvePath(ROOT, file), readFileSync(resolvePath(ROOT, file), 'utf8')]);
    restore = () => { for (const [p, text] of was) writeFileSync(p, text); restore = () => {}; };
    for (const [file, from, to] of PLANTS[PLANT]) {
      const path = resolvePath(ROOT, file);
      const raw = readFileSync(path, 'utf8');
      const text = raw.replaceAll('\r\n', '\n');
      if (text.split(from).length !== 2) throw new Error(`the ${PLANT} plant does not fit ${file}`);
      writeFileSync(path, text.replace(from, () => to).replaceAll('\n', raw.includes('\r\n') ? '\r\n' : '\n'));
    }
    console.log(`PLANT ${PLANT}: ${was.length} files changed for this build`);
  } else if (process.env.KF_REDRAW_BUILT === '1') return Promise.resolve();
  return new Promise((ok, no) => {
    let log = '';
    const p = spawn(process.execPath, [NEXT, 'build'], { cwd: ROOT, env: PUBLIC, stdio: ['ignore', 'pipe', 'pipe'] });
    for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { log += d; });
    p.on('exit', (code) => { restore(); if (code === 0) { console.log(`built (${since()})`); ok(); } else no(new Error(`next build exited ${code}\n${log.slice(-3000)}`)); });
  });
}

// --- the one server: Supabase and Apple from memory, everything else the app -------------------
const worlds = new Map(); // by student id
const strays = [];
/** Views of /pricing that arrived: nothing in them says whose, so they are one list. */
const views = [];
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const token = (id) => `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: id, role: 'authenticated', aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })}.stub`;
const worldOfToken = (h) => { try { return worlds.get(JSON.parse(Buffer.from(h.split('.')[1], 'base64url')).sub); } catch { return undefined; } };
const worldOfCookie = (h) => worlds.get(/kf_proof=([0-9a-f-]{36})/.exec(h ?? '')?.[1]);

function rows(w, table) {
  if (table === 'apple_subscriptions') return w.pro ? [{ user_id: w.id, status: 'active', expires_at: new Date(Date.now() + 864e5 * 30).toISOString() }] : [];
  if (table === 'subscriptions') return w.paddle ? [{ user_id: w.id, paddle_subscription_id: `sub_${w.id}`, status: 'active', current_period_end: w.paddleEnd }] : [];
  return w[table] ?? [];
}
/** The PostgREST these screens use: eq, in, lt, lte, order, limit, count, one object, PATCH. */
function rest(w, req, url, body) {
  const table = url.pathname.slice('/rest/v1/'.length);
  let list = rows(w, table);
  for (const [col, v] of url.searchParams) {
    if (['select', 'order', 'limit', 'offset', 'columns'].includes(col)) continue;
    const [, op, value] = /^(\w+)\.(.*)$/.exec(v) ?? [];
    if (op === 'eq') list = list.filter((r) => String(r[col]) === value);
    else if (op === 'in') list = list.filter((r) => value.slice(1, -1).replaceAll('"', '').split(',').includes(String(r[col])));
    else if (op === 'lt') list = list.filter((r) => String(r[col]) < value);
    else if (op === 'lte') list = list.filter((r) => String(r[col]) <= value);
    else strays.push(`filter ${table} ${col}=${v}`);
  }
  if (req.method === 'PATCH') for (const r of list) Object.assign(r, JSON.parse(body));
  if (req.method === 'POST') {
    const row = { id: randomUUID(), created_at: new Date().toISOString(), icon: null, ...[JSON.parse(body)].flat()[0] };
    (w[table] ??= []).unshift(row);
    list = [row];
  }
  const one = (req.headers.accept ?? '').includes('vnd.pgrst.object');
  if (one && list.length !== 1) return [406, { code: 'PGRST116', message: 'no single row', details: null, hint: null }, {}];
  return [req.method === 'POST' ? 201 : 200, one ? list[0] : list, { 'content-range': `${list.length ? `0-${list.length - 1}` : '*'}/${list.length}` }];
}
/** What the KnowFlowStore plugin answers (ios/App/App/KnowFlowStore.swift). */
function native(w, { method, options }) {
  w.calls.push(method);
  if (method === 'products') return { products: [{ id: options.ids[0], displayPrice: '$9.99' }] };
  if (method === 'purchase') return w.purchase === 'pending' ? { outcome: 'pending' } : { outcome: 'purchased', ...hold(w) };
  if (method === 'restore') return { transactions: w.nothing ? [] : [hold(w)] };
  if (method === 'pending') return { transactions: w.held };
  if (method === 'finish') { w.held = w.held.filter((t) => t.transactionId !== options.transactionId); return { finished: true }; }
  return {};
}
const hold = (w) => { const tx = { jws: 'stub.jws.stub', transactionId: '1' }; w.held = [tx]; return tx; };

/** Run in the app's process before anything else: a request to Paddle comes to this server instead. */
const PADDLE_HERE = `const real = globalThis.fetch; globalThis.fetch = (u, o) => { const s = String(u?.url ?? u); return s.startsWith('https://') && new URL(s).hostname.endsWith('paddle.com') ? real('${APP}/__paddle' + new URL(s).pathname, { method: o?.method, body: o?.body }) : real(u, o); };`;

const PRO_PRICE = 'pri_redraw_stub';
const server = createServer(async (req, res) => {
  const json = (status, body, headers = {}) => { res.writeHead(status, { 'content-type': 'application/json', ...headers }); res.end(req.method === 'HEAD' ? undefined : JSON.stringify(body)); };
  try {
    const url = new URL(req.url, APP);
    const parts = [];
    for await (const d of req) parts.push(d);
    const body = Buffer.concat(parts);
    if (url.pathname === '/auth/v1/user') {
      const w = worldOfToken(req.headers.authorization ?? '');
      return w ? json(200, w.user) : json(401, { code: 401, error_code: 'bad_jwt', msg: 'invalid JWT' });
    }
    if (url.pathname.startsWith('/rest/v1/')) {
      const w = worldOfToken(req.headers.authorization ?? '');
      return w ? json(...rest(w, req, url, body)) : json(200, []);
    }
    // What the app's own Paddle client reads (PADDLE_HERE sends it to this server).
    const sub = /^\/__paddle\/subscriptions\/sub_([0-9a-f-]{36})$/.exec(url.pathname);
    if (sub && (req.method === 'GET' || (req.method === 'PATCH' && String(body) === '{"scheduled_change":null}'))) {
      const p = worlds.get(sub[1]);
      if (!p) return json(404, { error: { code: 'not_found' } });
      if (req.method === 'PATCH') { p.cancelled = false; p.patched += 1; }
      return json(200, { data: { id: `sub_${p.id}`, status: 'active', custom_data: { user_id: p.id }, items: [{ status: 'active', quantity: 1, recurring: true, price: { id: PRO_PRICE, unit_price: { amount: '999', currency_code: 'USD' }, quantity: { minimum: 1, maximum: 1 } }, product: { id: 'pro_stub', name: 'stub' } }], billing_cycle: { interval: 'month', frequency: 1 }, next_billed_at: p.cancelled ? null : p.paddleEnd, scheduled_change: p.cancelled ? { action: 'cancel', effective_at: p.paddleEnd, resume_at: null } : null }, meta: { request_id: 'stub' } });
    }
    if (url.pathname.startsWith('/__paddle')) { strays.push(`Paddle ${req.method} ${url.pathname}`); return json(500, {}); }
    const w = worldOfCookie(req.headers.cookie);
    if (w && req.method !== 'GET') {
      if (url.pathname === '/api/account/subscription/cancel' && req.method === 'POST') { w.cancelled = true; return json(200, { success: true }); }
      if (url.pathname === '/__native') return json(200, native(w, JSON.parse(body)));
      if (url.pathname === '/api/apple/iap/verify') {
        w.verified += 1;
        if (w.verifySlow) await sleep(w.verifySlow);
        if (w.verify === 'down') return json(500, { error: 'write-failed' });
        w.pro = true;
        return json(200, { tier: 'pro', applied: true });
      }
      if (url.pathname === '/api/paddle/checkout' && req.method === 'POST') { w.sold += 1; return json(200, { transactionId: 'txn_stub' }); }
      // The overlay's payment went through: the webhook's row, `webhook` ms later (null: never, in this scenario).
      if (url.pathname === '/__paid') { if (w.webhook !== null) setTimeout(() => { w.paddle = true; }, w.webhook); return json(200, {}); }
      if (url.pathname === '/api/iap/event') { res.writeHead(204); return res.end(); }
      const gone = /^\/api\/(subjects|documents)\/([0-9a-f-]{36})$/.exec(url.pathname);
      if (gone && req.method === 'DELETE') {
        w.documents = w.documents.filter((d) => (gone[1] === 'subjects' ? d.kb_id : d.id) !== gone[2]);
        if (gone[1] === 'subjects') w.knowledge_bases = w.knowledge_bases.filter((k) => k.id !== gone[2]);
        return json(200, { success: true });
      }
    }
    // A screen asked for by the router (not a prefetch): the delay, and the pieces.
    const screen = w && req.headers.rsc && !req.headers['next-router-prefetch'] && url.pathname.includes('/dashboard');
    if (screen) {
      w.asked.push(url.pathname);
      if (w.delay) await sleep(w.delay);
    }
    const up = httpRequest({ host: '127.0.0.1', port: NEXT_PORT, path: req.url, method: req.method, headers: req.headers }, async (r) => {
      if (url.pathname === '/api/offer-seen') w?.told.push([JSON.parse(body).place, r.statusCode]);
      if (url.pathname === '/api/plans-view') views.push({ cookie: !!req.headers.cookie, status: r.statusCode, bytes: body.length });
      res.writeHead(r.statusCode, r.headers);
      if (!screen || !w.pieces) return r.pipe(res);
      for await (const chunk of r) for (let i = 0; i < chunk.length; i += 1400) { res.write(chunk.subarray(i, i + 1400)); await sleep(8); }
      res.end();
    });
    up.on('error', () => res.destroy());
    up.end(body);
  } catch (e) {
    strays.push(`${req.method} ${req.url}: ${e.message}`);
    if (!res.headersSent) json(502, { message: e.message }); else res.end();
  }
});

// --- a student --------------------------------------------------------------------------------
const IOS_APP = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KnowFlowApp/2';
const WEB = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Safari/605.1.15';
let browser;
async function student(shape) {
  const id = randomUUID();
  const kb = randomUUID();
  const now = new Date().toISOString();
  const doc = (n) => ({ id: randomUUID(), kb_id: kb, filename: `File ${n}.pdf`, file_type: 'pdf', status: 'ready', embedding_status: 'ready', chunk_count: 3, summary: null, summary_generated_at: null, pages_total: null, pages_no_text: null, is_sample: false, created_at: now });
  const w = {
    id, kb, pro: false, paddle: false, cancelled: false, patched: 0, paddleEnd: new Date(Date.now() + 864e5 * 20).toISOString(), held: [], told: [], calls: [], asked: [], verified: 0, purchase: 'purchased', verify: 'pro', sold: 0, webhook: 0, delay: 0, pieces: false, ...shape,
    knowledge_bases: [{ id: kb, user_id: id, name: 'Biology', description: '', language: 'both', icon: null, created_at: now }],
    documents: [doc(1), doc(2)],
    study_events: [{ user_id: id, occurred_at: now }],
    user: { id, aud: 'authenticated', role: 'authenticated', email: `s-${id.slice(0, 8)}@verify.invalid`, email_confirmed_at: now, created_at: now, app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: { ai_consent: { version: 2, at: now } }, identities: [] },
  };
  worlds.set(id, w);
  const session = { access_token: token(id), token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'none', user: w.user };
  const ctx = await browser.newContext({ ...(shape.web ? { userAgent: WEB, viewport: { width: 1280, height: 900 } } : { userAgent: IOS_APP, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), locale: 'en', timezoneId: 'Africa/Casablanca' });
  const cookie = (name, value) => ({ name, value, domain: '127.0.0.1', path: '/', sameSite: 'Lax' });
  await ctx.addCookies([cookie('sb-127-auth-token', `base64-${b64(session)}`), cookie('kf_proof', id), ...(shape.noZone ? [] : [cookie('kf_tz', 'Africa/Casablanca')])]);
  await ctx.route((u) => u.hostname !== '127.0.0.1' && /^https?:$/.test(u.protocol), (r) => r.abort());
  if (shape.person) await ctx.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }));
  if (shape.web) await ctx.addInitScript(() => {
    let report = () => {};
    window.PaddleBillingV1 = {
      Environment: { set() {} }, Initialize(o) { report = o.eventCallback; }, Update(o) { report = o.eventCallback; },
      Checkout: { open: () => { fetch('/__paid', { method: 'POST' }).then(() => report({ name: 'checkout.completed' })); } },
    };
  });
  else if (!shape.noStore) await ctx.addInitScript(() => {
    window.Capacitor = {
      isNativePlatform: () => true, getPlatform: () => 'ios', isPluginAvailable: (n) => n === 'KnowFlowStore',
      nativePromise: (plugin, method, options) => fetch('/__native', { method: 'POST', body: JSON.stringify({ method, options }) }).then((r) => r.json()),
    };
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15_000);
  return { w, ctx, page };
}
const HOME = '/en/dashboard';
const SETTINGS = '/en/dashboard/settings';
const open = (s, path = HOME) => s.page.goto(APP + path, { waitUntil: 'networkidle' });
const tab = async (s, path) => { await s.page.click(`nav.kf-tabbar a[href="${path}"]`); await s.page.waitForURL(APP + path); };
const subject = async (s) => { await s.page.click(`[data-kf-home] a[href$="/knowledge/${s.w.kb}"]`); await s.page.waitForSelector('[data-kf-subject-settings]'); };
const paywall = async (s) => { await s.page.click('[data-kf-home-pro-link]'); await s.page.waitForSelector('[data-kf-paywall="ready"]'); };
const press = async (s, what, state) => { await s.page.click(`[data-kf-paywall-${what}]`); await s.page.waitForSelector(`[data-kf-paywall="${state}"]`); if (s.never) await watch(s); };
/** The web: from the Free home, through the offer, to a completed payment (the button goes off). */
const pay = async (s) => {
  await open(s);
  await s.page.click('[data-kf-home] a[href="/en/pricing"]');
  await s.page.waitForURL(`${APP}/en/pricing`);
  await s.page.waitForFunction(() => !!document.querySelector('header a[href="/en/dashboard"]'));
  await s.page.click('button[data-kf-plan-button="pro"]');
  await s.page.waitForFunction(() => !!document.querySelector('[data-kf-already-pro], button[data-kf-plan-button="pro"]:disabled') && !!localStorage.getItem('kf-paid'));
};
/** A Free student's five subjects, and the sixth, refused by the real check-limit route. */
const fill = (s) => { s.w.knowledge_bases = Array.from({ length: 5 }, (_, i) => ({ ...s.w.knowledge_bases[0], id: i ? randomUUID() : s.w.kb, name: `Subject ${i}` })); };
const sixth = async (s) => { await s.page.fill('#kf-new-subject-name', 'Physics'); await s.page.click('[data-kf-kb-action] button'); await s.page.waitForSelector('form .text-danger'); };
const saysPro = (s) => s.page.waitForSelector('[data-kf-already-pro]');
/** The header's Dashboard, then: was a way to buy Pro ever on a dashboard screen? */
const dashboard = async (s) => { if (s.never) await watchWeb(s); await s.page.click('header a[href="/en/dashboard"]'); await s.page.waitForURL(APP + HOME); await s.page.waitForSelector('[data-kf-home]'); };
const WAIT = MATRIX ? 4000 : 8000;
async function drawn(s, fn, arg) {
  const from = Date.now();
  const ok = await s.page.waitForFunction(fn, arg, { timeout: WAIT, polling: 50 }).then(() => true, () => false);
  if (ok) return { ok, ms: Date.now() - from };
  // Why it is not there: React's lanes, and what is.
  const why = await s.page.evaluate(() => {
    const k = Object.keys(document).find((x) => x.startsWith('__reactContainer'));
    const r = k && document[k].stateNode;
    return { at: location.pathname, pending: r?.pendingLanes, suspended: r?.suspendedLanes, pinged: r?.pingedLanes };
  }).catch((e) => String(e));
  return { ok, why: `${JSON.stringify(why)} asked ${s.w.asked.slice(-3)}` };
}
/** From here on, was a Pro offer ever on the screen? One document, so a reload clears the note. */
const watch = (s) => s.page.evaluate(() => {
  window.kfSeen = { offers: 0 };
  const look = () => { if (document.querySelector('[data-kf-home-pro], [data-kf-iap="plan"]')) window.kfSeen.offers += 1; };
  new MutationObserver(look).observe(document.body, { childList: true, subtree: true });
});
/** On the web: a way to buy Pro, or the word "Free" (Settings' label, the home's pill). */
const SELLS = '.kf-clay a[href$="/pricing"], [data-kf-plan-free], .kf-plan-pill';
/** The same on the web, on the dashboard's own screens (/pricing itself sells Pro). */
const watchWeb = (s) => s.page.evaluate((SELLS) => {
  window.kfSeen = { offers: 0, where: [] };
  const look = () => { if (location.pathname.includes('/dashboard') && document.querySelector(SELLS)) { window.kfSeen.offers += 1; if (!window.kfSeen.where.includes(location.pathname)) window.kfSeen.where.push(location.pathname); } };
  new MutationObserver(look).observe(document.documentElement, { childList: true, subtree: true });
}, SELLS);
/** The web's home and layout agree that the student is Pro, and nothing sells it. */
const webPro = (s) => drawn(s, () => !!document.querySelector('[data-kf-home]') && !document.querySelector('.kf-clay a[href$="/pricing"]') && [...document.querySelectorAll('aside span, aside div')].some((e) => e.textContent.trim() === 'PRO'));
/** The layout's word (the sidebar's PRO badge is in the markup at every width). */
const layoutPro = (s) => drawn(s, () => [...document.querySelectorAll('aside span, aside div')].some((e) => e.textContent.trim() === 'PRO'));
/** The home of a student who has paid: the gold plan pill, and no Pro row. */
const homePro = (s) => drawn(s, () => !!document.querySelector('[data-kf-home] [data-kf-iap="status"]') && !document.querySelector('[data-kf-home-pro]'));
const settingsPro = (s) => drawn(s, () => !!document.querySelector('[data-kf-iap-manage]') && !document.querySelector('[data-kf-iap="plan"]'));
const homeWithout = (s) => drawn(s, (id) => !!document.querySelector('[data-kf-home]') && !document.querySelector(`[data-kf-home] a[href$="/knowledge/${id}"]`), s.w.kb);
const homeNames = (s, name) => drawn(s, ([id, n]) => !!document.querySelector(`[data-kf-home] a[href$="/knowledge/${id}"]`)?.textContent.includes(n), [s.w.kb, name]);
const remove = async (s) => { await s.page.click('[data-kf-subject-settings]'); await s.page.click('[data-kf-subject-delete-open]'); await s.page.click('[data-kf-subject-delete-confirm]'); };

const SCENARIOS = {
  'buy-stay': ['a purchase, the student stays on the paywall: the app knows they are Pro', async (s) => { await open(s); await paywall(s); await press(s, 'buy', 'success'); return layoutPro(s); }],
  'buy-home': ['a purchase, then Home at once: no Free anywhere', async (s) => { await open(s); await paywall(s); await press(s, 'buy', 'success'); await tab(s, HOME); return homePro(s); }],
  'buy-back': ['a purchase, then back: no Free anywhere', async (s) => { await open(s); await paywall(s); await press(s, 'buy', 'success'); await s.page.goBack(); return homePro(s); }],
  'buy-settings': ['a purchase, then Settings at once: the App Store card, no offer', async (s) => { await open(s); await paywall(s); await press(s, 'buy', 'success'); await tab(s, SETTINGS); return settingsPro(s); }],
  'buy-verifying': ['the student taps Home while the purchase is still being verified: Pro when it is', async (s) => { await open(s); await paywall(s); await press(s, 'buy', 'purchasing'); await tab(s, HOME); return homePro(s); }, { verifySlow: 1500 }],
  'restore-stay': ['a restore: the app knows they are Pro', async (s) => { await open(s); await paywall(s); await press(s, 'restore', 'success'); return layoutPro(s); }],
  'restore-home': ['a restore, then Home at once: no Free anywhere', async (s) => { await open(s); await paywall(s); await press(s, 'restore', 'success'); await tab(s, HOME); return homePro(s); }],
  'launch': ['an unverified purchase settles at the next launch: the home under the student turns Pro', async (s) => { hold(s.w); await open(s); return homePro(s); }],
  'launch-leave': ['the same, the student taps Settings while the home is being drawn again', async (s) => { hold(s.w); await s.page.goto(APP + HOME, { waitUntil: 'commit' }); for (let i = 0; i < 500 && !s.w.verified; i += 1) await sleep(10); await tab(s, SETTINGS); return settingsPro(s); }],
  // Measured, not in the proof and not fixed: nothing tells the page of an approval while it stays in front; the next return to the app does.
  'approved-warm': ['a pending purchase is approved while the app stays open, the student goes Home', async (s) => { s.w.purchase = 'pending'; await open(s); await paywall(s); await press(s, 'buy', 'pending'); hold(s.w); await tab(s, HOME); return homePro(s); }],
  'approved-front': ['a pending purchase is approved while the app is in the background: Pro when it comes back', async (s) => { s.w.purchase = 'pending'; await open(s); await paywall(s); await press(s, 'buy', 'pending'); await tab(s, HOME); await sleep(800); hold(s.w); await front(s); return homePro(s); }],
  'unverified-front': ['a purchase the server could not verify, verified when the app comes back', async (s) => { s.w.verify = 'down'; await open(s); await paywall(s); await press(s, 'buy', 'verify-failed'); await tab(s, HOME); await sleep(800); s.w.verify = 'pro'; await front(s); return homePro(s); }],
  'delete': ['a subject is deleted: the home is without it', async (s) => { await open(s); await subject(s); await remove(s); await s.page.waitForURL(APP + HOME); return homeWithout(s); }],
  'cancel': ['a Paddle subscription is cancelled in Settings: the plan card says when it ends, not that it renews', async (s) => { await open(s, SETTINGS); await s.page.waitForSelector('[data-kf-plan-date="renews"]'); await s.page.click('[data-kf-cancel-card] button'); await s.page.locator('[data-kf-cancel-card] button').first().click(); return drawn(s, () => !!document.querySelector('[data-kf-plan-date="ends"]') && !document.querySelector('[data-kf-plan-date="renews"]') && document.querySelector('[data-kf-cancel-card]')?.getAttribute('data-kf-cancel-card') === 'scheduled'); }, { paddle: true }],
  'resume': ['a cancellation is taken back on the web: the plan card says it renews, and it can be cancelled again', async (s) => { await open(s, SETTINGS); await s.page.waitForSelector('[data-kf-plan-date="ends"]'); await takeBack(s); return renewing(s); }, { web: true, paddle: true, cancelled: true }],
  'cancel-resume': ['cancelled and taken back in one visit: the same', async (s) => { await open(s, SETTINGS); await s.page.click('[data-kf-cancel-card="open"] button'); await s.page.locator('[data-kf-cancel-card] button').first().click(); const offer = await drawn(s, () => !!document.querySelector('[data-kf-resume="offer"]')); if (!offer.ok) return offer; await takeBack(s); return renewing(s); }, { web: true, paddle: true }],
  // Here the route's two answers are given by hand: a lost one, then a refusal.
  'resume-unsure': ['a try whose answer was lost, then one refused: still "could not confirm", never "nothing was changed"', async (s) => {
    let n = 0;
    await s.ctx.route('**/api/account/subscription/resume', (r) => ((n += 1) === 1 ? r.abort() : r.fulfill({ status: 409, contentType: 'application/json', body: '{"error":"ResumeRefused","reference":"KF-00000002"}' })));
    await open(s, SETTINGS); await takeBack(s);
    const first = await drawn(s, () => /could not confirm/.test(document.querySelector('[data-kf-resume] [role="alert"]')?.textContent ?? ''));
    if (!first.ok) return first;
    await s.page.locator('[data-kf-resume="confirm"] button').first().click();
    return drawn(s, () => { const t = document.querySelector('[data-kf-resume] [role="alert"]')?.textContent ?? ''; return t.includes('KF-00000002') && /could not confirm/.test(t); });
  }, { web: true, paddle: true, cancelled: true }],
  // THE WEB. `kf-paid` is this browser's note of a payment; the plan itself is only ever the server's answer.
  'pay-home': ['a payment on the web, Dashboard at once, before the webhook: no offer, then Pro', async (s) => { await pay(s); await dashboard(s); return webPro(s); }, { web: true, webhook: 1500 }],
  'pay-pro-home': ['a payment on the web, the page says Pro is active, Dashboard at once: Pro', async (s) => { await pay(s); await saysPro(s); await dashboard(s); return webPro(s); }, { web: true }],
  'pay-limit': ['a payment on the web, then the subject limit while the webhook is late: refused, and Pro is not sold under it', async (s) => {
    fill(s); await pay(s); await dashboard(s);
    await s.page.click('[data-kf-home] a[href="/en/dashboard/knowledge/new"]');
    await sixth(s);
    return drawn(s, (SELLS) => !document.querySelector(SELLS), SELLS);
  }, { web: true, webhook: null }],
  // The same limit with no payment: the offer IS there, so the one above is not green because nothing is ever drawn.
  'free-limit': ['a Free student on the web meets the subject limit: the offer is there', async (s) => {
    fill(s); await open(s, '/en/dashboard/knowledge/new');
    await sixth(s);
    return drawn(s, () => !!document.querySelector('[data-kf-web-offer]') && !!document.querySelector('.kf-clay a[href="/en/pricing"]'));
  }, { web: true }],
  'pay-settings': ['a payment on the web, then Settings while the webhook is late: no plan for sale', async (s) => {
    await pay(s); await dashboard(s);
    await s.page.click(`aside a[href="${SETTINGS}"]`);
    await s.page.waitForSelector('[data-kf-account-email]');
    return drawn(s, (SELLS) => !document.querySelector(SELLS), SELLS);
  }, { web: true, webhook: null }],
  // Measured: Pro that began somewhere else (the App Store, another device) while this tab was open.
  'elsewhere-home': ['Pro began elsewhere, /pricing says so, Dashboard at once: Pro', async (s) => { await open(s); s.w.paddle = true; await s.page.click('[data-kf-home] a[href="/en/pricing"]'); await saysPro(s); await s.page.waitForFunction(() => !!document.querySelector('header a[href="/en/dashboard"]')); await dashboard(s); return webPro(s); }, { web: true }],
  'zone': ['the first home, opened: the streak is counted once the zone is known', async (s) => { await open(s); return drawn(s, () => document.querySelector('[data-kf-streak]')?.getAttribute('data-kf-streak') === 'lit'); }, { noZone: true }],
  'zone-soft': ['the first home, reached inside the app: the same', async (s) => { await open(s, SETTINGS); await tab(s, HOME); return drawn(s, () => document.querySelector('[data-kf-streak]')?.getAttribute('data-kf-streak') === 'lit'); }, { noZone: true }],
  'rename-home': ['a subject is renamed, then Home: the new name', async (s) => { await open(s); await subject(s); await rename(s); await tab(s, HOME); return homeNames(s, 'Chemistry'); }],
  'rename-back': ['a subject is renamed, then back: the new name', async (s) => { await open(s); await subject(s); await rename(s); await s.page.goBack(); return homeNames(s, 'Chemistry'); }],
  'rename-later': ['a subject is renamed, then back after two seconds: the new name', async (s) => { await open(s); await subject(s); await rename(s); await sleep(2000); await s.page.goBack(); return homeNames(s, 'Chemistry'); }],
  'file-home': ['a file is deleted, then Home: the new count', async (s) => { await open(s); await subject(s); await dropFile(s); await tab(s, HOME); return homeNames(s, '0 of 1'); }],
  'file-back': ['a file is deleted, then back: the new count', async (s) => { await open(s); await subject(s); await dropFile(s); await s.page.goBack(); return homeNames(s, '0 of 1'); }],
  // Restore is at the foot of the page and its answer in the card above: on a small screen the student must see it.
  'restore-none': ['Restore, pressed at the foot of the paywall on a small phone on its side, finds nothing: its answer is on the screen, uncovered', async (s) => {
    await s.page.setViewportSize({ width: 360, height: 320 });
    await open(s); await paywall(s);
    await s.page.locator('[data-kf-paywall-restore]').scrollIntoViewIfNeeded();
    await press(s, 'restore', 'restore-none');
    await sleep(600);
    return drawn(s, () => { const m = document.querySelector('[data-kf-paywall-message="restore-none"]'); const r = m.getBoundingClientRect(); return [r.top + 2, r.bottom - 2].every((y) => m.contains(document.elementFromPoint(r.left + r.width / 2, y))); });
  }, { nothing: true }],
  // An offer is noted when it is seen (`s.w.told`: what the real route was asked, and its answer).
  'seen-home': ['a Free student looks at the home on the web: the offer is noted once, and answered 204', async (s) => {
    await open(s); await sleep(2500);
    await s.page.click(`aside a[href="${SETTINGS}"]`); await s.page.waitForSelector('[data-kf-plan-action]'); await sleep(2000);
    await s.page.click(`aside a[href="${HOME}"]`); await s.page.waitForSelector('[data-kf-home]'); await sleep(2000);
    return { ok: JSON.stringify(s.w.told) === '[["home",204],["settings",204]]', why: JSON.stringify(s.w.told) };
  }, { web: true, person: true }],
  'seen-fold': ['in the app the offer is below the fold: noted only once the student scrolls to it', async (s) => {
    await s.page.setViewportSize({ width: 390, height: 480 });
    await open(s); await sleep(2500);
    const before = s.w.told.length;
    await s.page.evaluate(() => document.querySelector('[data-kf-home-pro-link]').scrollIntoView({ block: 'center' }));
    await sleep(2500);
    return { ok: before === 0 && JSON.stringify(s.w.told) === '[["home",204]]', why: `${before} before; ${JSON.stringify(s.w.told)}` };
  }, { person: true }],
  'seen-hidden': ['an app with no store: the offer is in the markup and not on the screen, and nothing is noted', async (s) => {
    await open(s); await s.page.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await sleep(2500);
    return { ok: s.w.told.length === 0, why: JSON.stringify(s.w.told) };
  }, { person: true, noStore: true }],
  // The cookie is asked about in Chromium alone: Playwright's WebKit on Windows sends one with every `credentials: 'omit'`,
  // on a bare page too. The route reads none (verify-funnel.mjs, E).
  'seen-pricing': ['a Free student reads /pricing: one view that names nobody, and the offer noted with the account', async (s) => {
    await open(s, '/en/pricing');
    await s.page.locator('button[data-kf-plan-button="pro"]').scrollIntoViewIfNeeded(); await sleep(3000);
    return { ok: JSON.stringify(s.w.told) === '[["pricing",204]]' && views.length === 1 && views[0].status === 204 && views[0].bytes === 0 && (process.env.KF_REDRAW_ENGINE === 'webkit' || !views[0].cookie), why: JSON.stringify([s.w.told, views]) };
  }, { web: true, person: true }],
};
const takeBack = async (s) => { await s.page.click('[data-kf-resume="offer"] button'); await s.page.waitForFunction(() => document.activeElement?.hasAttribute('data-kf-resume-prompt')); await s.page.locator('[data-kf-resume="confirm"] button').first().click(); };
const renewing = (s) => drawn(s, () => !!document.querySelector('[data-kf-plan-date="renews"]') && !document.querySelector('[data-kf-plan-date="ends"], [data-kf-resume]') && !!document.activeElement?.matches('[data-kf-cancel-card="open"] [data-kf-sub-note="resumed"]')).then((r) => (r.ok && s.w.patched !== 1 ? { ok: false, why: `Paddle was asked ${s.w.patched} times` } : r));
/** iOS brings the app back to the front: the page is visible again. */
const front = (s) => s.page.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); });
const rename = async (s) => { await s.page.click('[data-kf-subject-settings]'); await s.page.fill('[data-kf-subject-name]', 'Chemistry'); await s.page.click('[data-kf-subject-save]'); await s.page.waitForSelector('[data-kf-subject-sheet]', { state: 'detached' }); };
const dropFile = async (s) => { const cell = s.page.locator('[data-kf-action="delete"]').first(); await cell.locator('button').first().click(); await cell.locator('button').first().click(); await s.page.waitForFunction(() => document.querySelectorAll('[data-kf-material]').length === 1); };

const SHAPES = { '0 ms': { delay: 0 }, '40 ms': { delay: 40 }, '150 ms': { delay: 150 }, '400 ms': { delay: 400 }, pieces: { delay: 40, pieces: true } };
async function once(key, shape, never) {
  const [, fn, extra] = SCENARIOS[key];
  const s = await student({ ...SHAPES[shape], ...extra });
  let loads = 0;
  const paths = [];
  s.page.on('request', (r) => { if (r.isNavigationRequest() && r.frame() === s.page.mainFrame()) loads += 1; });
  s.page.on('framenavigated', (f) => { if (f === s.page.mainFrame() && paths.at(-1) !== f.url()) paths.push(f.url()); });
  s.never = never;
  try {
    const r = await fn(s);
    if (MATRIX) return r;
    await sleep(1500); // a redraw that never settles would go on asking
    return { ...r, loads, asked: s.w.asked.length, taps: paths.length, seen: never ? await s.page.evaluate(() => window.kfSeen) : null };
  } catch (e) { return { ok: false, broke: true, why: `DID NOT RUN: ${e.message.split('\n').slice(0, 3).join(' | ')}` }; } finally { await s.ctx.close(); }
}
async function pool(jobs, width) {
  const out = [];
  let next = 0;
  await Promise.all(Array.from({ length: width }, async () => { while (next < jobs.length) { const i = next++; out[i] = await jobs[i](); } }));
  return out;
}

// --- the run -----------------------------------------------------------------------------------
await build();
await new Promise((ok) => server.listen(PORT, '127.0.0.1', ok));
let appLog = '';
app = spawn(process.execPath, [NEXT, 'start', '-p', String(NEXT_PORT), '-H', '127.0.0.1'], { cwd: ROOT, env: { ...PUBLIC, PADDLE_PRO_PRICE_ID: PRO_PRICE, NODE_OPTIONS: `--import=data:text/javascript,${encodeURIComponent(PADDLE_HERE)}` }, stdio: ['ignore', 'pipe', 'pipe'] });
for (const s of [app.stdout, app.stderr]) s.on('data', (d) => { appLog += d; });
for (let i = 0; ; i += 1) {
  if (await fetch(`${APP}/en/login`, { signal: AbortSignal.timeout(3000) }).then((r) => r.status === 200, () => false)) break;
  if (i > 120) throw new Error(`the app did not start\n${appLog}`);
  await sleep(300);
}
const pw = await import(process.env.PW_DIR ? pathToFileURL(join(process.env.PW_DIR, 'node_modules', 'playwright', 'index.mjs')).href : 'playwright');
browser = await pw[ENGINE].launch();
console.log(`the app and ${ENGINE} are up (${since()})`);
const keys = Object.keys(SCENARIOS).filter((k) => !ONLY.length || ONLY.includes(k));

if (MATRIX) {
  for (const key of keys) {
    const cells = [];
    const jobs = Object.keys(SHAPES).flatMap((shape) => Array.from({ length: MATRIX }, () => async () => { const r = await once(key, shape); cells.push([shape, r]); }));
    await pool(jobs, 5);
    const line = Object.keys(SHAPES).map((shape) => { const r = cells.filter(([x]) => x === shape).map(([, y]) => y); return `${shape} ${r.filter((x) => x.ok).length}/${r.length}`; }).join('  ');
    const ms = cells.filter(([, r]) => r.ok).map(([, r]) => r.ms);
    console.log(`${ENGINE} ${key.padEnd(14)} ${line}  drawn in ${ms.length ? `${Math.min(...ms)}-${Math.max(...ms)} ms` : '-'}`);
    const bad = cells.find(([, r]) => r.broke) ?? cells.find(([, r]) => !r.ok);
    if (bad) console.log(`    e.g. ${bad[0]}: ${bad[1].why}`);
  }
}
else {
  // [scenario, shape, the watcher's bar: no offer at any moment after the server said Pro]
  const PROOF = [
    ['buy-stay', '40 ms'], ['buy-home', '40 ms', true], ['buy-home', '400 ms', true], ['buy-home', 'pieces', true], ['buy-settings', '400 ms', true],
    ['buy-back', '400 ms'], ['buy-verifying', '400 ms'], ['restore-home', '400 ms', true], ['launch', '400 ms'],
    ['approved-front', '400 ms'], ['unverified-front', '40 ms'], ['delete', '400 ms'], ['delete', 'pieces'], ['cancel', '40 ms'], ['cancel', '400 ms'], ['cancel', 'pieces'],
    ['resume', '40 ms'], ['resume', '400 ms'], ['resume', 'pieces'], ['cancel-resume', '40 ms'], ['resume-unsure', '40 ms'],
    ['pay-home', '40 ms', true], ['pay-home', '400 ms', true], ['pay-home', 'pieces', true], ['pay-pro-home', '40 ms', true], ['pay-pro-home', '400 ms', true], ['pay-pro-home', 'pieces', true],
    ['pay-limit', '40 ms', true], ['pay-settings', '40 ms', true], ['free-limit', '40 ms'], ['elsewhere-home', '400 ms', true],
    ['zone', '400 ms'], ['zone-soft', '40 ms'], ['zone-soft', '400 ms'], ['rename-home', '400 ms'],
    ['restore-none', '40 ms'], ['seen-home', '40 ms'], ['seen-fold', '40 ms'], ['seen-hidden', '40 ms'], ['seen-pricing', '40 ms'],
  ].filter(([k]) => keys.includes(k));
  const done = await pool(PROOF.map(([key, shape, never]) => () => once(key, shape, never)), 4);
  PROOF.forEach(([key, shape, never], i) => {
    const r = done[i];
    check(`${SCENARIOS[key][0]} (${key}, ${shape})`, r.ok, r.why);
    if (never) check(`  and no offer to buy Pro was on the screen at any moment after it (${key}, ${shape})`, r.seen?.offers === 0, JSON.stringify(r.seen));
    if (r.ok) check(`  in the same document, asked for a bounded number of times (${key}, ${shape})`, r.loads === 1 && r.asked <= r.taps + 3, `loads ${r.loads}, screens asked for ${r.asked}, address changes ${r.taps}`);
  });
  if (!ONLY.length) check('no other scenario was taken for a reader of /pricing', views.length === 1, JSON.stringify(views));
  check('every read was one this proof knows', strays.length === 0, strays.join(' ; '));
}

await browser.close();
server.closeAllConnections();
server.close();
if (strays.length) console.log(`strays: ${[...new Set(strays)].slice(0, 5).join(' ; ')}`);
console.log(`\n${pass} passed, ${failures.length} failed (${since()})${PLANT ? `  PLANT=${PLANT}` : ''}`);
process.exit(failures.length ? 1 : 0);
