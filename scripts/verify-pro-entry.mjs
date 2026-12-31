/**
 * THE COMMERCIAL GAP, STEP 2: the proof.
 *
 *   A. The home's way to Pro: one marked element with the Settings card's
 *      three approved strings, a link to the paywall, in the allowance card
 *      under the rings; nothing for a Pro student, on the web, in build 8, or
 *      in a shell 2 with no store plugin (Android).
 *   B. The two limits Pro raises: the offer shows Pro's own ceiling from
 *      PRO_LIMITS (50 subjects, 200 files) with approved strings only; the
 *      routes send the code; the three surfaces read it; the refusal
 *      sentences still name no plan.
 *   C. Summaries and quizzes: under the day's limit, which Pro raises to 20,
 *      the dark Pro card with Pro's figure; under the AI allowance, the plain
 *      "See Pro" button.
 *   D. The paywall's events: closed lists, the same in the code and in the
 *      table's checks; the detail carries no email, address, identifier or
 *      long run; the flow reports every step and behaves the same with no
 *      reporter and with one that throws; the sender never throws and is
 *      never awaited; the writer never throws, stops at 200 a day, and
 *      writes four columns; the route takes the account from the session.
 *      `purchase_succeeded` is the server's: no client sends it, the route
 *      refuses it, and its row's id is made from the transaction.
 *   E. No new dictionary key and no purchase address.
 *
 * KF_PRO_ENTRY_PLANT=1 draws the home's entry for a Pro student and must
 * FAIL (.github/workflows/typecheck.yml runs it first).
 */
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, resolve as resolvePath } from 'node:path';
import { existsSync, readFileSync } from 'node:fs';
import { installTsxHooks } from './lib/tsx-hooks.mjs';
import { kfPurchaseHtml, purchaseViolation, kfWording } from './lib/app-wording.mjs';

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
const PLANT = process.env.KF_PRO_ENTRY_PLANT === '1';

installTsxHooks(ROOT, {
  '@/lib/supabase/client': 'export function createClient(){ throw new Error("no Supabase in a proof"); }',
  '@/lib/supabase/server': 'export async function createClient(){ throw new Error("no Supabase in a proof"); }',
});
globalThis.__tsxHooksParams = { locale: 'en' };

const UID = '0b9d4c4e-6a51-4e8e-9d1f-2b7c1a3e5f60';
const React = (await import(pathToFileURL(resolvePath(ROOT, 'node_modules/react/index.js')).href)).default;
const { renderToStaticMarkup } = await import(pathToFileURL(resolvePath(ROOT, 'node_modules/react-dom/server.node.js')).href);
const h = React.createElement;
const i18n = await load('src/lib/i18n/index.ts');
const PP = await load('src/components/platform/PlatformProvider.tsx');
const IP = await load('src/components/iap/IapProvider.tsx');
const PO = await load('src/components/iap/ProOffer.tsx');
const limits = await load('src/lib/limits.ts');
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
const shell2 = (el, { preview = true, offer = true, locale = 'en' } = {}) =>
  h(PP.PlatformProvider, { platform: 'native', shell: 2 }, h(IP.IapProvider, { userId: UID, offer, locale, offerLabel: i18n.useTranslation(locale).dashboard.iap.offerButton, preview }, el));
const web = (el) => h(PP.PlatformProvider, { platform: 'web' }, el);
const shell1 = (el) => h(PP.PlatformProvider, { platform: 'native', shell: 1 }, el);

// ---- A. the home -------------------------------------------------------------------------
section('A. The home: a free student in the iOS app sees one way to Pro; nobody else does');
if (i18n && PP && IP && PO) {
  for (const locale of ['en', 'ar']) {
    const L = i18n.useTranslation(locale).dashboard.iap;
    const el = h(PO.HomeProOffer, { title: L.title, body: L.offerBody, button: L.offerButton });
    const free = renderToStaticMarkup(shell2(el, { locale }));
    check(/^<div data-kf-iap="home"/.test(free), `${locale}: shell 2, free, the plugin answering: one element marked data-kf-iap="home"`);
    check((free.match(new RegExp(`href="/${locale}/dashboard/pro"`, 'g')) || []).length === 1 && (free.match(/<a /g) || []).length === 1, `${locale}: it holds exactly one link, to the paywall inside the app`);
    const t = text(free);
    check([L.title, L.offerBody, L.offerButton].every((s) => t.replace(/\s+/g, '').includes(text(s).replace(/\s+/g, ''))), `${locale}: it says the Settings card's three approved strings (iap.title, iap.offerBody, iap.offerButton) and nothing else`);
    check(!purchaseViolation(kfPurchaseHtml(free, 2)), `${locale}: no purchase word outside the marked element, no purchase address (3.1.1, 3.1.3(f))`);
    check(!/\d/.test(t.replace(/KnowFlow/g, '')), `${locale}: no figure and no price on the home's entry`);
    const pro = renderToStaticMarkup(shell2(el, { locale, offer: PLANT }));
    check(pro === '', `${locale}: a Pro student: nothing at all`);
    check(renderToStaticMarkup(web(el)) === '' && renderToStaticMarkup(shell1(el)) === '', `${locale}: the web and build 8 (no provider): nothing at all`);
    // D3 item 1: the server render at shell 2 (before mount, the plugin not
    // yet asked) now HOLDS the row, unmarked as a preview, so the CSS gate
    // (html:not([data-kf-store])) decides it before first paint; a design
    // preview carries data-kf-home-pro-preview and is drawn regardless.
    const server = renderToStaticMarkup(shell2(el, { locale, preview: false }));
    check(/^<div data-kf-iap="home" data-kf-home-pro=""/.test(server) && !server.includes('data-kf-home-pro-preview') && text(server) === text(free), `${locale}: shell 2, free, the server render: the same row in the markup, without the preview mark (the CSS gate shows it only under data-kf-store)`);
    check(free.includes('data-kf-home-pro-preview=""'), `${locale}: the design preview's row carries data-kf-home-pro-preview (drawn as if the plugin answered)`);
    check(renderToStaticMarkup(shell2(el, { locale, preview: false, offer: PLANT })) === '', `${locale}: a Pro student's server render at shell 2: nothing at all (no row for the gate to hide)`);
  }
  const sh = read('src/components/dashboard/StudentHome.tsx');
  const card = sh.slice(sh.indexOf('<section className="kf-card rise rise-3 p-[1.125rem]">'));
  const cardEnd = card.indexOf('</section>');
  const grid = card.indexOf('grid grid-cols-3');
  const slot = card.indexOf('{proOffer}');
  check(grid > 0 && slot > grid && slot < cardEnd && (sh.match(/\{proOffer\}/g) || []).length === 1, 'StudentHome draws the entry once, inside the allowance card, after the three rings');
  check(sh.indexOf('data-kf-ask-title') < sh.indexOf('{proOffer}') && sh.indexOf('data-kf-twoup') < sh.indexOf('{proOffer}'), 'the Ask card and the two-up row come before it in the file: the first task keeps its place');
  check(/proOffer = null,/.test(sh), 'without the prop the home is the home it was (the default is null)');
  check(/\{\.\.\.\(iapMarked && isPro \? \{ 'data-kf-iap': 'status' \} : \{\}\)\}/.test(sh) && /iapMarked = false,/.test(sh), "a Pro student's plan pill is marked `status` at shell 2 only (the prop defaults to false: the web and build 8 are unchanged)");
  const page = read('src/app/[locale]/dashboard/(home)/page.tsx');
  check(/iapMarked=\{iapAllowed\(await currentShellVersion\(\)\)\}/.test(page), 'the real home marks it by the shell the request names');
  check(/proOffer=\{<HomeProOffer title=\{t\.dashboard\.iap\.title\} body=\{t\.dashboard\.iap\.offerBody\} button=\{t\.dashboard\.iap\.offerButton\} \/>\}/.test(page), 'the real home hands in HomeProOffer with the three approved strings');
  const po = read('src/components/iap/ProOffer.tsx');
  const body = (name) => {
    const at = po.indexOf(`export function ${name}(`);
    if (at < 0) return '';
    const next = po.indexOf('\nexport ', at + 1);
    return po.slice(at, next < 0 ? po.length : next);
  };
  const asksRule = /const \{ visible[^}]*\} = useOfferVisible\(\);\n(?:  const t = [^\n]*\n)?  if \(!visible\) return null;/;
  check((po.match(new RegExp(asksRule.source, 'g')) || []).length === 2 && ['ProOfferButton', 'ProLimitOffer'].every((n) => asksRule.test(body(n))), 'the two refusal entries (the button and the limit) still ask the one rule, useOfferVisible, first (unchanged)');
  check(/if \(!iap \|\| !iap\.offer\) return \{ visible: false/.test(po) && /visible: !!call \|\| !!iap\.preview/.test(po), 'the rule: the provider exists (shell 2), the account is not Pro, the store plugin answers');
  const hp = body('HomeProOffer');
  check(hp !== '' && !hp.includes('useOfferVisible') && /const iap = useIap\(\);\n  const \{ call, ready \} = useStore\(\);\n[\s\S]*?\n  if \(!iap \|\| !iap\.offer\) return null;\n  if \(ready && !call && !iap\.preview\) return null;/.test(hp), 'HomeProOffer does not wait for the plugin: it renders on iap.offer (server markup included) and goes only after mount, when the plugin did not answer, outside a preview');
  check(hp.includes(`data-kf-iap="home" data-kf-home-pro="" data-kf-home-pro-preview={iap.preview ? '' : undefined}`), 'HomeProOffer keeps data-kf-iap="home" and data-kf-home-pro, and marks a preview with data-kf-home-pro-preview');
}

// ---- A2. the boot script and the CSS gate (D3 item 1) ---------------------------------------
section('A2. The home\'s Pro row is decided before first paint: the head script answers as storeBridge() does');
{
  const BR = await load('src/lib/iap/bridge.ts');
  if (BR) {
    check(BR.STORE_ATTRIBUTE === 'data-kf-store' && typeof BR.STORE_BOOT_SCRIPT === 'string' && BR.STORE_BOOT_SCRIPT.includes(`setAttribute('${BR.STORE_ATTRIBUTE}','')`) && BR.STORE_BOOT_SCRIPT.includes(`isPluginAvailable('${BR.IAP_PLUGIN}')`), 'bridge.ts exports STORE_ATTRIBUTE data-kf-store and a boot script that sets exactly it, asking for the KnowFlowStore plugin');
    // The planted run: a boot script that forgot the iOS-only test (it would
    // show the row in the Android shell). The equivalence below must fail.
    const script = PLANT ? BR.STORE_BOOT_SCRIPT.replace("(!C.getPlatform||C.getPlatform()==='ios')&&", '') : BR.STORE_BOOT_SCRIPT;
    const np = () => Promise.resolve({});
    const yes = (name) => name === BR.IAP_PLUGIN;
    const stubs = [
      ['no Capacitor (the web)', undefined, false],
      ['Capacitor, isNativePlatform false (a browser with the bridge script)', { isNativePlatform: () => false, getPlatform: () => 'web', isPluginAvailable: yes, nativePromise: np }, false],
      ['isNativePlatform missing', { getPlatform: () => 'ios', isPluginAvailable: yes, nativePromise: np }, false],
      ['the Android shell (plugin named, nativePromise there)', { isNativePlatform: () => true, getPlatform: () => 'android', isPluginAvailable: yes, nativePromise: np }, false],
      ['iOS without the plugin (build 8 shell, an older shell 2)', { isNativePlatform: () => true, getPlatform: () => 'ios', isPluginAvailable: () => false, nativePromise: np }, false],
      ['iOS with only another plugin', { isNativePlatform: () => true, getPlatform: () => 'ios', isPluginAvailable: (n) => n === 'KnowFlowReminder', nativePromise: np }, false],
      ['iOS, isPluginAvailable missing', { isNativePlatform: () => true, getPlatform: () => 'ios', nativePromise: np }, false],
      ['iOS with the plugin but no nativePromise', { isNativePlatform: () => true, getPlatform: () => 'ios', isPluginAvailable: yes }, false],
      ['iOS with the plugin and nativePromise (the store app)', { isNativePlatform: () => true, getPlatform: () => 'ios', isPluginAvailable: yes, nativePromise: np }, true],
      ['getPlatform missing, native, the plugin and nativePromise', { isNativePlatform: () => true, isPluginAvailable: yes, nativePromise: np }, true],
    ];
    const boot = (C) => {
      const attrs = new Map();
      const doc = { documentElement: { setAttribute: (k, v) => attrs.set(k, v) } };
      new Function('window', 'document', script)(C === undefined ? {} : { Capacitor: C }, doc);
      return attrs;
    };
    const keep = globalThis.Capacitor;
    for (const [name, C, want] of stubs) {
      let attrs;
      let threw = false;
      try { attrs = boot(C); } catch { threw = true; }
      if (C === undefined) delete globalThis.Capacitor; else globalThis.Capacitor = C;
      const bridged = BR.storeBridge() !== null;
      const set = !!attrs && attrs.has(BR.STORE_ATTRIBUTE) && attrs.get(BR.STORE_ATTRIBUTE) === '';
      check(!threw && attrs.size <= 1 && set === bridged && bridged === want, `${name}: boot attribute ${set ? 'set' : 'not set'}, storeBridge() ${bridged ? 'answers' : 'null'} (want ${want ? 'both' : 'neither'})`);
    }
    if (keep === undefined) delete globalThis.Capacitor; else globalThis.Capacitor = keep;
    let threw = false;
    let attrs;
    try { attrs = boot({ isNativePlatform: () => { throw new Error('bridge torn'); } }); } catch { threw = true; }
    check(!threw && attrs.size === 0, 'a bridge that throws: the boot script throws nothing and sets nothing (the row stays hidden)');
  }
  const layout = read('src/app/[locale]/layout.tsx');
  const head = /<head>([\s\S]*?)<\/head>/.exec(layout)?.[1] ?? '';
  const themeAt = head.indexOf('<script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />');
  const storeAt = head.indexOf('<script dangerouslySetInnerHTML={{ __html: STORE_BOOT_SCRIPT }} />');
  check(/^import \{ STORE_BOOT_SCRIPT \} from '@\/lib\/iap\/bridge';$/m.test(layout) && themeAt >= 0 && storeAt > themeAt && (layout.match(/STORE_BOOT_SCRIPT/g) || []).length === 2, "[locale]/layout.tsx inlines STORE_BOOT_SCRIPT in <head>, once, after THEME_BOOT_SCRIPT (before any markup paints)");
  const css = read('src/app/globals.css').replace(/\/\*[\s\S]*?\*\//g, '');
  check(/(^|\n)html:not\(\[data-kf-store\]\) \[data-kf-home-pro\]:not\(\[data-kf-home-pro-preview\]\) \{\n  display: none;\n\}/.test(css) && /(^|\n)html:not\(\[data-kf-store\]\) \[data-kf-plan-offer\]:not\(\[data-kf-plan-offer-preview\]\) \{\n  display: none;\n\}/.test(css) && (css.match(/data-kf-store/g) || []).length === 3 && (css.match(/(^|\n)html\[data-kf-store\]:not\(\[data-kf-keyboard="fields"\]\) \.kf-site\[data-kf-kb-page\] > form \{/g) || []).length === 1 && (css.match(/data-kf-home-pro-preview/g) || []).length === 1, 'globals.css carries exactly the gate: html:not([data-kf-store]) [data-kf-home-pro]:not([data-kf-home-pro-preview]) { display: none; }, the same for Settings\' plan offer (verify-account-page.mjs), and the only other rule naming the attribute is the sign-in pages\' top inset (verify-safe-areas.mjs holds it)');
  {
    // React never RENDERS data-kf-store (the boot script owns it, as data-theme); HomeProOffer may only set it as a
    // floor, once, after mount, when the plugin answered and the attribute is missing (the boot script missed it).
    const po = read('src/components/iap/ProOffer.tsx').replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
    const floor = /useEffect\(\(\) => \{\n    if \(call && !document\.documentElement\.hasAttribute\(STORE_ATTRIBUTE\)\) document\.documentElement\.setAttribute\(STORE_ATTRIBUTE, ''\);\n  \}, \[call\]\);/;
    const sets = (po.match(/setAttribute\(/g) || []).length;
    check(!/data-kf-store/.test(po) && floor.test(po) && sets === 1 && !/setAttribute\(['"]data-kf-store|STORE_ATTRIBUTE/.test(read('src/components/iap/IapProvider.tsx')), 'React never renders data-kf-store; HomeProOffer sets it only as the floor (after mount, plugin answered, attribute missing), the boot script owns it');
  }
}

// ---- B. the two limits -------------------------------------------------------------------
section('B. The subject limit and the files-in-a-subject limit show what Pro holds');
if (i18n && PO && limits) {
  check(limits.FREE_LIMITS.knowledge_bases === 5 && limits.FREE_LIMITS.documents === 10 && limits.PRO_LIMITS.knowledge_bases === 50 && limits.PRO_LIMITS.documents === 200, 'the limits are the limits: free 5 and 10, Pro 50 and 200 (unchanged)');
  check(limits.SUBJECT_FILES_REFUSAL === 'subject-files-limit', "the files-in-a-subject refusal's code is subject-files-limit");
  for (const locale of ['en', 'ar']) {
    const L = i18n.useTranslation(locale).dashboard.iap;
    for (const [kind, row, figure] of [['subjects', L.rowSubjects, limits.PRO_LIMITS.knowledge_bases], ['files', L.rowMaterials, limits.PRO_LIMITS.documents]]) {
      const el = h(PO.ProLimitOffer, { kind });
      const html = renderToStaticMarkup(shell2(el, { locale }));
      const t = text(html).replace(/\s+/g, '');
      const want = [L.givesHeading, row, L.upTo.split('{n}').join(String(figure)), L.offerButton].map((s) => text(s).replace(/\s+/g, ''));
      check(new RegExp(`^<div data-kf-iap="limit-${kind}"`).test(html) && html.includes(`data-kf-limit-figure="${figure}"`), `${locale} ${kind}: one element marked limit-${kind}, carrying Pro's ${figure} from PRO_LIMITS`);
      check(t === want.join(''), `${locale} ${kind}: its whole text is four approved strings: iap.givesHeading, ${kind === 'subjects' ? 'iap.rowSubjects' : 'iap.rowMaterials'}, iap.upTo with ${figure}, iap.offerButton`);
      check((html.match(new RegExp(`href="/${locale}/dashboard/pro"`, 'g')) || []).length === 1 && !purchaseViolation(kfPurchaseHtml(html, 2)), `${locale} ${kind}: one link, to the paywall; no purchase word outside the mark, no purchase address`);
      check(renderToStaticMarkup(shell2(el, { locale, offer: false })) === '' && renderToStaticMarkup(web(el)) === '' && renderToStaticMarkup(shell1(el)) === '' && renderToStaticMarkup(shell2(el, { locale, preview: false })) === '', `${locale} ${kind}: nothing for Pro, on the web, in build 8, or with no store plugin`);
    }
  }
  check(PO.isSubjectFilesRefusal(403, 'subject-files-limit') && !PO.isSubjectFilesRefusal(429, 'subject-files-limit') && !PO.isSubjectFilesRefusal(403, 'ai-consent-required') && !PO.isSubjectFilesRefusal(403, undefined), 'isSubjectFilesRefusal: a 403 with that code and nothing else');
  for (const r of ['ingest', 'page-read']) {
    const c = read(`src/app/api/${r}/route.ts`);
    check(/\{ error: subjectMaterialsMessage\(safeLocale, docLimit\.limit, docLimit\.tier, platformFromRequest\(request\)\), code: SUBJECT_FILES_REFUSAL \},\s*\{ status: 403 \}/.test(c), `/api/${r}: the files-limit 403 carries the code beside the unchanged sentence`);
  }
  const dz = read('src/components/upload/DropZone.tsx');
  check(/setFilesOffer\(isSubjectFilesRefusal\(status, \(data as \{ code\?: unknown \} \| null\)\?\.code\)\)/.test(dz) && dz.includes('{filesOffer && <ProLimitOffer kind="files" />}') && (dz.match(/setFilesOffer\(false\)/g) || []).length === 4 && /const handleFile = async \(picked: File\) => \{\n(?:\s*\/\/[^\n]*\n)*\s*setOffer\(''\);\n\s*setFilesOffer\(false\);/.test(dz), 'the upload tile shows the files offer under that refusal and clears both offers first thing on every new try (before the size and type refusals)');
  const cam = read('src/components/upload/CameraPages.tsx');
  check(/setFilesOffer\(isSubjectFilesRefusal\(result\.status, reply\?\.code\)\)/.test(cam) && cam.includes('{message && filesOffer && <ProLimitOffer kind="files" />}') && (cam.match(/setFilesOffer\(false\)/g) || []).length === (cam.match(/setOffer\(false\)/g) || []).length, 'the camera screen does the same, cleared wherever the daily offer is cleared');
  const nk = read('src/app/[locale]/dashboard/knowledge/new/page.tsx');
  check(/const previewLimit = useNewSubjectPreviewLimit\(\);/.test(nk) && /export default function NewKnowledgeBasePage\(\{\n  params,\n\}: \{\n  params: Promise<\{ locale: Locale \}>;\n\}\) \{/.test(nk), "the page's own props are params alone; the preview's limit comes through a context the real route never provides");
  check(/setLimitReached\(true\);/.test(nk) && nk.includes('{error && limitReached && <ProLimitOffer kind="subjects"') && /setError\(null\);\n\s*setLimitReached\(false\);/.test(nk), 'the new-subject form shows the subjects offer under the limit refusal only, cleared on the next try');
  check(/!purchaseLinksAllowed\(platform\) \? t\.dashboard\.newKb\.errorLimitApp/.test(nk), "the app's limit sentence is still errorLimitApp (approved, names no plan)");
  // D3 item 3: the database's own refusal (KF001) is the same sentence and the same offer.
  check(/const dbLimit = subjectLimitRefusal\(insertError, /.test(nk) && /\} else if \(dbLimit !== null\) \{\n\s*showLimit\(dbLimit, /.test(nk) && /setError\(template\.replace\('\{limit\}', String\(n\)\) \+ upgrade\);\n\s*setLimitReached\(true\);/.test(nk) && (nk.match(/showLimit\(/g) || []).length === 2, 'the new-subject form maps the database refusal (KF001) to the same limit sentence and sets limitReached, so the subjects offer shows under it; any other error keeps today\'s behaviour');
  check(limits.SUBJECT_LIMIT_DB_CODE === 'KF001' && limits.subjectLimitRefusal({ code: 'KF001', details: '5' }, 9) === 5 && limits.subjectLimitRefusal({ code: 'KF001', details: '50' }, 9) === 50 && limits.subjectLimitRefusal({ code: 'KF001', details: 'x' }, 9) === 9 && limits.subjectLimitRefusal({ code: 'KF001' }, 9) === 9 && limits.subjectLimitRefusal({ code: '23514', details: '5' }, 9) === null && limits.subjectLimitRefusal(null, 9) === null && limits.subjectLimitRefusal(undefined, 9) === null, 'subjectLimitRefusal: KF001 gives the detail\'s limit (or the caller\'s when the detail is not a whole number); any other error, or none, is null');
  // D3 item 2: the sample button's subject-limit refusal carries the same offer.
  const sb = read('src/components/dashboard/SampleFileButton.tsx');
  const noticeP = sb.indexOf('data-kf-sample-notice={notice.kind}');
  const noticeEnd = sb.indexOf('</p>', noticeP);
  const offerAt = sb.indexOf('{notice?.kind === \'limit\' && <ProLimitOffer kind="subjects" className="mt-0" />}');
  check(noticeP > 0 && offerAt > noticeEnd && (sb.match(/<ProLimitOffer /g) || []).length === 1 && /^import \{ ProLimitOffer \} from '@\/components\/iap\/ProOffer';$/m.test(sb) && sb.slice(noticeEnd, offerAt).replace(/\{\/\*[\s\S]*?\*\/\}/g, '').trim() === '</p>\n      )}', 'SampleFileButton draws ProLimitOffer kind="subjects" once, only under notice kind \'limit\', as a sibling after the notice <p> (never inside it)');
  const SFB = await load('src/components/dashboard/SampleFileButton.tsx');
  if (SFB) for (const locale of ['en', 'ar']) {
    const el = (preview) => h(SFB.SampleFileButton, { locale, preview });
    const lim = renderToStaticMarkup(shell2(el('limit'), { locale }));
    const pAt = lim.indexOf('data-kf-sample-notice="limit"');
    const oAt = lim.indexOf('data-kf-iap="limit-subjects"');
    check(pAt > 0 && oAt > lim.indexOf('</p>', pAt) && (lim.match(/data-kf-iap="limit-subjects"/g) || []).length === 1, `${locale}: the sample refusal at the subject limit, shell 2 free with the plugin: the red box, then one limit-subjects offer after it`);
    check(!purchaseViolation(kfPurchaseHtml(lim, 2)), `${locale}: no purchase word outside the marked offer on that card (3.1.1)`);
    const none = [renderToStaticMarkup(shell2(el('failed'), { locale })), renderToStaticMarkup(shell2(el('limit'), { locale, offer: false })), renderToStaticMarkup(web(el('limit'))), renderToStaticMarkup(shell1(el('limit'))), renderToStaticMarkup(shell2(el('limit'), { locale, preview: false }))];
    check(none.every((x) => !x.includes('data-kf-iap')) && none.slice(1).every((x) => x.includes('data-kf-sample-notice="limit"')), `${locale}: no offer under the other refusals, for Pro, on the web, in build 8 or with no store plugin (the limit sentence itself stays)`);
  }
  const lm = await load('src/lib/limit-messages.ts');
  if (lm) for (const locale of ['en', 'ar']) {
    const s = lm.subjectMaterialsMessage(locale, 10, 'free', 'native');
    check(kfWording(s).length === 0, `${locale}: the files-limit sentence the app gets names no plan, price or purchase (${JSON.stringify(kfWording(s))})`);
  }
}

// ---- C. summaries and quizzes ------------------------------------------------------------
section('C. Summaries and quizzes: the Pro card under the day\'s limit, which Pro raises to 20');
{
  const rl = await load('src/lib/rate-limit.ts');
  const al = await load('src/lib/ai-allowance.ts');
  const DC = await load('src/lib/daily-caps.ts');
  if (rl && al && PO && DC && i18n) {
    const c = rl.DAILY_CAPS;
    check(['query', 'upload', 'summary', 'quiz'].every((k) => c.pro[k] > c.free[k] && DC.proRaisesDay(k)), `Pro raises all four of the day's limits (${JSON.stringify(c.free)} to ${JSON.stringify(c.pro)}): an offer under any of them sells what Pro gives`);
    check(al.AI_ALLOWANCE_USD.pro > al.AI_ALLOWANCE_USD.free, 'the 30-day AI allowance is higher on Pro: its refusal keeps the offer on every surface');
    check(PO.offersPro(rl.DAILY_LIMIT_REFUSAL) && PO.offersPro(al.AI_ALLOWANCE_REFUSAL), 'offersPro (Ask, the upload tile, the camera) still follows both codes');
    // The student as the entitlement read sees them, then as the layout hands them on (offer: !isPro).
    const EN = await load('src/lib/entitlement.ts');
    const later = new Date(Date.now() + 9 * 86400000).toISOString();
    const tierOf = async (rows) => (await EN.readEntitlement({ from: (t) => ({ select: () => ({ eq: async () => ({ data: rows[t] ?? [], error: null }) }) }) }, UID)).tier;
    const STUDENTS = [['Free', {}, true], ['Pro by Paddle', { subscriptions: [{ status: 'active', current_period_end: later }] }, false], ['Pro by Apple', { apple_subscriptions: [{ status: 'active', expires_at: later }] }, false]];
    for (const locale of ['en', 'ar']) {
      const d = i18n.useTranslation(locale), L = d.dashboard.iap;
      for (const [kind, row] of [['summary', d.pricing.rowSummaries], ['quiz', d.pricing.rowQuizzes]]) {
        const el = (refusal) => h(PO.StudyLimitOffer, { kind, refusal });
        for (const [who, rows, sees] of STUDENTS) {
          const html = renderToStaticMarkup(shell2(el(rl.DAILY_LIMIT_REFUSAL), { locale, offer: (await tierOf(rows)) !== 'pro' }));
          check((html !== '') === sees, `${locale} ${kind}: ${who} ${sees ? 'sees the card' : 'sees nothing'} under the day's limit`);
        }
        const html = renderToStaticMarkup(shell2(el(rl.DAILY_LIMIT_REFUSAL), { locale }));
        const want = [L.givesHeading, row, L.upTo.split('{n}').join(String(c.pro[kind])), L.offerButton].map((s) => text(s).replace(/\s+/g, ''));
        check(text(html).replace(/\s+/g, '') === want.join('') && html.includes(`data-kf-limit-figure="${c.pro[kind]}"`), `${locale} ${kind}: its whole text is four approved strings, with ${c.pro[kind]} from the caps table`);
        check(new RegExp(`^<section data-kf-iap="limit-${kind}"`).test(html), `${locale} ${kind}: a <section>, never a <div>: the material card's grid reads a study block's <div> as an opened panel`);
        check((html.match(/<a /g) || []).length === 1 && html.includes(`href="/${locale}/dashboard/pro"`) && !purchaseViolation(kfPurchaseHtml(html, 2)) && !/[$€£]|USD|9[.,٫]99/.test(html), `${locale} ${kind}: one link, to the paywall inside the app; no price, no purchase word outside the mark (3.1.1)`);
        check([renderToStaticMarkup(web(el(rl.DAILY_LIMIT_REFUSAL))), renderToStaticMarkup(shell1(el(rl.DAILY_LIMIT_REFUSAL))), renderToStaticMarkup(shell2(el(rl.DAILY_LIMIT_REFUSAL), { locale, preview: false })), renderToStaticMarkup(shell2(el('ai-consent-required'), { locale })), renderToStaticMarkup(shell2(el(null), { locale }))].every((x) => x === ''), `${locale} ${kind}: nothing in build 8, with no store plugin, or under any other refusal`);
        check(renderToStaticMarkup(shell2(el(al.AI_ALLOWANCE_REFUSAL), { locale })) === renderToStaticMarkup(shell2(h(PO.ProOfferButton, { from: `refusal-${kind}` }), { locale })), `${locale} ${kind}: the AI allowance's refusal keeps the plain "See Pro" button`);
      }
    }
  }
  check(/:not\(:has\(>div\)\)/.test(read('src/components/materials/MaterialCard.tsx')), 'MaterialCard still arranges its buttons by a direct <div> child (why the card is a <section>)');
  const from = /const from: IapSource = kind === 'summary' \? 'refusal-summary' : 'refusal-quiz';/;
  check(from.test(read('src/components/iap/ProOffer.tsx')), 'each names its screen for the paywall\'s events');
  for (const [f, clears] of [['src/components/summary/SummarySection.tsx', 'setIsLoading(true);'], ['src/components/quiz/QuizSection.tsx', "setPhase('loading');"]]) {
    const c = read(f);
    const at = c.indexOf(clears);
    check(at > 0 && c.slice(at, at + 120).includes('setRefusal(null);'), `${f.split('/').pop()}: a new try clears the last refusal's offer first`);
  }
}

// ---- D. the events -----------------------------------------------------------------------
section("D. The paywall's events");
const EV = await load('src/lib/iap/events.ts');
const flow = await load('src/lib/iap/flow.ts');
const RP = await load('src/lib/iap/report.ts');
const ES = await load('src/lib/iap/events-server.ts');
if (EV) {
  const sql = read('supabase/migrations/20261220_iap_events.sql');
  const sqlList = (name) => [...(sql.match(new RegExp(`add constraint ${name}\\s+check \\(\\w+ in \\(([\\s\\S]*?)\\)\\);`))?.[1] ?? '').matchAll(/'([^']+)'/g)].map((m) => m[1]);
  check(JSON.stringify(sqlList('iap_events_event_check')) === JSON.stringify([...EV.IAP_EVENTS]) && EV.IAP_EVENTS.length === 11, "the table's event check is the code's list, name for name (11)");
  check(JSON.stringify(sqlList('iap_events_source_check')) === JSON.stringify([...EV.IAP_SOURCES]) && EV.IAP_SOURCES.length === 10, "the table's source check is the code's list (10)");
  check(sql.includes(`char_length(detail) between 1 and ${EV.IAP_DETAIL_MAX}`) && EV.IAP_DETAIL_MAX === 120, 'the detail is at most 120 characters in both');
  check(/enable row level security/.test(sql) && !/create policy/i.test(sql) && /revoke all on table public\.iap_events from public, anon, authenticated, service_role;\ngrant select, insert on table public\.iap_events to service_role;/.test(sql), 'RLS on, no policy; every grant revoked, then SELECT and INSERT to service_role only');
  check(/references auth\.users\(id\) on delete cascade/.test(sql) && /^-- drop table if exists public\.iap_events;$/m.test(sql), 'the rows go with the account; the rollback is one statement');
  const order = read('supabase/migration-order.txt');
  check(/^20261220_iap_events\.sql {2}apply$/m.test(order), 'the migration is in the manifest');

  const d = EV.iapEventDetail;
  const cases = [
    ['an email', 'failed for student@example.com today', (x) => !x.includes('@') && x.includes('[email]')],
    ['a signed transaction', `bad jws ${'eyJhbGciOiJFUzI1NiJ9'.repeat(4)}.payload.sig`, (x) => !/eyJ/.test(x) && x.includes('[long]')],
    ['an identifier', `user ${UID} refused`, (x) => !x.includes(UID) && x.includes('[id]')],
    ['an address with a query', 'NSURLErrorFailingURLKey=https://buy.itunes.apple.com/verify?token=abc&u=1 timed out', (x) => !/https?:|itunes|token=/.test(x) && x.includes('[url]')],
    ['a long number', 'transaction 2000000123456789 unknown', (x) => !/\d{7}/.test(x) && x.includes('[n]')],
    ['control characters', 'line one\n\tline\u0000two', (x) => x === 'line one line two'],
  ];
  for (const [name, raw, okFn] of cases) check(okFn(d(raw) ?? ''), `the detail keeps no ${name} (${JSON.stringify(d(raw))})`);
  check(d('x'.repeat(10) + ' ' + 'word '.repeat(60)).length <= 120 && d('') === null && d('   ') === null && d(42) === null && d(null) === null && d({}) === null, 'at most 120 characters; null for an empty string or anything that is not a string');
  check(d('StoreKitError.networkError(Foundation.URLError(_nsError: Code=-1009))') !== null && d('user cancelled') === 'user cancelled', 'an ordinary StoreKit message is kept, readable');
  const r = EV.readIapEvent;
  check(r({ event: 'paywall_opened', source: 'home' })?.source === 'home' && r({ event: 'paywall_opened', source: 'pricing' })?.source === 'direct' && r({ event: 'paywall_opened' })?.source === 'direct', 'readIapEvent: a known place is kept, any other is "direct"');
  check(r({ event: 'receipt', source: 'home' }) === null && r(null) === null && r('paywall_opened') === null && r([]) === null && r({ event: 7 }) === null, 'readIapEvent: an event outside the list writes nothing');
  check(r({ event: 'purchase_succeeded', source: 'home', detail: null }) === null && EV.IAP_EVENTS.filter((e) => r({ event: e }) === null).join() === 'purchase_succeeded', "readIapEvent refuses purchase_succeeded, the server's own, and takes the other ten: a page loaded before that change cannot count a purchase twice");
  const got = r({ event: 'purchase_failed', source: 'home', detail: 'mail a@b.co', user_id: 'someone-else', email: 'x@y.z', extra: 1 });
  check(JSON.stringify(Object.keys(got).sort()) === '["detail","event","source"]' && got.detail === 'mail [email]', 'readIapEvent returns event, source and the cleaned detail only: a user_id or anything else in the body is dropped');
  check(EV.failureMessage(new Error('boom')) === 'boom' && EV.failureMessage({ code: 'E1', message: 'bad' }) === 'E1: bad' && EV.failureMessage('s') === 's' && EV.failureMessage(undefined) === null, 'failureMessage reads an Error, a Capacitor rejection and a string');
}

function fake({ purchase, restore = [], products = [{ id: 'com.knowflow.app.pro.monthly', displayPrice: '$9.99' }], verify = {} }) {
  const log = [];
  const call = async (method, options) => {
    log.push([method, options]);
    if (method === 'purchase') { if (purchase instanceof Error) throw purchase; return purchase; }
    if (method === 'restore') { if (restore instanceof Error) throw restore; return { transactions: restore }; }
    if (method === 'pending') return { transactions: [] };
    if (method === 'products') { if (products instanceof Error) throw products; return products; }
    if (method === 'finish') return { finished: true };
    return {};
  };
  const v = async (jws) => verify[jws] ?? { status: 500, body: { error: 'write-failed' } };
  return { call, verify: v, log };
}
const tx = (n) => ({ jws: `jws-${n}`, transactionId: String(1000 + n) });
const okReply = { status: 200, body: { applied: true, tier: 'pro', expiresAt: null } };
if (flow && EV) {
  const names = new Set(EV.IAP_EVENTS);
  const run = async (kind, f) => {
    const seen = [];
    const report = (event, detail) => { seen.push(detail == null ? event : `${event}:${detail}`); };
    const withReport = await (kind === 'buy' ? flow.purchaseFlow(UID, { ...f(), report }) : flow.restoreFlow({ ...f(), report }));
    const without = await (kind === 'buy' ? flow.purchaseFlow(UID, f()) : flow.restoreFlow(f()));
    const thrower = await (kind === 'buy' ? flow.purchaseFlow(UID, { ...f(), report: () => { throw new Error('reporter down'); } }) : flow.restoreFlow({ ...f(), report: () => { throw new Error('reporter down'); } }));
    return { seen, same: withReport === without && without === thrower, state: withReport };
  };
  const buys = [
    ['a purchase the server accepts (the server writes its purchase_succeeded)', () => fake({ purchase: { outcome: 'purchased', ...tx(1) }, verify: { 'jws-1': okReply } }), ['subscribe_pressed']],
    ['the sheet cancelled', () => fake({ purchase: { outcome: 'cancelled' } }), ['subscribe_pressed', 'purchase_cancelled']],
    ['Ask to Buy waiting', () => fake({ purchase: { outcome: 'pending' } }), ['subscribe_pressed', 'purchase_pending']],
    ['StoreKit failed with a message', () => fake({ purchase: { outcome: 'failed', message: 'product unavailable' } }), ['subscribe_pressed', 'purchase_failed:product unavailable']],
    ['the bridge threw', () => fake({ purchase: new Error('bridge gone') }), ['subscribe_pressed', 'purchase_failed:bridge gone']],
    ['paid, the server refused (409)', () => fake({ purchase: { outcome: 'purchased', ...tx(2) }, verify: { 'jws-2': { status: 409, body: { error: 'other-account' } } } }), ['subscribe_pressed', 'purchase_unverified:other-account 409']],
    ['paid, no network to the server', () => fake({ purchase: { outcome: 'purchased', ...tx(3) }, verify: { 'jws-3': { status: 0, body: null } } }), ['subscribe_pressed', 'purchase_unverified:verify-failed 0']],
  ];
  for (const [name, f, want] of buys) {
    const { seen, same, state } = await run('buy', f);
    check(JSON.stringify(seen) === JSON.stringify(want), `${name}: reported ${JSON.stringify(seen)}`);
    check(same, `${name}: the same outcome ('${state}') with a reporter, with none, and with one that throws`);
    check(seen.every((s) => names.has(s.split(':')[0])), `${name}: every reported name is in the list`);
  }
  const restores = [
    ['a restore that finds Pro', () => fake({ restore: [tx(4)], verify: { 'jws-4': okReply } }), ['restore_pressed', 'restore_result:success']],
    ['a restore that finds nothing', () => fake({ restore: [] }), ['restore_pressed', 'restore_result:restore-none']],
    ['a restore whose bridge threw', () => fake({ restore: new Error('no store') }), ['restore_pressed', 'restore_result:restore-failed: no store']],
  ];
  for (const [name, f, want] of restores) {
    const { seen, same, state } = await run('restore', f);
    check(JSON.stringify(seen) === JSON.stringify(want), `${name}: reported ${JSON.stringify(seen)}`);
    check(same, `${name}: the same outcome ('${state}') with a reporter, with none, and with one that throws`);
  }
  const products = [
    ['the price loaded', { products: [{ id: 'com.knowflow.app.pro.monthly', displayPrice: '$9.99' }] }, ['products_loaded'], true],
    ['the App Store answered without the product', { products: [] }, ['products_unavailable:no-product'], false],
    ['StoreKit failed and the plugin handed back its message', { products: [], message: 'StoreKitError.networkError' }, ['products_unavailable:failed: StoreKitError.networkError'], false],
    ['the bridge threw', new Error('plugin gone'), ['products_unavailable:failed: plugin gone'], false],
  ];
  for (const [name, reply, want, has] of products) {
    const seen = [];
    const f = fake({ products: reply });
    const p = await flow.loadProduct(f.call, (event, detail) => { seen.push(detail == null ? event : `${event}:${detail}`); });
    const q = await flow.loadProduct(fake({ products: reply }).call);
    const t = await flow.loadProduct(fake({ products: reply }).call, () => { throw new Error('down'); });
    check(JSON.stringify(seen) === JSON.stringify(want) && !!p === has && !!q === has && !!t === has, `${name}: reported ${JSON.stringify(seen)}; the product is ${has ? 'returned' : 'null'} with or without a reporter`);
  }
  check(flow.PAYWALL_STATES.length === 16, 'the paywall has its 16 states: the events add none');
}

if (RP && EV) {
  const sent = [];
  RP.reportIapEvent('purchase_failed', 'home', 'mail a@b.co', (url, init) => { sent.push([url, init]); return Promise.resolve(new Response(null, { status: 204 })); });
  const [url, init] = sent[0] ?? [];
  const body = init ? JSON.parse(init.body) : {};
  check(url === '/api/iap/event' && init?.method === 'POST' && init?.keepalive === true && init?.credentials === 'same-origin', 'the sender posts to /api/iap/event, same-origin, keepalive');
  check(JSON.stringify(Object.keys(body).sort()) === '["detail","event","source"]' && body.detail === 'mail [email]', 'the body holds event, source and the cleaned detail: no account, no token');
  let threw = false;
  let returned;
  try {
    returned = RP.reportIapEvent('paywall_opened', 'direct', null, () => { throw new Error('offline'); });
    RP.reportIapEvent('paywall_opened', 'direct', null, () => Promise.reject(new Error('offline')));
    RP.reportIapEvent('paywall_opened', 'direct', null, () => new Promise(() => {}));
    RP.reportIapEvent('paywall_opened', 'direct', null, () => undefined);
  } catch { threw = true; }
  await new Promise((r) => setTimeout(r, 20));
  check(!threw && returned === undefined, 'a fetch that throws, rejects, never answers or returns nothing: the sender returns at once (undefined, not a promise) and throws nothing');
  // The source note: a tab's storage, taken once.
  const store = new Map();
  globalThis.sessionStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  RP.noteIapSource('home');
  const first = RP.takeIapSource();
  const second = RP.takeIapSource();
  RP.noteIapSource('pricing');
  const bad = RP.takeIapSource();
  globalThis.sessionStorage = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }, removeItem() { throw new Error('denied'); } };
  let storageThrew = false;
  let denied;
  try { RP.noteIapSource('home'); denied = RP.takeIapSource(); } catch { storageThrew = true; }
  delete globalThis.sessionStorage;
  check(first === 'home' && second === 'direct' && bad === 'direct' && !storageThrew && denied === 'direct' && RP.takeIapSource() === 'direct', 'the place is noted on the link and taken once; an unknown place, a refused storage or none at all read "direct"');
  const pw = read('src/components/iap/Paywall.tsx');
  check(!/await\s+report|await\s+reportIapEvent/.test(pw) && !/await\s+say\(/.test(read('src/lib/iap/flow.ts')) && !/await[^;\n]*fetcher\(/.test(read('src/lib/iap/report.ts')), 'no event is ever awaited: not in the paywall, the flow or the sender');
  check(/if \(preview\) return;\n[\s\S]*?const report: IapReport \| undefined = pro \? undefined :/.test(pw), 'the preview paywall and an account that is already Pro report nothing');
  check(/report\?\.\('products_unavailable', 'no-plugin'\)/.test(pw) && /if \(report && !opened\.current\) \{\n\s*opened\.current = true;\n\s*report\('paywall_opened'\);/.test(pw), 'paywall_opened is sent once a visit; a paywall with no store plugin says so');
  const po = read('src/components/iap/ProOffer.tsx');
  for (const [from, src] of [['settings', read('src/components/dashboard/PlanCardStore.tsx')], ['home', po]]) check(src.includes(`onClick={() => noteIapSource('${from}')}`), `the ${from} link notes its place`);
  check((po.match(/onClick=\{\(\) => noteIapSource\(from\)\}/g) || []).length === 2 && po.includes("noteIapSource(kind === 'subjects' ? 'limit-subjects' : 'limit-files')"), "the refusal button, the day's Pro card and the limit offer note theirs");
  check(!/dashboard\/pro\?/.test(po) && /return `\/\$\{locale\}\/dashboard\/pro`;/.test(po), "the paywall's address is unchanged and carries nothing");
}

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
  const input = { event: 'subscribe_pressed', source: 'home', detail: null };
  const errs = [];
  const keep = console.error;
  console.error = (m) => errs.push(String(m));
  try {
    const a = admin();
    const NOW = Date.UTC(2026, 11, 20, 12);
    check((await ES.recordIapEvent(UID, input, a.client, () => NOW)) === 'written', 'the writer writes a row');
    check(a.log.inserts.length === 1 && a.log.inserts[0][0] === 'iap_events' && JSON.stringify(Object.keys(a.log.inserts[0][1]).sort()) === '["detail","event","source","user_id"]' && a.log.inserts[0][1].user_id === UID, 'into iap_events, four columns: user_id, event, source, detail');
    const c = a.log.counted[0];
    check(c && c[2]?.head === true && c[2]?.count === 'exact' && c[3] === 'user_id' && c[4] === UID && c[5] === 'created_at' && c[6] === new Date(NOW - 86400000).toISOString(), "after counting this account's rows of the last 24 hours (a head count: no row is read)");
    const full = admin({ count: EV.IAP_EVENTS_PER_DAY });
    check((await ES.recordIapEvent(UID, input, full.client)) === 'dropped' && full.log.inserts.length === 0 && EV.IAP_EVENTS_PER_DAY === 200, 'at 200 rows in 24 hours the event is dropped, nothing written');
    const under = admin({ count: EV.IAP_EVENTS_PER_DAY - 1 });
    check((await ES.recordIapEvent(UID, input, under.client)) === 'written', 'at 199 it is still written');
    const before = errs.length;
    const ce = admin({ countError: { message: 'relation "public.iap_events" does not exist' } });
    const ie = admin({ insertError: { message: 'permission denied' } });
    const th = admin({ throws: true });
    const results = [await ES.recordIapEvent(UID, input, ce.client), await ES.recordIapEvent(UID, input, ie.client), await ES.recordIapEvent(UID, input, th.client), await ES.recordIapEvent(UID, input, null)];
    check(JSON.stringify(results) === '["lost","lost","lost","lost"]' && ce.log.inserts.length === 0, 'the table missing, an insert refused, a thrown client, no service role: "lost" each time, never a throw; if the count cannot be read nothing is written');
    const logged = errs.slice(before).map((e) => { try { return JSON.parse(e); } catch { return null; } });
    check(logged.length === 4 && logged.every((l) => l && l.tag === 'kf-iap-event-lost' && l.event === 'subscribe_pressed' && !('detail' in l) && !('user_id' in l) && !JSON.stringify(l).includes(UID)), 'each loss is one tagged line with the event name and the reason: no account, no detail');
  } finally {
    console.error = keep;
  }
  // The server's own row of a purchase. Real Postgres, races and every way a purchase is saved: section 7 of
  // scripts/verify-apple-subscriptions-db.mjs. Here: what the row holds, and that nothing it does can throw.
  {
    const store = ({ press = [], pressError = null, insertError = null, throws = false } = {}) => {
      const log = { asked: [], rows: [] };
      return { log, client: { from: (table) => {
        if (throws) throw new Error(`socket closed for ${UID}`);
        const q = {};
        for (const k of ['select', 'eq', 'gte', 'order']) q[k] = (...a) => { log.asked.push([k, ...a]); return q; };
        q.limit = async (n) => { log.asked.push(['limit', n]); return { data: pressError ? null : press, error: pressError }; };
        q.insert = async (row) => { log.rows.push([table, row]); return { error: insertError }; };
        return q;
      } } };
    };
    const TX = '2000000123456789';
    const bought = { userId: UID, environment: 'Production', transactionId: TX, purchasedAt: null, how: 'press' };
    const NOW = Date.UTC(2026, 11, 31, 12);
    const a = store({ press: [{ source: 'limit-files' }] });
    const said = await ES.recordPurchase(bought, a.client, () => NOW);
    const [table, row] = a.log.rows[0] ?? [];
    check(said === 'written' && a.log.rows.length === 1 && table === 'iap_events' && row.event === 'purchase_succeeded' && row.user_id === UID && row.source === 'limit-files' && row.detail === null, `a purchase is one purchase_succeeded row, from the screen Subscribe was pressed on (${JSON.stringify(row)})`);
    check(JSON.stringify(a.log.asked) === JSON.stringify([['select', 'source'], ['eq', 'user_id', UID], ['eq', 'event', 'subscribe_pressed'], ['gte', 'created_at', new Date(NOW - 7 * 86400000).toISOString()], ['order', 'created_at', { ascending: false }], ['limit', 1]]), "that screen is this account's last press of the last seven days");
    check(row && /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/.test(row.id) && !JSON.stringify(row).includes(TX) && !JSON.stringify(row).includes(TX.slice(-7)), 'its id is a digest: the row never holds the transaction');
    const id = ES.purchaseEventId;
    check(id('Production', TX) === row?.id && id('Sandbox', TX) !== row?.id && id('Production', '2000000123456788') !== row?.id, 'the same transaction has the same id every time; another transaction or environment has another');
    const old = async (rowId) => { const s = store({ press: [{ id: rowId }] }); return [await ES.recordPurchase({ ...bought, purchasedAt: NOW }, s.client), s.log.rows.length, s.log.asked[3]?.[2]]; };
    const [paywalls, own] = [await old('0b9a2c1e-5d3f-4e7a-9c1b-2f6d8e4a7b10'), await old(id('Production', '1'))];
    check(paywalls[0] === 'already' && paywalls[1] === 0 && paywalls[2] === new Date(NOW).toISOString() && own[0] === 'written' && own[1] === 1, `a purchase the paywall itself counted before this change (a random id, written since it was bought) is not counted again; the server's own rows stop nothing (${JSON.stringify([paywalls, own])})`);
    const later = store();
    const noPress = store({ pressError: { message: 'down' } });
    await ES.recordPurchase({ ...bought, how: 'later' }, later.client);
    await ES.recordPurchase({ ...bought, how: 'apple' }, noPress.client);
    check(later.log.rows[0]?.[1].detail === 'later' && later.log.rows[0][1].source === 'direct' && noPress.log.rows[0]?.[1].detail === 'apple' && noPress.log.rows[0][1].source === 'direct', 'saved later by the app: detail "later"; by Apple\'s notification: "apple"; no press, or one that cannot be read: "direct", and still counted');
    const from = errs.length;
    console.error = (m) => errs.push(String(m));
    let ends;
    try {
      ends = [await ES.recordPurchase(bought, store({ insertError: { code: '23505', message: `Key (id) for ${UID}` } }).client), await ES.recordPurchase(bought, store({ insertError: { code: '42501', message: `denied to ${UID}` } }).client), await ES.recordPurchase(bought, store({ throws: true }).client), await ES.recordPurchase(bought, null)];
    } finally {
      console.error = keep;
    }
    check(JSON.stringify(ends) === '["already","lost","lost","lost"]', `counted before: "already"; refused, thrown, no service role: "lost", never a throw (${JSON.stringify(ends)})`);
    const wrote = errs.slice(from);
    check(wrote.length === 3 && wrote.every((l) => l.includes('"tag":"kf-iap-event-lost"') && l.includes('"event":"purchase_succeeded"') && !l.includes(UID) && !l.includes(TX)), 'each loss is one tagged line with no account and no transaction; "already" logs nothing');
    for (const f of ['src/app/api/apple/iap/verify/route.ts', 'src/app/api/apple/notifications/route.ts']) {
      const c = read(f);
      check((c.match(/onPurchase: \(purchase\) => after\(\(\) => recordPurchase\(purchase\)\),/g) || []).length === 1, `${f.includes('verify') ? 'the verify route' : "Apple's notification route"} writes it after its answer is sent`);
    }
    check(/pressed = body\?\.pressed === true;/.test(read('src/app/api/apple/iap/verify/route.ts')) && /\{ signedTransaction, userId: user\.id, pressed \}/.test(read('src/app/api/apple/iap/verify/route.ts')), 'the verify route reads the mark of a press, true and nothing else');
  }
  const route = read('src/app/api/iap/event/route.ts');
  check(/const \{\s*data: \{ user \},\s*\} = await supabase\.auth\.getUser\(\);\s*if \(!user\) return empty\(401\);/.test(route), 'the route: no session, 401, before the body is read');
  check(/const userId = user\.id;\s*after\(\(\) => recordIapEvent\(userId, input\)\);\s*return empty\(204\);/.test(route) && !/await recordIapEvent/.test(route), "the account is the session's; the row is written after() the 204 is sent, never awaited");
  check(/MAX_BODY_BYTES = 2 \* 1024/.test(route) && /return empty\(413\)/.test(route) && /if \(!input\) return empty\(400\);/.test(route) && /'Cache-Control': 'no-store'/.test(route), 'a body over 2 KiB is 413, an unknown event 400, nothing is cached');
  check(!/console\.(log|error|warn)/.test(route) && !/\.select\(|\.rpc\(/.test(route), 'the route logs nothing and reads no table');
  const srv = read('src/lib/iap/events-server.ts');
  check(!/\.insert\([^)]*\)\s*\.select\(/.test(srv) && (srv.match(/\.insert\(/g) || []).length === 2 && !/\.update\(|\.delete\(|\.upsert\(/.test(srv.replace("createHash('sha256').update(", '')), 'each of the two writers inserts once, reads no row back, and never updates or deletes');
}

// ---- E. strings and addresses ------------------------------------------------------------
section('E. No new string, no web purchase');
{
  const files = ['src/components/iap/ProOffer.tsx', 'src/lib/iap/report.ts', 'src/lib/iap/events.ts', 'src/lib/iap/events-server.ts', 'src/app/api/iap/event/route.ts'];
  for (const f of files) {
    // The two row names live in the dictionary's `pricing` block: a word, not an address.
    const c = read(f).replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '').replace(/\bwords\.pricing\.row(Summaries|Quizzes)\b/g, '');
    check(!/pricing|paddle|checkout|tryknowflow|https?:\/\//i.test(c), `${f.split('/').pop()}: no web purchase page, no outside address in the code`);
  }
  const po = read('src/components/iap/ProOffer.tsx').replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
  check(!/>[^<>{}\n]*[A-Za-z\u0600-\u06FF]{3,}[^<>{}\n]*</.test(po.replace(/<[A-Za-z][^>]*>/g, (m) => m.replace(/[A-Za-z]/g, '_'))), 'ProOffer.tsx types no user-facing word: every string comes from the approved dictionary');
  if (i18n) for (const locale of ['en', 'ar']) {
    const L = i18n.useTranslation(locale).dashboard.iap;
    check(['title', 'offerBody', 'offerButton', 'givesHeading', 'rowSubjects', 'rowMaterials', 'upTo'].every((k) => typeof L[k] === 'string' && L[k].length > 0) && L.upTo.includes('{n}'), `${locale}: the seven reused dashboard.iap strings exist (app v12)`);
  }
}

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) {
  for (const f of failures) console.log(`  ! ${f}`);
  process.exit(1);
}
