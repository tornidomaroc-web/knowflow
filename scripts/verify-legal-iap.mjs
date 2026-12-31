/**
 * /privacy AND /refund FROM BUILD 9 (item 4j, store step 2): the proof.
 *
 * Build 9 sells KnowFlow Pro through the App Store, so four sentences on the
 * two pages became false: "Nothing is paid inside this app", deletion
 * "immediately cancels any active subscription" / "stops any recurring
 * payment the account has", "Nothing is sold or charged inside this app", and
 * Paddle as "the merchant of record for every purchase". This holds the
 * corrected pages to #357's placement rule:
 *
 *   1. THE WEB (the pages App Store Connect links), en and ar: none of the
 *      false sentences; Paddle named for purchases on this website only;
 *      the App Store copy present, plain (no data-kf-iap): Apple's App Store
 *      as the processor of an App Store purchase, deletion does NOT cancel an
 *      App Store subscription (cancel it in the Apple Account settings),
 *      refunds by Apple at Apple's refund address, cancelling in the Apple
 *      Account settings; the web's Paddle refund and cancel wording kept.
 *   2. THE APP STORE PIECES, each side read for what it is: the web's as its
 *      page draws them, the app's as the real AppStoreOnly draws them from the
 *      twin's own page in the shell that sells. None types a price. The app's
 *      name no other way to pay, with no exception (3.1.1: no Paddle, web,
 *      website, browser, pricing, checkout or tryknowflow).
 *   3. BUILD 8 AND ANDROID NEVER SEE PURCHASE WORDS (the forced check). The
 *      twins' server markup (one page for build 8, build 9 before mount, and
 *      the Android shell) holds no App Store piece, none of the false
 *      sentences, and no sentence about paying, refunds or cancelling that
 *      names the web; it is clean under the shell-1 and the shell-2 wording
 *      rule (scripts/lib/app-wording.mjs), in both locales.
 *   4. THE GATE. AppStoreOnly decides with appStoreTermsMode (#357's pure
 *      gate, unchanged): plain on the web, marked in the app only where the
 *      KnowFlowStore plugin answers, nothing otherwise. Every piece drawn
 *      marked passes the shell-2 rule and fails shell 1's; drawn UNMARKED in
 *      the twin it fails both, which is why none is in the twin's markup.
 *
 *   5. THE APPROVED EVENTS SENTENCE (owner, 2026-12-20). The privacy-events
 *      piece the web draws, en and ar, is byte for byte the text recorded in
 *      docs/copy-drafts/pro_entry.md (marked approved), and its comment in
 *      the page carries no DRAFT mark.
 *
 *   6. THE APPROVED CONSENT EVENTS SENTENCE (owner, 2026-12-20, #397). The
 *      data-kf-privacy-consent-events paragraph, en and ar, web and app twin,
 *      is byte for byte the text recorded in docs/copy-drafts/ai_consent_events.md
 *      (marked approved), and its comment in the page carries no DRAFT mark.
 *
 *   7. THE APPROVED FUNNEL SENTENCES (owner, 2026-12-31, #435), held by the md5
 *      the owner's approval named and by the record,
 *      docs/copy-drafts/funnel_records.md. The first, where an account was
 *      made, is a plain paragraph everywhere. The second, the offers shown, is
 *      the privacy-offers piece right after it: on the web, and in no shell
 *      whose KnowFlowStore plugin does not answer. It has two versions: the
 *      web's says that the website's pricing page is counted; the app's names
 *      neither. Neither side's words are in what the other is SENT, drawn or
 *      not: every string the page hands the browser is read, not only the
 *      markup.
 *
 * `--plants` runs the proof once per planted fault of section 7 (the source
 * changed as it is loaded, scripts/lib/plant.mjs); each must be caught by its
 * own finding.
 * PLANTED RUN: KF_LEGAL_PLANT=1 puts the App Store pieces, unmarked, into
 * both twins' markup; the proof must then FAIL (typecheck.yml).
 * KF_LEGAL_PLANT_DRAFT=1 puts #395's DRAFT comment back (in the source the
 * proof reads, not on disk); the proof must then FAIL on section 5's check.
 * KF_LEGAL_PLANT_DRAFT_CONSENT=1 puts #397's DRAFT comment back the same way;
 * the proof must then FAIL on section 6's DRAFT check alone.
 *
 * Tier 0: no network, no credential, no app.
 * Usage: node --experimental-strip-types scripts/verify-legal-iap.mjs
 */
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, resolve as resolvePath } from 'node:path';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { installTsxHooks } from './lib/tsx-hooks.mjs';
import { installPlant, runPlants } from './lib/plant.mjs';
import { kfPurchaseHtml, purchaseViolation, kfWording } from './lib/app-wording.mjs';

const PAGE = 'src/app/[locale]/(site)/privacy/page.tsx';
const TWIN = 'src/app/[locale]/native/(site)/privacy/page.tsx';
const OFFERS_OPEN = '<AppStoreOnly as="p" mark="privacy-offers" className="mb-6">';
const PLANTS = {
  'platform-text': { file: PAGE, from: 'or in an app, and which app.</p>', to: 'or in an app, and which app</p>', want: 'signup-platform en web: byte for byte' },
  'offers-text': { file: PAGE, from: 'that count does not say who opened it.', to: 'that count does not say who opened it,', want: 'privacy-offers en web: byte for byte' },
  'offers-app-text': { file: PAGE, from: 'the day, and where you saw it.', to: 'the day, and where you saw it,', want: 'privacy-offers en app: byte for byte' },
  // The web's words in the shell that sells: the twin does not say that a shell asks. Then sent there and never drawn.
  'web-text-in-app': { file: TWIN, from: "platform: 'native' as const", to: "platform: 'web' as const", want: 'privacy-offers en app: names no other way to pay (3.1.1)' },
  'web-text-sent': { file: PAGE, from: OFFERS_OPEN, to: '<PlatformText web="On the website, we also count how often the pricing page is opened each day" app="" />' + OFFERS_OPEN, want: "privacy-offers en: the web's words are in nothing a shell is sent" },
  'app-text-on-web': { file: PAGE, from: 'purchaseLinksAllowed(platform)\n', to: 'false\n', want: "privacy-offers en: the app's words are in nothing the web is sent" },
  'platform-web-only': { file: PAGE, from: '<p className="mb-6" data-kf-privacy-signup-platform="">We record with your account whether you made it on the website or in an app, and which app.</p>', to: '<PlatformText web={<p className="mb-6" data-kf-privacy-signup-platform="">We record with your account whether you made it on the website or in an app, and which app.</p>} app="" />', want: 'signup-platform en native: drawn once' },
  'offers-everywhere': { file: PAGE, from: OFFERS_OPEN, to: '{["When an offer of KnowFlow Pro is on your screen, we record with your account which offer it was, the day, and whether it was on the website or in an app."]}' + OFFERS_OPEN, want: 'privacy-offers en: nothing of it in the markup every shell is sent' },
  'gate-open': { file: 'src/components/legal/AppStoreOnly.tsx', from: "storeBridge() !== null) === 'marked'", to: "true) === 'marked'", want: "AppStoreOnly decides with #357's" },
  'android-answers': { file: 'src/lib/iap/bridge.ts', from: "  if (C.getPlatform && C.getPlatform() !== 'ios') return null;\n", to: '', want: 'the Android shell, whatever it claims: privacy-offers is not drawn' },
  'no-plugin-answers': { file: 'src/lib/iap/bridge.ts', from: '!C.isPluginAvailable?.(IAP_PLUGIN) || ', to: '', want: 'an iPhone app with no store plugin: privacy-offers is not drawn' },
  'gate-widened': { file: 'src/components/legal/AppStoreOnly.tsx', from: "=== 'marked') setInApp(true);", to: "=== 'marked' || !web) setInApp(true);", want: 'the Android shell: privacy-offers is not drawn' },
  'drawn-at-once': { file: 'src/components/legal/AppStoreOnly.tsx', from: 'useState(false)', to: 'useState(true)', want: 'privacy-offers en: nothing of it in the markup every shell is sent' },
  'draft-left': { file: PAGE, from: 'All approved by the owner 2026-12-31:', to: 'DRAFT, awaiting the owner:', want: 'the funnel sentences\' comment carries no DRAFT mark' },
};
if (process.argv.includes('--plants')) runPlants(process.argv[1], 'KF_LEGAL_PLANT_FUNNEL', PLANTS, / passed, \d+ failed/);

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
const failures = [];
let passed = 0;
const check = (ok, msg) => {
  if (ok) { passed += 1; console.log(`  OK    ${msg}`); } else { failures.push(msg); console.log(`  FAIL  ${msg}`); }
};
const load = (p) => import(pathToFileURL(resolvePath(ROOT, p)).href);
const PLANT = process.env.KF_LEGAL_PLANT === '1';
const PLANT_DRAFT = process.env.KF_LEGAL_PLANT_DRAFT === '1';
const PLANT_DRAFT_CONSENT = process.env.KF_LEGAL_PLANT_DRAFT_CONSENT === '1';

installTsxHooks(ROOT, {
  '@/lib/supabase/client': 'export function createClient(){ throw new Error("no Supabase in a proof"); }',
  '@/lib/supabase/server': 'export async function createClient(){ throw new Error("no Supabase in a proof"); }',
});
const read = installPlant(ROOT, PLANTS, process.env.KF_LEGAL_PLANT_FUNNEL);

const React = (await import('react')).default;
const { renderToStaticMarkup } = await import('react-dom/server');
const h = React.createElement;
const { PlatformProvider } = await load('src/components/platform/PlatformProvider.tsx');
const terms = await load('src/lib/iap/terms.ts');
const AST = await load('src/components/legal/AppStoreTerms.tsx');
const PAGES = {
  privacy: (await load('src/app/[locale]/(site)/privacy/page.tsx')).default,
  refund: (await load('src/app/[locale]/(site)/refund/page.tsx')).default,
};
const TWINS = {
  privacy: (await load(TWIN)).default,
  refund: (await load('src/app/[locale]/native/(site)/refund/page.tsx')).default,
};
const { PlatformText } = await load('src/components/platform/PlatformText.tsx');
const { AppStoreOnly } = await load('src/components/legal/AppStoreOnly.tsx');
const { IAP_PLUGIN } = await load('src/lib/iap/bridge.ts');

const under = (platform, el) => renderToStaticMarkup(h(PlatformProvider, { platform }, el));
/** A page as its server hands it on: every server component answered, the client components left with all they are given. */
const CLIENT = [AppStoreOnly, PlatformText];
async function answered(node) {
  if (Array.isArray(node)) return Promise.all(node.map(answered));
  if (!node || typeof node !== 'object') return node;
  if (!node.props) return node;
  if (typeof node.type === 'function' && !CLIENT.includes(node.type)) return answered(await node.type(node.props));
  const props = {};
  for (const [k, v] of Object.entries(node.props)) props[k] = await answered(v);
  const { children, ...rest } = props;
  return React.cloneElement(node, rest, ...(Array.isArray(children) ? children : children === undefined ? [] : [children]));
}
const treeOf = (Page, locale) => answered(h(Page, { params: Promise.resolve({ locale }) }));
/** The twin's server markup: what build 8, build 9 before mount and the Android shell all get. */
const twinHtml = async (page, locale) => under('native', await treeOf(TWINS[page], locale));
/** Every element of a tree, props that hold elements included, and every string in it: all of it is sent, drawn or not. */
function eachNode(node, onElement, onString, into = (el) => el.props) {
  if (typeof node === 'string') onString(node);
  else if (Array.isArray(node)) node.forEach((n) => eachNode(n, onElement, onString, into));
  else if (node && typeof node === 'object') {
    if (node.props) { onElement(node); eachNode(into(node), onElement, onString, into); } else Object.values(node).forEach((n) => eachNode(n, onElement, onString, into));
  }
}
const sentOf = (tree) => { const out = []; eachNode(tree, () => {}, (s) => out.push(s)); return out.join('\n'); };
// The real AppStoreOnly, MOUNTED: React's own hooks, answered here, so its effect runs and its state is drawn again
// (renderToStaticMarkup runs no effect).
const internals = React.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;
const mounted = (platform, props) => {
  const state = [];
  let effects = [];
  const draw = () => {
    let n = 0;
    effects = [];
    const before = internals.H;
    internals.H = {
      useContext: () => platform,
      useState: (first) => { const i = n++; if (!(i in state)) state[i] = first; return [state[i], (v) => { state[i] = v; }]; },
      useEffect: (run) => { effects.push(run); },
    };
    try { return AppStoreOnly(props); } finally { internals.H = before; }
  };
  const first = draw();
  effects.forEach((run) => run());
  return { first, then: draw() };
};
const shell = (platform, plugins) => ({ isNativePlatform: () => true, getPlatform: () => platform, isPluginAvailable: (n) => plugins.includes(n), nativePromise: async () => ({}) });
/** The twin's pieces as the iPhone app that sells draws them, in order. */
async function appPieces(page, locale) {
  const given = [];
  // Of a PlatformText the app draws the app's half alone.
  const look = (node) => eachNode(node, (el) => { if (el.type === AppStoreOnly) given.push(el.props); }, () => {}, (el) => (el.type === PlatformText ? el.props.app : el.props));
  look(await treeOf(TWINS[page], locale));
  globalThis.Capacitor = shell('ios', [IAP_PLUGIN]);
  try { return given.flatMap((props) => piecesOf(under('native', mounted('native', props).then))); } finally { delete globalThis.Capacitor; }
}
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
/** Every App Store piece in the markup, by its mark, with its whole element. */
const piecesOf = (html) => {
  const out = [];
  for (const m of html.matchAll(/<(li|p|span|div)\b[^>]*\sdata-kf-app-store-legal="([^"]+)"[^>]*>/g)) {
    const tag = m[1];
    const re = new RegExp(`<(/?)${tag}(?=[\\s>/])[^>]*>`, 'g');
    re.lastIndex = m.index + m[0].length;
    let depth = 1; let end = html.length;
    for (let t = re.exec(html); t; t = re.exec(html)) { depth += t[1] ? -1 : 1; if (depth === 0) { end = t.index + t[0].length; break; } }
    out.push({ mark: m[2], open: m[0], html: html.slice(m.index, end) });
  }
  return out;
};
const sentences = (t) => t.split(/(?<=[.!?:])\s+/);

/** The four sentences build 9 made false, and the one #357 already removed from /terms. */
const FALSE = [
  ['nothing is paid in the app', /Nothing is paid inside this app/i],
  ['nothing is sold in the app', /Nothing is sold/i],
  ['nothing to refund', /nothing to refund/i],
  ['deletion cancels any subscription', /cancels any active subscription/i],
  ['deletion stops any recurring payment the account has', /stops any recurring payment the account has/i],
  ['Paddle for every purchase', /merchant of record for every purchase/i],
  ['Paddle processes any payment', /processes any payment made for a KnowFlow account/i],
];
const WEB_WAY = /paddle|pricing|website|\bweb\b|browser|checkout|tryknowflow/i;
const EXPECTED_MARKS = { privacy: ['privacy-offers', 'privacy-events', 'privacy-processor', 'privacy-delete'], refund: ['refund'] };

const PIECE_CLAUSES = {
  // Commercial gap, step 2: the paywall's events (public.iap_events).
  'privacy-events': [
    ['what is recorded', /records with your account that you opened it and from which screen/],
    ['the outcome and the App Store error', /completed, cancelled, or failed, with the error the App Store reported/],
    ['the one use', /only to find where that screen fails and to improve it/],
    ['not sold, no advertising, deleted with the account', /It is not sold, it is not used for advertising, and it is deleted with your account/],
  ],
  'privacy-processor': [
    ['names the App Store', /Apple's App Store/],
    ['only for an in-app subscription', /only if you subscribe to KnowFlow Pro in the app/],
    ['Apple takes the payment, we never see the details', /Apple takes the payment and keeps your payment details, so we never see them/],
    ['the account identifier given to Apple', /gives Apple your KnowFlow account's identifier/],
    ['the record Apple sends', /Apple sends KnowFlow a signed record of the subscription/],
  ],
  'privacy-delete': [
    ['deletion does not cancel an App Store subscription', /Deleting your account does not cancel an App Store subscription/],
    ['where to cancel it', /cancel it in your Apple Account settings/],
  ],
  refund: [
    ['refunds by Apple', /Refunds for App Store purchases are requested from Apple and decided by Apple, under Apple's rules/],
    ['we cannot refund it', /We cannot refund an App Store purchase ourselves/],
    ["Apple's Report a Problem page", /you can ask for one on Apple's Report a Problem page/],
    ['cancel in the Apple Account settings, 24 hours', /cancel the subscription in your Apple Account settings at least 24 hours before the end of the current period/],
    ['kept to the end of the period', /You keep KnowFlow Pro until the end of the period you have paid for/],
    ['deletion does not cancel', /Deleting your KnowFlow account does not cancel an App Store subscription/],
  ],
};

console.log('\n1. The web: the false sentences are gone, the App Store copy is there, plain');
const web = {};
for (const page of Object.keys(PAGES)) {
  for (const locale of ['en', 'ar']) {
    const html = under('web', await PAGES[page]({ params: Promise.resolve({ locale }) }));
    web[`${page}/${locale}`] = html;
    const t = text(html);
    for (const [name, re] of FALSE) check(!re.test(t), `${page} ${locale} web: no "${name}"`);
    const pieces = piecesOf(html);
    check(JSON.stringify(pieces.map((p) => p.mark)) === JSON.stringify(EXPECTED_MARKS[page]), `${page} ${locale} web: the App Store pieces ${JSON.stringify(EXPECTED_MARKS[page])} are drawn (got ${JSON.stringify(pieces.map((p) => p.mark))})`);
    check(pieces.every((p) => !/\sdata-kf-iap(=|\s|>)/.test(p.open)), `${page} ${locale} web: every App Store piece is plain (no data-kf-iap)`);
    check(kfPurchaseHtml(html, 0).marked === 0, `${page} ${locale} web: the page marks nothing data-kf-iap (the web may hold no marked element)`);
    if (page === 'privacy') {
      check(/Paddle takes the payment if you subscribe to Pro on this website\./.test(t), `privacy ${locale} web: Paddle takes the payment for a subscription on this website`);
      check(/immediately cancels a subscription paid through Paddle\./.test(t), `privacy ${locale} web: deletion cancels a Paddle subscription`);
      check(t.indexOf('Paddle takes the payment') < t.indexOf("Apple's App Store"), `privacy ${locale} web: the App Store follows Paddle in the list`);
      check(t.indexOf('nothing can be restored afterwards.') < t.indexOf('Deleting your account does not cancel an App Store subscription'), `privacy ${locale} web: the App Store deletion line follows the deletion sentence`);
    } else {
      check(/KnowFlow Pro bought on this website is sold through Paddle, which is the merchant of record for those purchases/.test(t), `refund ${locale} web: Paddle for purchases on this website only`);
      check(html.includes('href="https://paddle.net"') && html.includes('href="https://www.paddle.com/legal/refund-policy"'), `refund ${locale} web: Paddle's refund links kept`);
      check(/You can cancel a subscription bought on this website at any time from Settings in your dashboard\./.test(t), `refund ${locale} web: the website's cancel line kept`);
      check(/Section 3: App Store Purchases/.test(t) && /Section 4: Cancelling/.test(t) && /Section 5: Contact/.test(t), `refund ${locale} web: the sections are numbered 1 to 5`);
      check(pieces[0]?.html.includes(`href="${terms.APPLE_REFUND_URL}"`) && terms.APPLE_REFUND_URL === 'https://reportaproblem.apple.com/', `refund ${locale} web: Apple's refund address linked exactly`);
    }
  }
}

console.log('\n2. The App Store pieces say what they must, and nothing 3.1.1 forbids');
const app = {};
for (const page of Object.keys(PAGES)) {
  for (const locale of ['en', 'ar']) {
    app[`${page}/${locale}`] = await appPieces(page, locale);
    const drawn = app[`${page}/${locale}`];
    check(JSON.stringify(drawn.map((p) => p.mark)) === JSON.stringify(EXPECTED_MARKS[page]) && drawn.every((p) => p.open.includes(` data-kf-iap="${p.mark}"`)), `${page} ${locale} app: the shell that sells draws the same pieces, each marked data-kf-iap (got ${JSON.stringify(drawn.map((p) => p.mark))})`);
    for (const [side, p] of [...piecesOf(web[`${page}/${locale}`]).map((x) => ['web', x]), ...drawn.map((x) => ['app', x])]) {
      const t = text(p.html);
      for (const [name, re] of PIECE_CLAUSES[p.mark] || []) check(re.test(t), `${p.mark} ${locale}: "${name}"`);
      // The web's own privacy-offers may name the website. Nothing the app draws may, and no other piece on either side.
      if (side === 'app' || p.mark !== 'privacy-offers') check(!WEB_WAY.test(t), `${p.mark} ${locale} ${side}: names no other way to pay (3.1.1)`);
      check(!kfWording(t).includes('currency') && !/\d/.test(t.replace(/24 hours/g, '').replace(/^Section \d: /, '')), `${p.mark} ${locale}: no price and no figure but "24 hours" (and the web's section number)`);
      check(!/—/.test(t), `${p.mark} ${locale}: no em dash`);
      const hrefs = [...p.html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
      check(hrefs.every((x) => x.startsWith('https://reportaproblem.apple.com/')), `${p.mark} ${locale}: its only link is Apple's (${JSON.stringify(hrefs)})`);
      check(![...p.html.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/g)].some((m) => /\bapple\b/i.test(text(m[1]))), `${p.mark} ${locale}: no link text names Apple (the app's gate reads it as a Sign in with Apple button)`);
    }
  }
}

console.log('\n3. Build 8 and Android never see purchase words: the twins\' server markup');
for (const page of Object.keys(PAGES)) {
  for (const locale of ['en', 'ar']) {
    let twin = await twinHtml(page, locale);
    if (PLANT) twin = twin.replace('</h1>', `</h1>${piecesOf(web[`${page}/${locale}`]).map((p) => p.html).join('')}`);
    const t = text(twin);
    check(!twin.includes('data-kf-app-store-legal') && !/App Store/.test(t), `${page} ${locale}: no App Store piece in the twin's server markup`);
    for (const [name, re] of FALSE) check(!re.test(t), `${page} ${locale} twin: no "${name}"`);
    const pay = sentences(t).filter((s) => /pa(y|id)|refund|cancel|charge|purchase|bought|sold/i.test(s));
    const leak = pay.filter((s) => WEB_WAY.test(s.replace(/Paddle/g, '')));
    check(!leak.length, `${page} ${locale} twin: no sentence about paying, refunds or cancelling names the web (${JSON.stringify(leak)})`);
    for (const shell of [1, 2]) {
      const r = kfPurchaseHtml(twin, shell);
      check(!purchaseViolation(r), `${page} ${locale}: the twin is clean under the shell-${shell} wording rule (${JSON.stringify({ words: r.words, hrefs: r.hrefs, marked: r.marked })})`);
    }
    if (page === 'privacy') {
      check(/Paddle ?, only for a payment made through Paddle\./.test(t), `privacy ${locale} twin: Paddle disclosed, only for a payment made through it`);
      check(/stops any recurring payment made through Paddle\./.test(t), `privacy ${locale} twin: deletion stops a Paddle payment, and says nothing false about Apple`);
    } else {
      check(/Refunds Any payment made for a KnowFlow account is governed by the terms shown when it is made\./.test(t), `refund ${locale} twin: the neutral refunds line`);
      check(twin.includes(`mailto:`) || t.includes('@'), `refund ${locale} twin: the contact line kept`);
    }
  }
}

console.log('\n4. The gate');
{
  const src = read('src/components/legal/AppStoreOnly.tsx');
  check(/import \{ appStoreTermsMode \} from '@\/components\/legal\/AppStoreTerms'/.test(src) && /appStoreTermsMode\(web, storeBridge\(\) !== null\) === 'marked'/.test(src), 'AppStoreOnly decides with #357\'s appStoreTermsMode and storeBridge');
  check(/\{\.\.\.\(web \? \{\} : \{ 'data-kf-iap': mark \}\)\}/.test(src), 'AppStoreOnly marks the piece data-kf-iap in the app, never on the web');
  check(/if \(!web && !inApp\) return null;/.test(src), 'AppStoreOnly draws nothing in the app until the plugin answers');
  check(!/navigator\.userAgent/.test(src), 'no user-agent sniffing in the client');
  check(AST.appStoreTermsMode(true, false) === 'plain' && AST.appStoreTermsMode(false, true) === 'marked' && AST.appStoreTermsMode(false, false) === null, 'appStoreTermsMode: web plain, build 9 marked, build 8 and Android nothing');
  for (const page of Object.keys(PAGES)) {
    // /privacy's twin says one thing more, that a shell asks: held whole by verify-platform-gate.mjs.
    if (page !== 'privacy') check(read(`src/app/[locale]/native/(site)/${page}/page.tsx`).replace(/\/\/.*$/gm, '').trim() === `export { default } from '@/app/[locale]/(site)/${page}/page';`, `the ${page} twin is still a bare re-export`);
    for (const locale of ['en', 'ar']) {
      const base = await twinHtml(page, locale);
      const pieces = app[`${page}/${locale}`].map((p) => p.html);
      const marked = base + pieces.join('');
      const plain = base + pieces.map((x) => x.replace(/ data-kf-iap="[^"]*"/, '')).join('');
      check(!purchaseViolation(kfPurchaseHtml(marked, 2)), `${page} ${locale}: the pieces drawn marked pass the shell-2 rule`);
      check(purchaseViolation(kfPurchaseHtml(marked, 1)), `${page} ${locale}: the pieces drawn marked FAIL the shell-1 rule (why build 8 must never draw them)`);
      check(purchaseViolation(kfPurchaseHtml(plain, 2)) && purchaseViolation(kfPurchaseHtml(plain, 1)), `${page} ${locale}: the pieces drawn unmarked in the app fail both rules`);
    }
  }
}

console.log('\n5. The approved events sentence (owner, 2026-12-20): byte for byte, and no DRAFT mark left');
{
  // The record: docs/copy-drafts/pro_entry.md, section 1's one row (no dictionary
  // key and no Arabic, so no batch under docs/copy/). Its last cell is the text.
  const record = read('docs/copy-drafts/pro_entry.md');
  check(/^# .*\(APPROVED 2026-12-20, SHIPPED\)\s*$/m.test(record) && /\*\*Status: APPROVED by the owner 2026-12-20\*\*/.test(record) && !/NOT APPROVED|Status: DRAFT/.test(record), 'pro_entry.md is marked approved (2026-12-20), with no DRAFT status left');
  const rows = record.split(/\r?\n/).filter((l) => l.startsWith('| none (hard-coded') && l.includes('`privacy-events`'));
  check(rows.length === 1, `pro_entry.md holds exactly one row for privacy-events (got ${rows.length})`);
  const approved = (rows[0] || '').replace(/\s*\|\s*$/, '').split(' | ').pop() || '';
  check(approved.startsWith('When you open the KnowFlow Pro screen in the app,') && approved.endsWith('it is deleted with your account.'), 'the approved text is read whole from the record');
  const sha = (s) => createHash('sha256').update(s, 'utf8').digest('hex');
  for (const locale of ['en', 'ar']) {
    const piece = piecesOf(web[`privacy/${locale}`]).find((p) => p.mark === 'privacy-events');
    const inner = (piece?.html || '').replace(/^<[^>]+>/, '').replace(/<\/\w+>$/, '');
    const drawn = inner.replace(/&#x27;|&#39;/g, "'");
    check(!/[<>&]/.test(drawn), `privacy-events ${locale} web: the sentence is plain text (no tag, no other entity)`);
    check(drawn === approved, `privacy-events ${locale} web: the drawn sentence is the approved one, byte for byte (sha256 ${sha(drawn)}, ${Buffer.byteLength(drawn)} B; record ${sha(approved)})`);
  }
  let src = read('src/app/[locale]/(site)/privacy/page.tsx');
  if (PLANT_DRAFT) src = src.replace('Approved by the owner 2026-12-20, as drafted: docs/copy-drafts/pro_entry.md is the record.', 'DRAFT, awaiting the owner (docs/copy-drafts/pro_entry.md).');
  const at = src.indexOf('mark="privacy-events"');
  const comment = at < 0 ? '' : src.slice(src.lastIndexOf('{/*', at), at);
  check(at > 0 && comment.includes('public.iap_events'), 'the privacy-events piece keeps its comment');
  check(!/DRAFT/.test(comment), 'the privacy-events comment carries no DRAFT mark (the sentence is approved)');
}

console.log('\n6. The approved consent events sentence (owner, 2026-12-20, #397): byte for byte, web and app, and no DRAFT mark left');
{
  // The record: docs/copy-drafts/ai_consent_events.md, section 1's one row (no
  // dictionary key and no Arabic: /privacy is English for both locales). Its
  // last cell is the text.
  const record = read('docs/copy-drafts/ai_consent_events.md');
  check(/^# .*\(APPROVED 2026-12-20, SHIPPED with #397\)\s*$/m.test(record) && /\*\*Status: APPROVED by the owner 2026-12-20\*\*/.test(record) && !/NOT APPROVED|Status: DRAFT/.test(record), 'ai_consent_events.md is marked approved (2026-12-20, shipped with #397), with no DRAFT status left');
  const rows = record.split(/\r?\n/).filter((l) => l.startsWith('| none (hard-coded') && l.includes('data-kf-privacy-consent-events'));
  check(rows.length === 1, `ai_consent_events.md holds exactly one row for the consent events sentence (got ${rows.length})`);
  const approved = (rows[0] || '').replace(/\s*\|\s*$/, '').split(' | ').pop() || '';
  check(approved.startsWith('When KnowFlow asks your permission to send your content to Anthropic and Voyage AI,') && approved.endsWith('it is deleted with your account.'), 'the approved consent events text is read whole from the record');
  const sha = (s) => createHash('sha256').update(s, 'utf8').digest('hex');
  for (const locale of ['en', 'ar']) {
    for (const platform of ['web', 'native']) {
      const html = platform === 'web' ? web[`privacy/${locale}`] : await twinHtml('privacy', locale);
      const found = [...html.matchAll(/<p class="mb-6" data-kf-privacy-consent-events="">([^<]*)<\/p>/g)];
      // The opening tag is matched whole: a paragraph that gained any other
      // attribute (an App Store mark, data-kf-iap) would not match.
      check(found.length === 1 && html.split('data-kf-privacy-consent-events').length === 2, `consent-events ${locale} ${platform}: drawn once, as a plain paragraph (no other attribute)`);
      const drawn = (found[0]?.[1] || '').replace(/&#x27;|&#39;/g, "'");
      check(!/[<>&]/.test(drawn), `consent-events ${locale} ${platform}: the sentence is plain text (no tag, no other entity)`);
      check(drawn === approved, `consent-events ${locale} ${platform}: the drawn sentence is the approved one, byte for byte (sha256 ${sha(drawn)}, ${Buffer.byteLength(drawn)} B; record ${sha(approved)})`);
    }
  }
  let src = read('src/app/[locale]/(site)/privacy/page.tsx');
  if (PLANT_DRAFT_CONSENT) src = src.replace('Approved by the owner 2026-12-20, as drafted: docs/copy-drafts/ai_consent_events.md is the record.', 'DRAFT, awaiting the owner: docs/copy-drafts/ai_consent_events.md.');
  const at = src.indexOf('data-kf-privacy-consent-events');
  const comment = at < 0 ? '' : src.slice(src.lastIndexOf('{/*', at), at);
  check(at > 0 && comment.includes('public.ai_consent_events') && comment.includes('docs/copy-drafts/ai_consent_events.md'), 'the consent-events paragraph keeps its comment, which points to the record');
  check(!/DRAFT/.test(comment), 'the consent-events comment carries no DRAFT mark (the sentence is approved)');
}

console.log('\n7. The approved funnel sentences (owner, 2026-12-31, #435): byte for byte, each side its own, and the second in no shell without the store');
{
  const MD5 = { platform: '87d14f3909579e3750bd382b07b051f5', web: '9919567e313d4c05a2c04190414dc080', app: 'fe074fc9dd38ba59df3db351e90bfc81' };
  const md5 = (s) => createHash('md5').update(s, 'utf8').digest('hex');
  const record = read('docs/copy-drafts/funnel_records.md');
  check(/^# .*\(APPROVED 2026-12-31\)\s*$/m.test(record) && /\*\*Status: APPROVED by the owner 2026-12-31, 10:09 \(1 and 2 web\) and 10:22 \(2 app\)\.\*\*/.test(record) && !/NOT APPROVED|DRAFT/.test(record), 'funnel_records.md is marked approved (2026-12-31 10:09 and 10:22), with no DRAFT left');
  const cell = (n) => (record.split(/\r?\n/).find((l) => l.startsWith(`| ${n} |`)) || '').replace(/\s*\|\s*$/, '').split(' | ').pop();
  check(md5(cell(1)) === MD5.platform && md5(cell('2 web')) === MD5.web && md5(cell('2 app')) === MD5.app, `the record holds the three approved texts (md5 ${md5(cell(1))}, ${md5(cell('2 web'))}, ${md5(cell('2 app'))})`);
  // What only one side says. Each is in its own text and not in the other, or it would prove nothing.
  const ONLY = { web: ['whether it was on the website or in an app', 'how often the pricing page is opened each day', 'that count does not say who opened it'], app: ['the day, and where you saw it'] };
  check(ONLY.web.every((s) => cell('2 web').includes(s) && !cell('2 app').includes(s)) && ONLY.app.every((s) => cell('2 app').includes(s) && !cell('2 web').includes(s)), "each side's own words are its own");
  const PLATFORM = /<p class="mb-6" data-kf-privacy-signup-platform="">([^<]*)<\/p>/g;
  const plain = (s) => s.replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  for (const locale of ['en', 'ar']) {
    const twin = await twinHtml('privacy', locale);
    for (const [platform, html] of [['web', web[`privacy/${locale}`]], ['native', twin]]) {
      const found = [...html.matchAll(PLATFORM)];
      check(found.length === 1 && html.split('data-kf-privacy-signup-platform').length === 2, `signup-platform ${locale} ${platform}: drawn once, as a plain paragraph (no other attribute)`);
      check(md5(plain(found[0]?.[1] ?? '')) === MD5.platform, `signup-platform ${locale} ${platform}: byte for byte the approved text (md5 ${md5(plain(found[0]?.[1] ?? ''))})`);
      const at = found[0]?.index ?? -1;
      check(at > html.indexOf('Information We Collect') && at < html.indexOf('How We Use Your Information'), `signup-platform ${locale} ${platform}: under Information We Collect`);
    }
    const html = web[`privacy/${locale}`];
    const offers = (pieces) => pieces.find((p) => p.mark === 'privacy-offers')?.html ?? '';
    const piece = offers(piecesOf(html));
    for (const [side, x] of [['web', piece], ['app', offers(app[`privacy/${locale}`])]]) {
      const drawn = plain(x.replace(/^<[^>]+>/, '').replace(/<\/\w+>$/, ''));
      check(md5(drawn) === MD5[side], `privacy-offers ${locale} ${side}: byte for byte the ${side}'s approved text (md5 ${md5(drawn)})`);
    }
    const sent = { web: sentOf(await treeOf(PAGES.privacy, locale)), app: sentOf(await treeOf(TWINS.privacy, locale)) };
    check(sent.web.includes(cell('2 web')) && sent.app.includes(cell('2 app')), `privacy-offers ${locale}: each side is sent its own text`);
    check(!ONLY.web.some((s) => sent.app.includes(s)), `privacy-offers ${locale}: the web's words are in nothing a shell is sent (${JSON.stringify(ONLY.web.filter((s) => sent.app.includes(s)))})`);
    check(!ONLY.app.some((s) => sent.web.includes(s)), `privacy-offers ${locale}: the app's words are in nothing the web is sent (${JSON.stringify(ONLY.app.filter((s) => sent.web.includes(s)))})`);
    const first = [...html.matchAll(PLATFORM)][0];
    check(!!first && !!piece && html.startsWith(piece, first.index + first[0].length), `privacy-offers ${locale} web: right after the first`);
    const leaked = ['privacy-offers', ...`${cell('2 web')} ${cell('2 app')}`.split(/(?<=[.;]) /)].filter((s) => plain(twin).includes(s));
    check(!leaked.length, `privacy-offers ${locale}: nothing of it in the markup every shell is sent (${JSON.stringify(leaked)})`);
  }
  // Every shell there is, and the one that sells.
  for (const [name, bridge, want] of [
    ['no bridge at all', undefined, null],
    ['an iPhone app with no store plugin', shell('ios', []), null],
    ['the Android shell', shell('android', []), null],
    ['the Android shell, whatever it claims', shell('android', [IAP_PLUGIN]), null],
    ['the iPhone app that sells', shell('ios', [IAP_PLUGIN]), 'marked'],
  ]) {
    if (bridge) globalThis.Capacitor = bridge; else delete globalThis.Capacitor;
    const { first, then } = mounted('native', { mark: 'privacy-offers', as: 'p', children: 'x' });
    const got = then === null ? null : then.props['data-kf-iap'] === 'privacy-offers' ? 'marked' : 'unmarked';
    check(first === null && got === want, `${name}: privacy-offers is ${want ? 'drawn, marked, once the plugin answers' : 'not drawn'} (${got})`);
  }
  delete globalThis.Capacitor;
  const src = read(PAGE);
  const at = src.indexOf('data-kf-privacy-signup-platform');
  const comment = at < 0 ? '' : src.slice(src.lastIndexOf('{/*', at), at);
  check(comment.includes('public.offer_views') && comment.includes('docs/copy-drafts/funnel_records.md'), 'the funnel sentences keep their comment, which points to the record');
  check(!/DRAFT/.test(comment), "the funnel sentences' comment carries no DRAFT mark (all are approved)");
}

console.log(`\n${passed} passed, ${failures.length} failed${PLANT || PLANT_DRAFT || PLANT_DRAFT_CONSENT || process.env.KF_LEGAL_PLANT_FUNNEL ? ' (PLANTED run: this must fail)' : ''}`);
if (failures.length) {
  for (const f of failures) console.log(`  ! ${f}`);
  process.exit(1);
}
console.log('PASS: /privacy and /refund say nothing false from build 9; the web shows the App Store copy, build 8 and Android never, build 9 only marked.');
