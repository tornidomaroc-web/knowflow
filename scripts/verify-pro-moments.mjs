/**
 * Executable proof for the moments on the way to Pro (globals.css, "THE
 * MOMENTS"; src/lib/make-room.ts) and for one rule over the whole source: NO
 * NEW MOTION OUTSIDE THE REDUCED-MOTION GUARD.
 *
 *  1. In every stylesheet, an animation, a keyframe or a transition stands
 *     inside `prefers-reduced-motion: no-preference`, but for the three that
 *     stood outside before (named below, each by its whole declaration).
 *  2. In the components, every moving class (animate-*, a transition of more
 *     than colour) is one of those that were there before, counted per file;
 *     and no script animates (`.animate(`, `new Animation`).
 *  3. The moments move transform and opacity alone, once, let go at the end,
 *     and use nothing newer than iOS 15.0.
 *  4. They start on this PR's elements only.
 *  5. The room for the offer does nothing with reduced motion, and the mark
 *     "Pro became active" is set where the plan answered Pro after a payment,
 *     and read by the stylesheet alone.
 *  6. dowel-ui's licence is kept.
 * Every rule is also run on a planted fault, which it must refuse.
 *
 * What the browser does with them: design-c's checks 70 to 73 (moments.mjs).
 * Tier 0: no network, no credential, no database, no app.
 * Usage: node scripts/verify-pro-moments.mjs
 */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const failures = [];
let held = 0;
/** `rule(input)` returns what is wrong: nothing for the source, something for every planted fault. */
function hold(name, rule, input, ...plants) {
  const found = rule(input);
  if (found.length) failures.push(`${name}: ${found.join('; ')}`);
  plants.forEach((p, i) => { if (p === input) failures.push(`${name}: plant ${i + 1} changed nothing`); else if (!rule(p).length) failures.push(`${name}: plant ${i + 1} was not refused`); });
  held++;
}
const files = readdirSync(join(ROOT, 'src'), { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name).slice(ROOT.length + 1).replaceAll('\\', '/'));
const bare = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
/** [prelude, body] of each block at the top of `css`. */
function blocks(css) {
  const out = []; let depth = 0, from = 0, open = 0;
  for (let i = 0; i < css.length; i++) {
    if (css[i] === '{' && depth++ === 0) open = i;
    else if (css[i] === '}' && --depth === 0) { out.push([css.slice(from, open).trim(), css.slice(open + 1, i)]); from = i + 1; }
  }
  return out;
}

// 1. The stylesheets.
const GUARD = /^@media (?:screen and )?(?:\(min-width: \d+px\) and )?\(prefers-reduced-motion: no-preference\)$/;
const BEFORE = [
  '@keyframes landing-sweep', '@keyframes landing-fade', // #49's pair has a reduce rule of its own (verify-visual-system)
  '.landing-sweep | animation: landing-sweep 1500ms linear 600ms backwards',
  '.landing-fade | animation: landing-fade 300ms ease-out 1950ms backwards',
  '.landing-fade + .landing-fade | animation-delay: 2100ms',
  '.pressable | transition: transform 120ms ease, box-shadow 160ms ease, border-color 160ms ease',
];
function outside(css, at = '') {
  return blocks(css).flatMap(([p, body]) => {
    if (GUARD.test(p)) return [];
    if (p.startsWith('@keyframes')) return BEFORE.includes(p) ? [] : [`${p} is outside the guard`];
    if (p.startsWith('@')) return outside(body, p);
    return body.split(';').map((d) => d.trim().replace(/\s+/g, ' ')).filter((d) => /^(?:-webkit-)?(?:animation|transition)[\w-]*\s*:|^scroll-behavior\s*:\s*smooth/.test(d))
      .filter((d) => !/^animation: none$/.test(d) && !BEFORE.includes(`${p.replace(/\s+/g, ' ')} | ${d}`)).map((d) => `${at}${p} { ${d} } is outside the guard`);
  });
}
const sheets = files.filter((f) => f.endsWith('.css'));
const globals = read('src/app/globals.css');
if (sheets.length < 3) failures.push(`1 only ${sheets.length} stylesheet(s) read`);
for (const f of sheets.filter((x) => x !== 'src/app/globals.css')) hold(`1 ${f}`, (s) => outside(bare(s)), read(f), `${read(f)}\n.zz { animation: kf-land 1s; }`);
const mark = '@media (prefers-reduced-motion: no-preference) {\n  @keyframes kf-land';
hold('1 globals.css', (s) => outside(bare(s)), globals,
  `${globals}\n@keyframes zz { from { opacity: 0; } }`, `${globals}\n@media (max-width: 767px) { .zz { transition: opacity 1s; } }`,
  globals.replace(mark, mark.replace('no-preference', 'reduce')), globals.replace(mark, mark.replace('(prefers-reduced-motion: no-preference)', 'screen')),
  globals.replace('.pressable { transition: transform 120ms', '.pressable { transition: transform 900ms'));

// 2. The components: the moving classes that were there, per file.
const CLASSES = {
  'src/components/agent/MessageBubble.tsx': ['animate-pulse'], 'src/components/agent/VoiceButton.tsx': ['animate-pulse'],
  'src/components/materials/SubjectHeader.tsx': ['animate-spin'], 'src/components/upload/CameraPages.tsx': ['animate-pulse', 'transition-[width]'], 'src/components/upload/DropZone.tsx': ['animate-pulse', 'transition-[width]'],
  'src/components/auth/AppleButton.tsx': ['transition-opacity'], 'src/components/reminder/StudyReminderCard.tsx': ['transition-transform'], 'src/components/ui/Sheet.tsx': ['transition-opacity', 'transition-transform'],
};
const code = Object.fromEntries(files.filter((f) => /\.tsx?$/.test(f)).map((f) => [f, read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')]));
function moving(src) {
  const f = [];
  for (const [file, s] of Object.entries(src)) {
    const got = [...s.matchAll(/(?<![\w-])(?:animate-[a-z[][\w[\]-]*|transition-(?!colors\b)[a-z[][\w[\],-]*|transition(?=[ '"`][^\n]*(?:duration-|['"`])))/g)].map((m) => m[0]).sort();
    const want = [...(CLASSES[file] || [])].sort();
    if (got.join() !== want.join()) f.push(`${file} moves by ${got.join(', ') || 'nothing'}, want ${want.join(', ') || 'nothing'}`);
    if (/\.animate\(|new Animation\(|new KeyframeEffect\(|startViewTransition/.test(s)) f.push(`${file} animates by script`);
    if (/\b(?:animation|transition)(?:Name|Duration)?: [^,;\n]*['"`]|\[(?:animation|transition)[\w-]*:/.test(s)) f.push(`${file} moves by an inline style or an arbitrary property`);
  }
  return f;
}
const offer = 'src/components/iap/ProOffer.tsx', checkout = 'src/components/plans/ProCheckout.tsx', room = 'src/lib/make-room.ts';
const withIn = (f, a, b) => ({ ...code, [f]: code[f].replace(a, b) });
hold('2 the moving classes and scripts', moving, code, withIn(offer, 'kf-ask mt-3', 'kf-ask animate-bounce mt-3'), withIn(offer, 'kf-ask mt-3', 'kf-ask transition-all mt-3'), withIn(offer, 'kf-ask mt-3', 'kf-ask transition duration-300 mt-3'), withIn(offer, 'kf-ask mt-3', 'kf-ask [animation:kf-tick_1s] mt-3'), withIn(offer, 'return (', "const zz = { transition: a ? 'b' : 'c' }; return ("), withIn(room, 'const now = tops();', 'const now = tops(); card.animate([], 1);'));

// 3 and 4. The moments' own block.
const MOMENTS = /@media \(prefers-reduced-motion: no-preference\) \{\n  @keyframes kf-land[\s\S]*?\n\}/;
const block = bare(globals.match(MOMENTS)?.[0] ?? '');
const body = (s) => blocks(s)[0]?.[1] ?? '';
const put = (rule) => block.replace(/\n\}$/, `\n  ${rule}\n}`);
hold('3 transform and opacity alone', (s) => {
  const k = blocks(body(s)).filter(([p]) => p.startsWith('@keyframes'));
  return k.length === 4 ? k.flatMap(([p, b]) => blocks(b).flatMap(([, d]) => d.split(';').map((x) => x.split(':')[0].trim()).filter((x) => x && !['transform', 'opacity'].includes(x)).map((x) => `${p} moves ${x}`))) : [`${k.length} keyframes, want 4`];
}, block, block.replace('opacity: 0;', 'opacity: 0; height: 0;'), put('@keyframes zz { from { opacity: 0; } }'));
hold('3 once, and let go', (s) => [...s.matchAll(/\binfinite\b|\bboth\b|\bforwards\b|\balternate\b|\btransition\b|iteration-count|animation-play-state|\s\d+(?= (?:backwards|;))/g)].map((m) => `"${m[0].trim()}"`), block, put('.zz { animation: kf-tick 1s infinite; }'), block.replace('backwards', 'both'));
hold('3 nothing newer than iOS 15.0', (s) => [...s.matchAll(/:has\(|color-mix|@container|@layer|@property|animation-timeline|scroll\(|view\(|linear\(|animation-composition|(?:^|[{;]\s*)(?:translate|scale|rotate)\s*:|&/gm)].map((m) => `"${m[0].trim()}"`), block, put('.zz:has(p) { animation: kf-tick 1s; }'), block.replace('transform: scale(0.8)', 'scale: 0.8'));
hold('3 what was on the screen already does not start smaller, and the star waits its turn', (s) => [
  ...(/@keyframes kf-beat \{ 50% \{/.test(s) && /\[data-kf-paywall="success"\] \[data-kf-paywall-figure\] \{ animation: kf-beat 280ms [^;]*\);/.test(s) ? [] : ['the paywall figures snap to a first frame']),
  ...(/section\[data-kf-limit-offer\] svg,\n/.test(s) && /section\[data-kf-limit-offer\] svg \{ animation-delay: 180ms; \}/.test(s) ? [] : ['the star\'s delay loses the cascade']),
], block, block.replace('50% {', 'from {'), block.replace('section[data-kf-limit-offer] svg,', 'section[data-kf-limit-offer] :is(svg, i),'));
const STARTS = [/^section\[data-kf-limit-offer\]/, /^\[data-kf-moment="pro"\]$/, /^\[data-kf-paywall="success"\] /, /^\[data-kf-quiz\] \[data-kf-(?:quiz-score|choice)\]/, /^(?:\.rise)?\[data-kf-room\]$/, /^\.rise\[data-kf-material\]$/];
hold('4 only these start', (s) => blocks(body(s)).filter(([p]) => !p.startsWith('@')).flatMap(([p]) => p.split(/,(?![^(]*\))/).map((x) => x.trim())).filter((x) => !STARTS.some((re) => re.test(x))).map((x) => `"${x}"`), block, put('[data-kf-home-pro] { animation: kf-land 1s; }'), put('[data-kf-paywall] p { animation: kf-land 1s; }'), put('.kf-gold { animation: kf-tick 1s; }'));

// 5. The two scripts.
hold('5 the room asks for the reader\'s setting before it touches anything', (s) => {
  const ask = s.indexOf("matchMedia('(prefers-reduced-motion: no-preference)').matches"), touch = s.search(/\.style\b|setAttribute/);
  return ask > 0 && ask < touch && /\|\| !matchMedia\([^\n]*return;/.test(s) ? [] : ['it moves things with reduced motion'];
}, code[room], code[room].replace(/!matchMedia\([^|]*\|\|/, ''));
hold('5 the room is made by the offer card alone', (src) => {
  const users = Object.keys(src).filter((f) => f !== room && /\bmakeRoom\(/.test(src[f]));
  return users.join() === offer && (src[offer].match(/makeRoom\(/g) || []).length === 1 ? [] : [`used by ${users.join(', ')}`];
}, code, withIn(offer, 'makeRoom(card.current)', 'undefined'), withIn(checkout, 'redraw();', 'redraw(); makeRoom(document.body);'));
hold('5 "Pro became active" is the plan\'s answer after a payment, and nothing reads it but the stylesheet', (src) => {
  const s = src[checkout], f = [];
  if (!/return untilPro\(\(\) => \{\n\s*setStatus\('pro'\);\n\s*setArrived\(true\);/.test(s)) f.push('it is not set where the plan answered Pro');
  if ((s.match(/setArrived\(/g) || []).length !== 1 || (s.match(/\barrived\b/g) || []).length !== 2 || !s.includes("data-kf-moment={arrived ? 'pro' : undefined}")) f.push('it is set or read elsewhere');
  const others = Object.keys(src).filter((x) => x !== checkout && src[x].includes('data-kf-moment')); if (others.length) f.push(`also in ${others.join(', ')}`);
  return f;
}, code, withIn(checkout, "      if (pro) {\n", '      if (pro) {\n        setArrived(true);\n'), withIn(checkout, "disabled={status === 'loading'", "disabled={arrived || status === 'loading'"));

hold('5 a refused summary says its line and its offer together', (src) => {
  const s = src['src/components/summary/SummarySection.tsx'], read = s.indexOf('await readRefusalCode(res)'), say = s.indexOf('setError(fromServer ?? msg)');
  return read > 0 && say > read && !/await/.test(s.slice(say, s.indexOf('setRefusal(res.status === 429 ? code : null)', say))) ? [] : ['the line is drawn before the offer is known'];
}, code, withIn('src/components/summary/SummarySection.tsx', '429 ? code : null)', '429 ? await readRefusalCode(res) : null)'));

// 6. The licence.
hold('6 dowel-ui\'s notice', (s) => (/github\.com\/aqkprogrammer\/dowel-ui/.test(s) && /^MIT License$/m.test(s) && /Copyright \(c\) 2026 Dowel contributors/.test(s) && /WITHOUT WARRANTY OF ANY KIND/.test(s) ? [] : ['incomplete']), read('docs/licenses/dowel-ui-LICENSE.txt'), read('docs/licenses/dowel-ui-LICENSE.txt').replace(/Copyright[^\n]*/, ''));

if (failures.length) { console.error(`verify-pro-moments: ${failures.length} failure(s)\n  - ${failures.join('\n  - ')}`); process.exit(1); }
console.log(`verify-pro-moments: ${held} rules hold over ${sheets.length} stylesheets and ${Object.keys(code).length} source files, each refused its planted faults`);
