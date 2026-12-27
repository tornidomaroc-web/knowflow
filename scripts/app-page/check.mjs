/**
 * `/app`, THE META CAMPAIGN'S DESTINATION, AS SERVED AND AS DRAWN (2026-12-14;
 * .github/workflows/app-page.yml).
 *
 * A Meta Traffic ad points at tryknowflow.com/app. Its reviewer and its
 * crawler must get the page itself at that address, the page must not move
 * the visitor anywhere by itself, and the one gold button must carry the
 * campaign link exactly. This runs against a `next start` of this commit
 * (placeholder Supabase values, no secret, nothing deployed).
 *
 * PART 1, THE RESPONSE, per user agent (an iPhone's Safari, Instagram's
 * in-app browser, Android Chrome, a desk, and Meta's crawler in both of its
 * published spellings), redirects never followed:
 *   - GET /app is 200 with no Location, no Refresh and no Set-Cookie header;
 *   - the body is byte-identical for every user agent (nothing is chosen by
 *     device), is Arabic and right to left, and holds no meta refresh;
 *   - exactly one `a[data-kf-app-store]`, and its href, entity-decoded as a
 *     browser decodes it, equals the campaign link BYTE FOR BYTE; the link is
 *     read from src/lib/app-store-link.ts and held to a pinned sha256, so an
 *     edit of the constant fails here too;
 *   - no script, frame, image, stylesheet or preload from another origin;
 *   - the title, description, canonical, og:url, og:title and og:image are
 *     there, and og:url is the ad's own address;
 *   - a second path for a visitor without an iPhone: a link to the web
 *     sign-up, in the page's language.
 * Then /en/app and /ar/app (200, the same link), the app's own shell
 * (KnowFlowApp/2: 307 to the dashboard, the page is never shown there), and
 * two addresses this change must not have moved (/ and /about still 307 to
 * their language).
 *
 * THE HEADS (2026-12-26). The landing has its own title, description and share
 * picture; /app keeps its own, byte for byte. Every tag of /app's and
 * /en/app's head but the build's own files (stylesheets, scripts, preloads) is
 * held to scripts/app-page/head-app.json, frozen from main at 4b51eb4. A change
 * of /app's head that is meant is written there with `--write-head`, so it shows
 * in the diff. One tag, next-size-adjust, is served by a Linux build (CI, the
 * site) and never by a Windows one: it is held on Linux and left out of the
 * comparison on Windows, where --write-head refuses to write.
 * /ar and /en: the title, description, og: and twitter: tags are the
 * dictionary's, and the picture they name answers 200 as the committed file.
 * Forced: the site's title, the other language's picture, a moved /app.
 *
 * PART 2, THE DRAWING, in WebKit (Playwright's, the engine of the iPhone and
 * of Instagram's browser there) and in Chrome, signed out, at 393 x 852
 * (DPR 3, a phone's user agent) and 1280 x 800, /app and /en/app:
 *   - the page stays where it was opened for 4 s: one document request,
 *     the same document (a mark set on it is still there), the same
 *     address, and no request left the origin;
 *   - the button is whole inside the first screen, at least 44 pt tall, and
 *     its DOM href is the link, byte for byte; the web link is 44 pt too;
 *   - nothing overflows sideways; Arabic is laid out right to left;
 *   - a full-page screenshot of each.
 * The landing, /ar and /en, which shares the demo card (answer.*), is drawn in
 * the same engines, widths and themes: 200 where it was opened, the card
 * whole inside the window's width, no sideways overflow, the right direction,
 * a full-page screenshot. On both pages the card names no currency (public
 * v7, 2026-12-15), with the old dirham card as its forced case.
 * FORCED CASES, so the checks are not blind: on one render a meta refresh, a
 * changed href (one byte), and a third-party script are planted in the
 * served HTML (in memory) and each must be flagged.
 *
 * Usage: node --experimental-strip-types scripts/app-page/check.mjs --out <dir>
 *   env BASE (default http://127.0.0.1:3000), SITE (the build's
 *   NEXT_PUBLIC_SITE_URL, default BASE), PW_DIR (where playwright is
 *   installed; without it PART 2 is skipped and the run FAILS unless
 *   --http-only is given). --write-head writes head-app.json from the served
 *   pages and exits.
 */
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { installTsxHooks } from '../lib/tsx-hooks.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const out = resolve(args[args.indexOf('--out') + 1] || 'app-page-out');
const httpOnly = args.includes('--http-only');
const BASE = (process.env.BASE || 'http://127.0.0.1:3000').replace(/\/$/, '');
const SITE = (process.env.SITE || process.env.NEXT_PUBLIC_SITE_URL || BASE).replace(/\/$/, '');
mkdirSync(out, { recursive: true });

const fails = [];
const need = (ok, msg) => { console.log((ok ? 'ok   ' : 'FAIL ') + msg); if (!ok) fails.push(msg); return ok; };

// ── The link: one literal in the source, pinned here by hash ────────────────
const LINK_SHA256 = 'fe291b541ddc90acb5d7f55d8da0140fd72f9972829bcea895febf08ce810325';
const linkSrc = readFileSync(join(ROOT, 'src/lib/app-store-link.ts'), 'utf8');
const LINK = (linkSrc.match(/export const APP_STORE_CAMPAIGN_URL =\s*'([^']+)';/) || [])[1] || '';
need(createHash('sha256').update(LINK, 'utf8').digest('hex') === LINK_SHA256, `src/lib/app-store-link.ts holds the campaign link (sha256 ${LINK_SHA256.slice(0, 12)}...)`);

const UAS = {
  'iphone-safari': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1',
  'iphone-instagram': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 360.0.0.30.80 (iPhone15,2; iOS 18_6; ar_SA; ar; scale=3.00; 1179x2556; 680000000)',
  'android-chrome': 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  desk: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'meta-crawler': 'facebookexternalhit/1.1',
  'meta-crawler-long': 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
};
const APP_UA = `${UAS['iphone-safari'].replace(' Version/18.6', '').replace(' Safari/604.1', '')} KnowFlowApp/2`;

const get = async (path, ua, extra = {}) => {
  const res = await fetch(BASE + path, { redirect: 'manual', headers: { 'user-agent': ua, accept: 'text/html,application/xhtml+xml,*/*;q=0.8', ...extra } });
  const buf = Buffer.from(await res.arrayBuffer());
  return { status: res.status, headers: res.headers, buf, html: buf.toString('utf8') };
};
/** An attribute value as a browser reads it: the five named entities and numeric references. */
const decode = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e) => {
  const n = e.toLowerCase();
  if (n[0] === '#') return String.fromCodePoint(n[1] === 'x' ? parseInt(n.slice(2), 16) : parseInt(n.slice(1), 10));
  return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[n];
});
const attr = (tag, name) => { const m = tag.match(new RegExp(`\\s${name}="([^"]*)"`, 'i')); return m ? decode(m[1]) : null; };
const tags = (html, name) => html.match(new RegExp(`<${name}\\b[^>]*>`, 'gi')) || [];
const meta = (html, key) => { const t = tags(html, 'meta').find((x) => attr(x, 'property') === key || attr(x, 'name') === key); return t ? attr(t, 'content') : null; };

/** Everything PART 1 reads in a body. Returns findings; `signup` is the expected web link. */
function bodyFindings(html, { lang, dir, signup, ogUrl }) {
  const f = [];
  const htmlTag = tags(html, 'html')[0] || '';
  if (attr(htmlTag, 'lang') !== lang || attr(htmlTag, 'dir') !== dir) f.push(`<html> is lang=${attr(htmlTag, 'lang')} dir=${attr(htmlTag, 'dir')}, want ${lang} ${dir}`);
  if (tags(html, 'meta').some((t) => /http-equiv\s*=\s*["']?refresh/i.test(t))) f.push('a meta refresh');
  const buttons = tags(html, 'a').filter((t) => /\sdata-kf-app-store(=|\s|>)/.test(t));
  if (buttons.length !== 1) f.push(`${buttons.length} a[data-kf-app-store], want exactly 1`);
  else {
    const href = attr(buttons[0], 'href') ?? '';
    if (Buffer.compare(Buffer.from(href, 'utf8'), Buffer.from(LINK, 'utf8')) !== 0) f.push(`the button's href is not the campaign link byte for byte: ${JSON.stringify(href)}`);
    if (attr(buttons[0], 'target') || /\sdownload(=|\s|>)/.test(buttons[0])) f.push('the button carries target or download');
  }
  const stores = tags(html, 'a').filter((t) => /apps\.apple\.com|itunes\.apple\.com/.test(attr(t, 'href') ?? ''));
  if (stores.length !== 1) f.push(`${stores.length} links to the App Store, want exactly 1 (the button)`);
  const foreign = [];
  for (const [name, key] of [['script', 'src'], ['iframe', 'src'], ['img', 'src'], ['link', 'href'], ['source', 'src'], ['embed', 'src'], ['object', 'data']]) {
    for (const t of tags(html, name)) {
      const v = attr(t, key);
      if (!v || /^(\/(?!\/)|#|data:)/.test(v)) continue;
      // <link rel=canonical|alternate> are addresses, not loads.
      if (name === 'link' && /^(canonical|alternate)$/i.test(attr(t, 'rel') ?? '')) continue;
      if (!v.startsWith(SITE + '/') && !v.startsWith(BASE + '/')) foreign.push(`${name} ${v}`);
    }
  }
  if (foreign.length) f.push(`loads from another origin: ${foreign.join(', ')}`);
  if (!tags(html, 'a').some((t) => attr(t, 'href') === signup)) f.push(`no link to ${signup} (the path for a visitor without an iPhone)`);
  const title = (html.match(/<title>([^<]*)<\/title>/) || [])[1] || '';
  if (!/KnowFlow/.test(title) || !/iPhone/.test(title)) f.push(`the title does not name KnowFlow and iPhone: ${JSON.stringify(title)}`);
  if (!(meta(html, 'description') || '').length) f.push('no description');
  if (meta(html, 'og:url') !== ogUrl) f.push(`og:url is ${meta(html, 'og:url')}, want ${ogUrl}`);
  if (!(meta(html, 'og:title') || '').length) f.push('no og:title');
  if (!/\/opengraph-image/.test(meta(html, 'og:image') || '')) f.push(`og:image is ${meta(html, 'og:image')}`);
  const canon = tags(html, 'link').find((t) => attr(t, 'rel') === 'canonical');
  if (!canon || attr(canon, 'href') !== ogUrl) f.push(`canonical is ${canon ? attr(canon, 'href') : 'missing'}, want ${ogUrl}`);
  return f;
}

// ── PART 1 ───────────────────────────────────────────────────────────────────
const report = { link: LINK, base: BASE, site: SITE, http: {}, renders: [], forced: [] };
const AR = { lang: 'ar', dir: 'rtl', signup: '/ar/signup', ogUrl: `${SITE}/app`, switchTo: '/en/app' };
const EN = { lang: 'en', dir: 'ltr', signup: '/en/signup', ogUrl: `${SITE}/en/app`, switchTo: '/ar/app' };
let firstHash = null;
let arHtml = '';
for (const [name, ua] of Object.entries(UAS)) {
  const r = await get('/app', ua);
  const sha = createHash('sha256').update(r.buf).digest('hex');
  report.http[name] = { status: r.status, bytes: r.buf.length, sha256: sha, location: r.headers.get('location'), setCookie: r.headers.get('set-cookie') };
  need(r.status === 200, `/app as ${name}: HTTP ${r.status} (want 200)`);
  need(!r.headers.get('location') && !r.headers.get('refresh'), `/app as ${name}: no Location and no Refresh header`);
  need(!r.headers.get('set-cookie'), `/app as ${name}: no cookie is set`);
  if (r.status !== 200) continue;
  const f = bodyFindings(r.html, AR);
  need(f.length === 0, `/app as ${name}: the page, the one button and its exact link${f.length ? ' -> ' + f.join('; ') : ''}`);
  if (firstHash === null) { firstHash = sha; arHtml = r.html; }
  else need(sha === firstHash, `/app as ${name}: the same bytes as for the first user agent (${sha.slice(0, 12)})`);
}
{
  const en = await get('/en/app', UAS['iphone-safari']);
  need(en.status === 200, `/en/app: HTTP ${en.status}`);
  const f = en.status === 200 ? bodyFindings(en.html, EN) : ['not read'];
  need(f.length === 0, `/en/app: the English page, the same link${f.length ? ' -> ' + f.join('; ') : ''}`);
  const ar = await get('/ar/app', UAS['meta-crawler']);
  need(ar.status === 200 && bodyFindings(ar.html, AR).length === 0, `/ar/app: HTTP ${ar.status}, the same Arabic page`);
  // The app's own shell never sees the page.
  for (const p of ['/app', '/ar/app', '/en/app']) {
    const r = await get(p, APP_UA);
    const want = p === '/en/app' ? '/en/dashboard' : '/ar/dashboard';
    const loc = r.headers.get('location') || '';
    need(r.status === 307 && new URL(loc, BASE).pathname === want, `${p} from the app's shell (KnowFlowApp/2): ${r.status} to ${loc || '(none)'} (want 307 to ${want})`);
  }
  // Unmoved: every other address without a language is still sent to its language.
  for (const [p, want] of [['/', '/ar'], ['/about', '/ar/about'], ['/apps', '/ar/apps'], ['/app/x', '/ar/app/x']]) {
    const r = await get(p, UAS['meta-crawler']);
    const loc = r.headers.get('location') || '';
    need(r.status === 307 && new URL(loc, BASE).pathname === want, `${p}: still ${r.status} to ${loc || '(none)'} (want 307 to ${want})`);
  }
}
// Forced cases on the served Arabic body, in memory.
if (arHtml) {
  const cases = {
    'meta refresh': arHtml.replace('</head>', '<meta http-equiv="refresh" content="0;url=https://apps.apple.com/"></head>'),
    'href changed by one byte': arHtml.replace('ct=meta-reel7-ksa', 'ct=meta-reel7-ksA'),
    'a second App Store link': arHtml.replace('</main>', '<a href="https://apps.apple.com/app/id6820418649">x</a></main>'),
    'a third-party script': arHtml.replace('</head>', '<script src="https://connect.facebook.net/en_US/fbevents.js"></script></head>'),
    'the web path removed': arHtml.split('href="/ar/signup"').join('href="/ar/nowhere"'),
  };
  for (const [kind, html] of Object.entries(cases)) {
    const changed = html !== arHtml;
    const caught = changed && bodyFindings(html, AR).length > 0;
    report.forced.push({ kind, planted: changed, caught });
    need(caught, `forced case "${kind}": ${changed ? (caught ? 'flagged' : 'NOT flagged, the check is blind') : 'could not be planted'}`);
  }
}

// ── The heads ────────────────────────────────────────────────────────────────
/** The head's tags in order, without the build's own files, whose names change with every build. */
const headTags = (html) => ((html.split('</head>')[0].match(/<title>[^<]*<\/title>|<(?:meta|link)\b[^>]*>/g)) || [])
  .filter((t) => !/ rel="(?:stylesheet|preload|modulepreload|preconnect)"/.test(t)).map((t) => t.split(SITE).join('{SITE}'));
const HEAD_FILE = join(ROOT, 'scripts/app-page/head-app.json');
// Next finds its own font modules by '/next-font-loader/index.js?', with forward slashes, so a Windows
// build finds none and its pages lack this tag (next-font-manifest-plugin.js, Next 15.5.15).
const LINUX_ONLY = '<meta name="next-size-adjust" content=""/>';
if (args.includes('--write-head')) {
  if (process.platform === 'win32') { console.error('--write-head: a Windows build lacks next-size-adjust; write the file from a Linux build'); process.exit(1); }
  const heads = {};
  for (const p of ['/app', '/en/app']) heads[p] = headTags((await get(p, UAS['meta-crawler'])).html);
  writeFileSync(HEAD_FILE, JSON.stringify(heads, null, 1) + '\n');
  console.log(`wrote ${HEAD_FILE}`);
  process.exit(0);
}
{
  const frozen = JSON.parse(readFileSync(HEAD_FILE, 'utf8'));
  if (process.platform === 'win32') for (const p of Object.keys(frozen)) frozen[p] = frozen[p].filter((t) => t !== LINUX_ONLY);
  const same = (path, html) => { const got = headTags(html); const want = frozen[path]; return [...want.filter((t) => !got.includes(t)).map((t) => `gone: ${t}`), ...got.filter((t) => !want.includes(t)).map((t) => `new: ${t}`), ...(got.join('\n') === want.join('\n') ? [] : ['the order or number of the tags changed'])]; };
  for (const path of ['/app', '/en/app']) {
    const f = same(path, (await get(path, UAS['meta-crawler'])).html);
    need(f.length === 0, `${path}: its ${frozen[path].length} head tags are byte for byte the frozen ones${f.length ? ' -> ' + f.join('; ') : ''}`);
  }
  installTsxHooks(ROOT);
  const { ar } = await import('../../src/lib/i18n/locales/ar.ts');
  const { en } = await import('../../src/lib/i18n/locales/en.ts');
  const pictures = {};
  const landing = {};
  const headFindings = (locale, html) => {
    const { meta: own, hero } = { ar, en }[locale].landing2;
    const f = [];
    const title = decode((html.match(/<title>([^<]*)<\/title>/) || [])[1] || '');
    for (const [key, got, want] of [['title', title, own.title], ['og:title', meta(html, 'og:title'), own.title], ['twitter:title', meta(html, 'twitter:title'), own.title],
      ...['description', 'og:description', 'twitter:description'].map((k) => [k, meta(html, k), hero.text]),
      ...['og:image:alt', 'twitter:image:alt'].map((k) => [k, meta(html, k), own.imageAlt]),
      ['og:image:width', meta(html, 'og:image:width'), '1200'], ['og:image:height', meta(html, 'og:image:height'), '630'],
      ['og:url', meta(html, 'og:url'), `${SITE}/${locale}`], ['twitter:card', meta(html, 'twitter:card'), 'summary_large_image']]) if (got !== want) f.push(`${key} is ${JSON.stringify(got)}`);
    for (const k of ['og:image', 'twitter:image']) if (!new RegExp(`^${SITE.replace(/[.]/g, '\\.')}/_next/static/media/share-card-${locale}\\.[0-9a-f]+\\.png$`).test(meta(html, k) || '')) f.push(`${k} is ${meta(html, k)}`);
    return f;
  };
  for (const locale of ['ar', 'en']) {
    landing[locale] = (await get(`/${locale}`, UAS['meta-crawler'])).html;
    const f = headFindings(locale, landing[locale]);
    need(f.length === 0, `/${locale}: its own title, description and share picture${f.length ? ' -> ' + f.join('; ') : ''}`);
    const url = meta(landing[locale], 'og:image') || '';
    const r = await get(url.startsWith(SITE) ? url.slice(SITE.length) : '/none', UAS['meta-crawler']);
    pictures[locale] = url;
    const file = readFileSync(join(ROOT, `src/components/landing2/share-card-${locale}.png`));
    need(r.status === 200 && r.headers.get('content-type') === 'image/png' && Buffer.compare(r.buf, file) === 0, `/${locale}: the picture answers ${r.status} ${r.headers.get('content-type')}, ${r.buf.length} bytes, the committed file`);
  }
  const siteTitle = decode((landing.ar.match(/<title>([^<]*)<\/title>/) || [])[1] || '');
  const plants = {
    "the landing with the site's title": () => headFindings('ar', landing.ar.split(siteTitle).join(`KnowFlow · ${ar.hero.title}`)),
    "the landing with the other language's picture": () => headFindings('ar', landing.ar.split(pictures.ar).join(pictures.en)),
    'the landing with no picture': () => headFindings('en', landing.en.replace(/<meta [^>]*:image[^>]*>/g, '')),
    '/app with one tag gone': () => same('/app', arHtml.replace(/<link rel="canonical"[^>]*>/, '')),
    "/app with the landing's title": () => same('/app', arHtml.replace(/<title>[^<]*<\/title>/, () => `<title>${siteTitle}</title>`)),
    "/app with the landing's picture": () => same('/app', arHtml.replace(/\/ar\/opengraph-image\?[0-9a-f]+/, () => '/_next/static/media/share-card-ar.png')),
  };
  for (const [kind, run] of Object.entries(plants)) { const caught = run().length > 0; report.forced.push({ kind, caught }); need(caught, `forced case "${kind}": ${caught ? 'flagged' : 'NOT flagged, the check is blind'}`); }
}

// ── The demo card names no currency (public v7, 2026-12-15) ─────────────────
// The ad's audience is in Saudi Arabia, the Gulf and Morocco; the card's worked
// answer (answer.*, shared by /app and the landing) must fit all of them.
const CURRENCY = /درهم|دراهم|ريال|دينار|جنيه|ليرة|ر\.س|د\.إ|\b(MAD|SAR|AED|KWD|QAR|BHD|OMR|USD|EUR|dirhams?|riyals?|dinars?|dollars?|euros?)\b|[$€£¥]/i;
function cardFindings(text) {
  const hit = text.match(CURRENCY);
  return hit ? [`the demo card names a currency: "${hit[0]}"`] : [];
}
// Forced case: the card as it read before v7 must be flagged.
need(cardFindings('40 وحدة. نقسم التكاليف الثابتة (600 درهم) على هامش المساهمة (15 درهمًا للوحدة).').length > 0, 'forced case "the dirham card": flagged');

// ── PART 2 ───────────────────────────────────────────────────────────────────
if (!process.env.PW_DIR) {
  need(httpOnly, 'PW_DIR is not set: the WebKit and Chrome renders did not run (pass --http-only to allow)');
} else {
  const require = createRequire(join(resolve(process.env.PW_DIR), 'noop.js'));
  const { webkit, chromium } = require('playwright');
  const VIEWS = {
    393: { viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: UAS['iphone-safari'] },
    1280: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false, userAgent: UAS.desk },
  };
  const ENGINES = { webkit: () => webkit.launch(), chrome: () => chromium.launch({ channel: 'chrome' }) };
  for (const [engine, launch] of Object.entries(ENGINES)) {
    const browser = await launch();
    for (const [width, view] of Object.entries(VIEWS)) {
      for (const [path, expect] of [['/app', AR], ['/en/app', EN]]) {
        for (const theme of ['light', 'dark']) {
          const key = `${engine}-${width}-${expect.lang}-${theme}`;
          const opts = { ...view, locale: 'ar-SA' };
          if (engine === 'chrome') delete opts.isMobile; // Chrome's mobile emulation is not what is under test; the width is.
          const ctx = await browser.newContext(opts);
          if (theme === 'dark') await ctx.addCookies([{ name: 'kf-theme', value: 'dark', url: BASE }]);
          const page = await ctx.newPage();
          const offOrigin = [];
          const docs = [];
          page.on('request', (q) => { const u = q.url(); if (!u.startsWith(BASE + '/') && !u.startsWith('data:') && !u.startsWith('blob:')) offOrigin.push(u); });
          // A document is a navigation REQUEST of the main frame. `framenavigated` also fires for the router's own
          // history.replaceState at hydration (same document, same address), which the first run of this check counted.
          page.on('request', (q) => { if (q.isNavigationRequest() && q.frame() === page.mainFrame()) docs.push(q.url()); });
          const res = await page.goto(BASE + path, { waitUntil: 'load' });
          await page.evaluate(() => document.fonts.ready.then(() => true));
          // A mark on this document: gone after 4 s only if another document took its place.
          await page.evaluate(() => { window.__kfSameDocument = true; });
          await page.waitForTimeout(4000);
          const m = await page.evaluate(() => {
            const box = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height }; };
            const card = document.querySelector('.hero-card');
            const b = document.querySelector('a[data-kf-app-store]');
            const w = document.querySelector('[data-kf-app-web] a');
            const root = document.querySelector('[data-kf-app-page]');
            return {
              href: location.href, button: box(b), buttonHref: b ? b.getAttribute('href') : null, buttonText: b ? b.innerText.trim() : null,
              web: box(w), webHref: w ? w.getAttribute('href') : null,
              innerW: innerWidth, innerH: innerHeight, scrollW: document.documentElement.scrollWidth,
              dir: root ? getComputedStyle(root).direction : null, theme: document.documentElement.getAttribute('data-theme'),
              h1: (document.querySelector('main h1') || {}).innerText || null,
              refresh: !!document.querySelector('meta[http-equiv="refresh" i]'),
              sameDocument: window.__kfSameDocument === true,
              card: box(card), cardText: card ? card.textContent : null,
              // The header's language switch, bar and menu, AFTER hydration: the twin, never the landing.
              switchHrefs: [...document.querySelectorAll('header a[hreflang]')].map((a) => a.getAttribute('href')),
            };
          });
          const f = [...cardFindings(m.cardText || '')];
          if (!m.card) f.push('no demo card');
          if (!res || res.status() !== 200) f.push(`HTTP ${res ? res.status() : 'none'}`);
          if (m.href !== BASE + path || docs.length !== 1 || !m.sameDocument) f.push(`the page moved: now ${m.href}, ${docs.length} document(s) ${JSON.stringify(docs)}`);
          if (offOrigin.length) f.push(`requests left the origin: ${offOrigin.slice(0, 5).join(', ')}`);
          if (m.refresh) f.push('a meta refresh in the DOM');
          if (m.buttonHref !== LINK) f.push(`the button's DOM href is ${JSON.stringify(m.buttonHref)}`);
          if (!m.button || m.button.height < 44 || m.button.width < 200) f.push(`the button is ${m.button ? `${m.button.width} x ${m.button.height}` : 'missing'} (want at least 200 x 44)`);
          else if (m.button.top < 0 || m.button.bottom > m.innerH || m.button.left < 0 || m.button.right > m.innerW) f.push(`the button is not whole inside the first screen: ${JSON.stringify(m.button)} in ${m.innerW} x ${m.innerH}`);
          if (!m.web || m.web.height < 44) f.push(`the web link is ${m.web ? m.web.height : 'missing'} tall (want 44)`);
          if (m.webHref !== expect.signup) f.push(`the web link goes to ${m.webHref}, want ${expect.signup}`);
          if (m.scrollW > m.innerW) f.push(`the page is ${m.scrollW} wide in a ${m.innerW} window`);
          if (m.dir !== expect.dir) f.push(`laid out ${m.dir}, want ${expect.dir}`);
          if ((m.theme || 'light') !== theme) f.push(`drawn in ${m.theme || 'light'}, asked ${theme}`);
          if (m.switchHrefs.length !== 2 || m.switchHrefs.some((h) => h !== expect.switchTo)) f.push(`the language switch goes to ${JSON.stringify(m.switchHrefs)}, want ${expect.switchTo} twice`);
          await page.screenshot({ path: join(out, `${key}.png`), fullPage: true });
          report.renders.push({ key, path, ...m, offOrigin, docs, findings: f });
          need(f.length === 0, `${key} (${path}): stays put, the button whole in the first screen with the exact link, no overflow${f.length ? ' -> ' + f.join('; ') : ''}`);
          await ctx.close();
        }
      }
      // The home page (landing PR 1): its own drawing now, not the demo card. Drawn here so WebKit sees it.
      for (const [path, expect] of [['/ar', AR], ['/en', EN]]) {
        for (const theme of ['light', 'dark']) {
          const key = `${engine}-${width}-landing-${expect.lang}-${theme}`;
          const opts = { ...view, locale: 'ar-SA' };
          if (engine === 'chrome') delete opts.isMobile;
          const ctx = await browser.newContext(opts);
          if (theme === 'dark') await ctx.addCookies([{ name: 'kf-theme', value: 'dark', url: BASE }]);
          const page = await ctx.newPage();
          const res = await page.goto(BASE + path, { waitUntil: 'load' });
          await page.evaluate(() => document.fonts.ready.then(() => true));
          const m = await page.evaluate(() => {
            const c = document.querySelector('[data-kf-landing2] .l2-stage');
            const r = c && c.getBoundingClientRect();
            return {
              href: location.href, innerW: innerWidth, scrollW: document.documentElement.scrollWidth,
              dir: getComputedStyle(document.querySelector('main') || document.body).direction,
              card: r ? { top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height } : null,
              // .l2 cuts what is too wide, so the page's own width cannot show it: every word's box is read.
              cut: (() => { const out = []; const w = document.createTreeWalker(document.querySelector('[data-kf-landing2]') || document.body, NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) { if (!n.data.trim() || n.parentElement.closest('script, style, noscript, .sr-only')) continue; const g = document.createRange(); g.selectNodeContents(n); for (const b of g.getClientRects()) if (b.width > 0 && (b.left < -0.5 || b.right > innerWidth + 0.5)) out.push(n.data.trim().slice(0, 40)); } return out; })(),
              badge: [...document.querySelectorAll('.l2-badge img')].filter((i) => i.getClientRects().length).map((i) => i.naturalWidth),
            };
          });
          const f = [];
          if (!res || res.status() !== 200) f.push(`HTTP ${res ? res.status() : 'none'}`);
          if (m.href !== BASE + path) f.push(`the page moved: now ${m.href}`);
          if (!m.card) f.push("no hero drawing");
          else if (m.card.left < 0 || m.card.right > m.innerW) f.push(`the hero drawing leaves the window: ${JSON.stringify(m.card)}`);
          if (m.badge.length !== 1 || !m.badge[0]) f.push(`Apple's badge: ${m.badge.length} drawn, widths ${JSON.stringify(m.badge)}, want one, loaded`);
          if (m.cut.length) f.push(`words cut at the window's edge: ${m.cut.join(', ')}`);
          if (m.scrollW > m.innerW) f.push(`the page is ${m.scrollW} wide in a ${m.innerW} window`);
          if (m.dir !== expect.dir) f.push(`laid out ${m.dir}, want ${expect.dir}`);
          await page.screenshot({ path: join(out, `${key}.png`), fullPage: true });
          report.renders.push({ key, path, ...m, findings: f });
          need(f.length === 0, `${key} (${path}): the home page's drawing whole, the badge loaded, no overflow${f.length ? ' -> ' + f.join('; ') : ''}`);
          await ctx.close();
        }
      }
    }
    await browser.close();
  }
}

writeFileSync(join(out, 'report.json'), JSON.stringify({ ...report, failures: fails }, null, 1));
console.log(`\n${fails.length} failure(s); report at ${join(out, 'report.json')}`);
process.exit(fails.length ? 1 : 0);
