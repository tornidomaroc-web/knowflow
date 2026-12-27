/**
 * Executable proof for the home page, /ar and /en (landing PR 1, 2026-12-23).
 *
 * The REAL page is rendered with react-dom/server for both locales, and its
 * sources are read:
 *   1. Eight sections, one h1, one of everything the page needs without a
 *      script: both ways in, both doors, the bar hidden, the question's
 *      answer in <noscript>. The HTML stays small and loads no outside file.
 *   2. The doors: the inline script and landingDevice() agree on every user
 *      agent below; landing2.css has a rule for each door class the page uses.
 *   3. Apple: every App Store link is the campaign link to the character, and
 *      the badge is Apple's own file, byte for byte.
 *   4. Every number the copy says is the code's constant.
 *   5. No disputed ATP figure in either dictionary's lesson.
 *   6. The phone's bar: stickShows() at its edges.
 *   7. Words: no line can end on a leaning word, sizes are isolated whole.
 *   8. STILL and iOS 15 safe: no animation, transition or newer CSS in
 *      landing2.css; every rule is the landing's own.
 *   9. /app's hero demo (HeroDemo.tsx) keeps its start states behind
 *      `prefers-reduced-motion: no-preference` in globals.css.
 *  10. The page's own head and share picture (2026-12-26): the title, the
 *      description, the picture and its words are the landing's in both
 *      languages; /app's stay as frozen in scripts/app-page/head-app.json;
 *      each picture is the recorded file, 1200 x 630, under WhatsApp's 600 KB,
 *      its words are today's dictionary words; and in the Arabic one the file
 *      name's ".pdf" is isolated, read from the picture's own pixels.
 *      scripts/app-page/check.mjs holds the same heads as a server sends them.
 *  11. The motion (landing PR B, motion.css): every rule stands inside the guard
 *      (a screen, no reduced motion asked); only transform and opacity move,
 *      once, letting go at the end; no headline, sentence, button, badge or
 *      plan is a target; nothing newer than iOS 15; the server's HTML names no
 *      scene. design-c's checks 64 to 69 hold the same page as a browser moves it.
 * Forced: each rule of 2 to 8, 10 and 11 is run on a broken copy and must refuse it.
 *
 * Tier 0: no network, no credential, no database, no app.
 *
 * Usage: node --experimental-strip-types scripts/verify-landing.mjs
 */
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, resolve as resolvePath } from 'node:path';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import { installTsxHooks } from './lib/tsx-hooks.mjs';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
// The daily caps sit in a module that also talks to the database; nothing here calls it.
installTsxHooks(ROOT, {
  '@/lib/supabase/server': `export async function createClient() { throw new Error('no database in this proof'); }`,
  // The layout names its font as it loads; only its metadata is read here.
  'next/font/google': `export const Rubik = () => ({ variable: 'font' });`,
});
const failures = [];
const check = (ok, msg) => { if (!ok) failures.push(msg); };
/** A rule returns what is wrong: it must pass the real thing and refuse the planted one. */
const hold = (name, rule, real, planted) => {
  const said = rule(real);
  check(said.length === 0, `${name}: ${said.join('; ')}`);
  const seen = rule(planted);
  check(seen.length > 0, `${name}: BLIND, the planted case was not refused`);
  console.error(`${said.length ? 'FAIL' : 'ok  '} ${name} (planted: ${seen.length ? 'refused' : 'MISSED'})`);
};
const load = async (p) => import(pathToFileURL(resolvePath(ROOT, p)).href);
const read = (p) => readFileSync(resolvePath(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const { renderToStaticMarkup } = await import('react-dom/server');

const { ar } = await load('src/lib/i18n/locales/ar.ts');
const { en } = await load('src/lib/i18n/locales/en.ts');
const { default: LandingPage } = await load('src/app/[locale]/(site)/page.tsx');
const pages = {};
for (const locale of ['ar', 'en']) pages[locale] = renderToStaticMarkup(await LandingPage({ params: Promise.resolve({ locale }) }));

// 1. Structure, as a visitor with no script gets it.
for (const [locale, html] of Object.entries(pages)) {
  const n = (re) => (html.match(re) ?? []).length;
  console.error(`${locale}: ${n(/<section/g)} sections, ${html.length} characters of HTML`);
  check(n(/<section/g) === 8, `${locale}: ${n(/<section/g)} sections, want 8`);
  check(n(/<h1/g) === 1 && /<h1 data-kf-hero-title/.test(html), `${locale}: not exactly one h1`);
  check(n(/data-l2-door=/g) === 2 && n(/data-l2-start=/g) >= 2 && n(/data-l2-store="badge"/g) === 2, `${locale}: a door, a start link or a badge is missing from the HTML`);
  check(/data-l2-stick="off"/.test(html), `${locale}: the bar is not hidden in the server's HTML`);
  check(/<noscript>[\s\S]*?l2-said/.test(html), `${locale}: no answer for a visitor without JavaScript`);
  check(!/<script[^>]+src=|<iframe|<video|<link(?! rel="preload" as="image")/.test(html) && n(/<img/g) === 3 && !/(?:src|href)="https?:(?!\/\/apps\.apple\.com)/.test(html), `${locale}: the landing loads something besides the app icon and Apple's badge`);
  check(html.length < 90000, `${locale}: the landing HTML is ${html.length} characters, over 90,000`);
  check(!html.includes('data-kf-device="'), `${locale}: the server's HTML names a device`);
}

// 2. The doors.
const { landingDevice, DEVICE_BOOT_SCRIPT, DEVICE_ATTRIBUTE } = await load('src/components/landing2/device.ts');
const UAS = [
  ['iphone', 'Mozilla/5.0 (iPhone; CPU iPhone OS 15_8 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6 Mobile/15E148 Safari/604.1'],
  ['iphone', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 390.0'],
  ['android', 'Mozilla/5.0 (Linux; Android 15; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36'],
  ['other', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15'],
  ['other', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'],
  ['other', ''],
];
const boot = (script, userAgent) => { let got = null; vm.runInNewContext(script, { navigator: { userAgent }, document: { documentElement: { setAttribute: (k, v) => { if (k === DEVICE_ATTRIBUTE) got = v; } } } }); return got; };
hold('2 the inline script and landingDevice() agree', (script) => UAS.filter(([want, ua]) => landingDevice(ua) !== want || boot(script, ua) !== want).map(([want, ua]) => `${want} is taken for ${landingDevice(ua)} / ${boot(script, ua)} (${ua.slice(0, 40)})`), DEVICE_BOOT_SCRIPT, DEVICE_BOOT_SCRIPT.replace('/Android/i', '/Androyd/i'));
const css = read('src/components/landing2/landing2.css');
const rules = css.replace(/\/\*[\s\S]*?\*\//g, '');
hold('2 each door class has its rule', (sheet) => ['l2-only-iphone', 'l2-only-other', 'l2-not-iphone', 'l2-for-iphone', 'l2-for-web', 'l2-store-plain'].filter((k) => !new RegExp(`^html[^{]*\\.${k}\\b`, 'm').test(sheet) || !pages.ar.includes(k)).map((k) => `no rule or no use of ${k}`), rules, rules.replaceAll('.l2-store-plain', '.l2-x'));

// 3. Apple.
const LINK = 'https://apps.apple.com/app/apple-store/id6820418649?pt=129370782&ct=web-landing&mt=8';
hold('3 every App Store link is the campaign link', (html) => { const h = [...html.matchAll(/href="([^"]*apple\.com[^"]*)"/g)].map((m) => m[1].replace(/&amp;/g, '&')); return h.length < 4 ? [`${h.length} links`] : h.filter((x) => x !== LINK); }, pages.ar + pages.en, pages.ar.replace('web-landing', 'web-app-page'));
hold("3 the badge is Apple's file", (bytes) => (createHash('sha256').update(bytes).digest('hex') === 'a26fc5b38380272c92e9019a2eb8b45542a66814b3e2b203772db8904b9fb99f' ? [] : ['its sha256 is another']), readFileSync(resolvePath(ROOT, 'src/components/landing2/app-store-badge.svg')), Buffer.from('<svg/>'));

// 4. Every number is the code's.
const { MAX_PAGE_PHOTOS } = await load('src/lib/page-reader.ts');
const { MAX_UPLOAD_BYTES } = await load('src/lib/upload-limits.ts');
const { MISTAKE_INTERVALS } = await load('src/lib/mistakes/schedule.ts');
const { planFigures } = await load('src/lib/plans/plan-figures.ts');
const QUIZ = Number(/const QUIZ_QUESTION_COUNT = (\d+);/.exec(read('src/app/api/quiz/generate/route.ts'))?.[1]);
const WINDOW = Number(/AI_ALLOWANCE_WINDOW_DAYS = (\d+);/.exec(read('src/lib/ai-allowance.ts'))?.[1]);
const [free, pro] = [planFigures('free'), planFigures('pro')];
const FIVE = { ar: { 5: 'خمسة' }, en: { 5: 'Five' } };
const nums = (s) => (s.match(/\d+/g) ?? []).map(Number).join();
const figures = (dict) => (L) => [
  [nums(L.scan.iphone), `${MAX_PAGE_PHOTOS}`, 'pages in a scan'],
  [nums(L.scan.web), `${MAX_UPLOAD_BYTES / 1024 / 1024}`, 'MB a file'],
  [L.quiz.text.startsWith(`${FIVE[dict][QUIZ]} `), true, 'questions in a quiz'],
  [nums(L.mistakes.days.join(' ')), MISTAKE_INTERVALS.slice(1).join(), 'days before a question returns'],
  [MISTAKE_INTERVALS[0], 1, 'the first return, tomorrow'],
  [nums(L.plans.note), `${WINDOW}`, 'the allowance window'],
  // The note names no count: the two plans' summaries and quizzes are rows of the table, and differ.
  [pro.summaries > free.summaries && pro.quizzes > free.quizzes, true, 'Pro raises summaries and quizzes'],
].filter(([a, b]) => a !== b).map(([a, b, what]) => `${what}: the page says ${a}, the code ${b}`);
for (const [k, d] of [['ar', ar], ['en', en]]) hold(`4 every number is the code's (${k})`, figures(k), d.landing2, { ...d.landing2, scan: { ...d.landing2.scan, iphone: d.landing2.scan.iphone.replace('10', '12') } });

// 5. The disputed figure.
const leaves = (o) => (typeof o === 'string' ? [o] : Object.values(o).flatMap(leaves));
for (const [k, d] of [['ar', ar], ['en', en]]) hold(`5 no disputed ATP figure (${k})`, (list) => list.filter((s) => /(?:^|\D)3[1-9](?!\d)|[\u0660-\u0669]/.test(s)), leaves(d.landing2), ['36 to 38 ATP']);

// 6. The bar.
const { stickShows, STICK_GAP } = await load('src/components/landing2/stick.ts');
const at = { viewport: 800, bar: 76, cta: { top: -200, bottom: -1 }, doors: { top: 900, bottom: 1500 }, lasts: [{ top: 300, bottom: 330 }] };
const barTop = at.viewport - at.bar;
const BAR = [
  [at, true, 'between the two doors'],
  [{ ...at, cta: { top: -50, bottom: 1 } }, false, "the hero's buttons still show"],
  [{ ...at, doors: { top: 799, bottom: 1500 } }, false, 'the doors have entered'],
  [{ ...at, lasts: [{ top: barTop - 20, bottom: barTop - STICK_GAP + 1 }] }, false, 'a last line touches it'],
  [{ ...at, lasts: [{ top: barTop - 40, bottom: barTop - STICK_GAP }] }, true, 'a last line is just above it'],
  [{ ...at, lasts: [{ top: 799, bottom: 830 }] }, false, 'a last line comes in from below'],
  [{ ...at, lasts: [{ top: 800, bottom: 830 }] }, true, 'a last line is still below the screen'],
];
hold('6 when the bar shows', (f) => BAR.filter(([s, want]) => f(s) !== want).map(([, want, why]) => `${want ? 'hidden' : 'shown'} though ${why}`), stickShows, () => true);
check((pages.ar.match(/data-l2-last=/g) ?? []).length === 7, 'not every section before the doors marks its last line (data-l2-last)');

// 7. Words.
const { landingWords } = await load('src/components/landing2/LandingText.tsx');
const LEAN = /(?:^|[ \u00A0])(?:\p{L}\p{M}*){1,2} |(?:^|[ \u00A0])\u0648?(?:\u0625\u0644\u0649|\u0639\u0644\u0649|\u062D\u062A\u0649|\d+|the|and|any) /u;
for (const [k, d] of [['ar', ar], ['en', en]]) hold(`7 no breakable space after a leaning word (${k})`, (f) => leaves(d.landing2).map(f).filter((s) => LEAN.test(s)), landingWords, (s) => s);
check(/<bdi dir="ltr"[^>]*>4[ \u00A0]MB<\/bdi>/.test(pages.ar), '"4 MB" is not one left-to-right unit in the Arabic page');

// 8. Still, and iOS 15.
hold('8 no motion and nothing newer than iOS 15 in landing2.css', (sheet) => [...sheet.matchAll(/@keyframes|\banimation|\btransition|:has\(|color-mix|@container|@layer|\b\d+dvh|(?:^|[{;])\s*(?:rotate|scale|translate)\s*:|&/gm)].map((m) => m[0]), rules, `${rules}\n.l2 { transition: all 1s }`);
hold('8 the same, a one-line rotate', (sheet) => [...sheet.matchAll(/(?:^|[{;])\s*(?:rotate|scale|translate)\s*:/gm)].map((m) => m[0]), rules, `${rules}\n.l2-x { top: 0; rotate: -4deg; }`);
hold("8 every rule is the landing's own", (sheet) => [...sheet.replace(/@media[^{]*\{/g, '').matchAll(/([^{}]+)\{[^{}]*\}/g)].flatMap((m) => m[1].split(',')).map((s) => s.trim()).filter((s) => s && !/\.l2\b|\.l2-|^#how-it-works$|^#doors$/.test(s)), rules, `${rules}\n.kf-card { color: red }`);
check(/import '@\/components\/landing2\/landing2\.css'/.test(read('src/app/[locale]/(site)/page.tsx')), 'the page does not import its stylesheet');

// 9. The hero demo /app still draws.
{
  const g = read('src/app/globals.css');
  const guards = [...g.matchAll(/@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?\n\}/g)].map((m) => m[0]).join('\n');
  for (const k of ['@keyframes hero-type', '@keyframes hero-type-rtl', '@keyframes hero-pop', '[dir="rtl"] .hero-type']) check(guards.includes(k), `${k} is not inside the no-preference guard`);
  check(/prefers-reduced-motion: reduce\) \{[\s\S]*landing-sweep/.test(g), "#49's sweep lost its reduce rule");
}

// 10. The head and the share picture.
{
  const { decodePng, pillMarks, arabicPillFindings } = await load('scripts/share-card/pixels.mjs');
  const layout = await load('src/app/[locale]/layout.tsx');
  const landing = await load('src/app/[locale]/(site)/page.tsx');
  const appPage = await load('src/app/[locale]/(site)/app/page.tsx');
  const dicts = { ar, en };
  const site = {};
  const own = {};
  for (const locale of ['ar', 'en']) {
    const params = Promise.resolve({ locale });
    site[locale] = await layout.generateMetadata({ params });
    own[locale] = await landing.generateMetadata({ params }, Promise.resolve(site[locale]));
  }
  const PICTURE = (locale) => `/_next/static/media/share-card-${locale}.png`;
  const headFindings = (metas) => ['ar', 'en'].flatMap((locale) => {
    const m = metas[locale];
    const { meta, hero } = dicts[locale].landing2;
    const f = [];
    if (m.title !== meta.title || m.title === site[locale].title) f.push(`the title is ${JSON.stringify(m.title)}`);
    if (m.description !== hero.text) f.push('the description is not the hero\'s text');
    for (const k of ['openGraph', 'twitter']) {
      const s = m[k] ?? {};
      if (s.title !== meta.title || s.description !== hero.text) f.push(`${k}: another title or description`);
      const [i, ...more] = [s.images ?? []].flat();
      if (!i || more.length || i.url !== PICTURE(locale) || i.width !== 1200 || i.height !== 630 || i.alt !== meta.imageAlt || i.type !== 'image/png') f.push(`${k}: the picture is ${JSON.stringify(i?.url ?? null)}, not the landing's own`);
    }
    if (m.twitter?.card !== 'summary_large_image' || m.openGraph?.url !== site[locale].openGraph.url || m.openGraph?.siteName !== 'KnowFlow') f.push('the layout\'s card type, address or site name was lost');
    return f.map((x) => `${locale}: ${x}`);
  });
  hold('10 the landing has its own title and picture', headFindings, own, { ...own, ar: { ...own.ar, title: site.ar.title } });
  hold('10 the same, no picture of its own', headFindings, own, { ...own, en: { ...own.en, openGraph: { ...own.en.openGraph, images: undefined } } });
  hold("10 the same, the other language's picture", headFindings, own, { ...own, ar: { ...own.ar, twitter: { ...own.ar.twitter, images: own.en.twitter.images } } });

  // /app: what its own code sets, against the tags frozen from main.
  const frozen = JSON.parse(read('scripts/app-page/head-app.json'));
  const decode = (s) => s.replaceAll('&quot;', '"').replaceAll('&#x27;', "'").replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');
  const tag = (list, key) => decode(list.map((t) => (key === 'title' ? /^<title>([^<]*)<\/title>$/ : new RegExp(`^<meta (?:name|property)="${key}" content="([^"]*)"/>$`)).exec(t)?.[1]).find((x) => x !== undefined) ?? '');
  const app = {};
  // The picture comes from [locale]/opengraph-image.tsx, which Next resolves into the parent: a mark that must pass through untouched.
  for (const [path, locale] of [['/app', 'ar'], ['/en/app', 'en']]) app[path] = await appPage.generateMetadata({ params: Promise.resolve({ locale }) }, Promise.resolve({ ...site[locale], openGraph: { ...site[locale].openGraph, images: ['site card'] }, twitter: { ...site[locale].twitter, images: ['site card'] } }));
  hold('10 /app keeps its title, description and picture', (metas) => Object.entries(metas).flatMap(([path, m]) => [
    [m.title, 'title'], [m.description, 'description'], [m.openGraph.title, 'og:title'], [m.openGraph.description, 'og:description'], [m.twitter.title, 'twitter:title'], [m.twitter.description, 'twitter:description'],
  ].filter(([got, key]) => got !== tag(frozen[path], key)).map(([got, key]) => `${path}: ${key} is ${JSON.stringify(got)}`).concat(`${m.openGraph.images}|${m.twitter.images}` === 'site card|site card' ? [] : [`${path}: the picture is not the site's`])), app, { ...app, '/app': { ...app['/app'], title: own.ar.title } });

  // The pictures.
  const cards = JSON.parse(read('src/components/landing2/share-cards.json'));
  const png = Object.fromEntries(['ar', 'en'].map((l) => [l, readFileSync(resolvePath(ROOT, `src/components/landing2/share-card-${l}.png`))]));
  hold('10 each picture is the recorded file, 1200 x 630, under 600 KB', (files) => Object.entries(files).flatMap(([l, b]) => [
    ...(createHash('sha256').update(b).digest('hex') === cards[l].sha256 ? [] : [`${l}: its sha256 is not the one in share-cards.json`]),
    ...(b.readUInt32BE(16) === 1200 && b.readUInt32BE(20) === 630 ? [] : [`${l}: ${b.readUInt32BE(16)} x ${b.readUInt32BE(20)}`]),
    ...(b.length < 600 * 1024 ? [] : [`${l}: ${b.length} bytes`]),
  ]), png, { ar: png.en, en: png.ar });
  const at = (o, key) => key.split('.').reduce((x, k) => x?.[k], o);
  hold("10 the pictures' words are today's (or run scripts/share-card/draw.mjs)", (record) => Object.entries(record).flatMap(([l, c]) => (Object.keys(c.words).length === 10 && c.brand === 'KnowFlow' ? [] : [`${l}: ${Object.keys(c.words).length} words`]).concat(Object.entries(c.words).filter(([k, v]) => at(dicts[l].landing2, k) !== v).map(([k]) => `${l}: ${k} is not what the picture says`))), cards, { ...cards, en: { ...cards.en, words: { ...cards.en.words, 'demo.quizAnswer': '36 to 38' } } });
  const drawn = decodePng(png.ar);
  const dot = pillMarks(drawn, cards.ar.chip)[0];
  // Planted: the dot is painted over, so the first mark from the left is the "p", as in a name drawn "pdf.".
  hold('10 the Arabic file name\'s ".pdf" is isolated in the picture', (img) => arabicPillFindings(pillMarks(img, cards.ar.chip)), drawn, { at: (x, y) => (x >= dot.x && x < dot.x + dot.width ? 240 : drawn.at(x, y)) });
}

// 11. The motion.
{
  const motion = read('src/components/landing2/motion.css').replace(/\/\*[\s\S]*?\*\//g, '');
  /** The sheet's top-level blocks: [prelude, body]. */
  const blocks = (sheet) => { const out = []; let depth = 0, from = 0, open = 0; for (let i = 0; i < sheet.length; i++) { if (sheet[i] === '{' && depth++ === 0) open = i; else if (sheet[i] === '}' && --depth === 0) { out.push([sheet.slice(from, open).trim(), sheet.slice(open + 1, i)]); from = i + 1; } } return out; };
  const keyframes = (sheet) => blocks(sheet).flatMap(([, body]) => blocks(body)).filter(([p]) => p.startsWith('@keyframes'));
  const styles = (sheet) => blocks(sheet).flatMap(([, body]) => blocks(body)).filter(([p]) => !p.startsWith('@'));
  const add = (rule) => motion.replace(/\}\s*@media screen and \(min-width/, (m) => `${rule}\n${m}`);
  const GUARD = /^@media screen and (?:\(min-width: \d+px\) and )?\(prefers-reduced-motion: no-preference\)$/;
  hold('11 every rule stands inside the guard', (sheet) => blocks(sheet).filter(([p]) => !GUARD.test(p)).map(([p]) => `"${p}" is outside`).concat(blocks(sheet).length ? [] : ['no rule read']), motion, `${motion}\n.l2-out { animation: l2-settle 1s; }`);
  hold('11 the same, a guard that a printer or a phone asking for less passes', (sheet) => blocks(sheet).filter(([p]) => !GUARD.test(p)).map(([p]) => p), motion, motion.replace('@media screen and (prefers-reduced-motion: no-preference)', '@media screen'));
  const properties = (body) => [...body.matchAll(/(?:^|[{;])\s*([\w-]+)\s*:/g)].map((m) => m[1]);
  const moved = (sheet) => { const k = keyframes(sheet); return k.flatMap(([p, body]) => properties(body).filter((x) => x !== 'transform' && x !== 'opacity').map((x) => `${p} moves ${x}`)).concat(k.length === 5 ? [] : [`${k.length} keyframes, want 5`]); };
  hold('11 only transform and opacity move', moved, motion, motion.replace('from { transform: scaleX(0); }', 'from { width: 0; }'));
  hold('11 once, and let go at the end', (sheet) => [...sheet.matchAll(/\binfinite\b|\bboth\b|\bforwards\b|\balternate\b|\btransition\b|animation-(?:iteration-count|fill-mode|direction)|will-change/g)].map((m) => m[0]), motion, motion.replace('var(--l2-at) backwards', 'var(--l2-at) both'));
  const TARGETS = ['.l2-sheet::after', '.l2-out', '.l2-reply', '.l2-chip', '.l2-dot', '.l2-track::before', '.l2-stop'];
  // Every selector's last part, so a rule for a headline, a text, a button, the badge, a plan or the bar is refused.
  const targets = (sheet) => styles(sheet).flatMap(([p]) => p.split(',')).map((x) => x.trim()).filter((x) => !/^\.l2-out-(?:quiz|summary|ask)$/.test(x) && !TARGETS.includes((x.split(/\s+/).pop() ?? '').replace(/\[[^\]]*\]/g, '')));
  for (const plant of ['.l2-h1', '.l2-cta', '.l2-badge', '.l2-button', '.l2-fill', '.l2-say p']) hold(`11 nothing but the drawings moves (planted ${plant})`, targets, motion, add(`${plant} { animation: l2-rise 1s backwards; }`));
  // Only a drawing a script told to wait may be hidden, and the beam of light, which is nothing at rest.
  hold('11 nothing starts hidden without the script', (sheet) => styles(sheet).filter(([p, body]) => /opacity:\s*0\s*[;}]|opacity:\s*0\s*$|visibility|display|scaleX\(0\)/.test(body) && p !== '.l2-sheet::after' && !p.split(',').every((x) => x.includes('[data-l2-scene="wait"]'))).map(([p]) => p), motion, add('.l2-out { opacity: 0; }'));
  hold('11 nothing newer than iOS 15', (sheet) => [...sheet.matchAll(/:has\(|color-mix|@container|@layer|@property|animation-timeline|scroll\(|view\(|linear\(|(?:^|[{;])\s*(?:rotate|scale|translate)\s*:|&/gm)].map((m) => m[0]), motion, add('.l2-out { scale: 1.1; }'));
  hold("11 the server's HTML names no scene and is not marked as met", (html) => (/data-l2-(?:scene|met)/.test(html) ? ['it does'] : []), pages.ar + pages.en, pages.ar.replace('l2-chat', 'l2-chat" data-l2-scene="wait'));
  const page = read('src/app/[locale]/(site)/page.tsx');
  check(/import '@\/components\/landing2\/motion\.css'/.test(page) && /<Scenes \/>/.test(page), 'the page does not carry its motion');
}

if (failures.length === 0) {
  console.log("PASS: the home page stands without a script, sends each device to its own door, and says only the code's numbers.");
  process.exit(0);
}
console.log(`FAIL: ${failures.length} problem(s)`);
for (const f of failures) console.log('  ! ' + f);
process.exit(1);
