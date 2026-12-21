/**
 * BIG ITEM 10, B3: the app's other text fields with the keyboard up
 * (src/lib/field-keyboard.ts). What a pull request can hold without a phone:
 *   1. scrollBy, the one rule that moves the page under the keyboard;
 *   2. the wiring: mounted once, inside the iOS app only, Ask left to
 *      ask-keyboard.ts, the state shared with it by name;
 *   3. the marks: every screen the state can act on names its scroller, its
 *      button and what is not drawn;
 *   4. the CSS: `vh` before `dvh`, no `:has()`, no `!important`;
 *   5. the proofs: the WebKit job runs check 51, and the signed-in run's own
 *      shell lines build a step list with the four cycles in their places.
 * The layout itself is judged by check 51 and by the simulator run.
 *
 * Usage: node --experimental-strip-types scripts/verify-field-keyboard.mjs
 */
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const failures = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failures.push(what); };

const src = read('src/lib/field-keyboard.ts');
const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

// 1. The rule, run from its own source (the module's '@/' import is Next's to resolve).
const fn = /export function scrollBy\([^)]*\): number (\{[\s\S]*?\n\})/.exec(src);
check(!!fn, 'scrollBy is found in field-keyboard.ts');
const scrollBy = fn ? new Function('want', 'room', fn[1].slice(1, -1)) : () => NaN;
const CASES = [
  ['a field in sight stays', [{ top: 100, bottom: 150 }, { top: 55, bottom: 433 }], 0],
  ['a field below comes up, no further than its end', [{ top: 400, bottom: 460 }, { top: 55, bottom: 433 }], 27],
  ['a field above comes down to the top edge', [{ top: 20, bottom: 70 }, { top: 55, bottom: 433 }], -35],
  ['taller than the room: its start is kept', [{ top: 100, bottom: 700 }, { top: 55, bottom: 433 }], 45],
];
for (const [what, args, want] of CASES) check(scrollBy(...args) === want, `scrollBy: ${what} -> ${scrollBy(...args)} (want ${want})`);

// 2. The wiring.
const comp = read('src/components/platform/FieldKeyboard.tsx');
const layout = read('src/app/[locale]/layout.tsx');
check((layout.match(/<FieldKeyboard \/>/g) || []).length === 1, 'the locale layout mounts the watcher once');
check(/if \(!C\?\.isNativePlatform\?\.\(\) \|\| C\.getPlatform\?\.\(\) !== 'ios'\) return;/.test(comp) && /return \(\) => \{ w\.stop\(\);/.test(comp), 'it starts inside the iOS app only and stops when it leaves');
check(/import \{ KB_ATTR, KB_MIN, KB_VAR, keyboardHeight \} from '@\/components\/agent\/ask-keyboard';/.test(src), "the state's names and the keyboard's height are Ask's own, not a copy");
check(/if \(field\.closest\('\[data-kf-ask-col\]'\)\) return null;/.test(code), 'the Ask screen is left to ask-keyboard.ts');
check(!/:has\(/.test(code) && !/\(\?<[=!]/.test(code), 'field-keyboard.ts uses no :has() and no lookbehind (iOS 15.0)');
for (const ev of ['focusin', 'focusout', 'touchstart', 'touchmove']) check(code.includes(`document.addEventListener('${ev}'`) && code.includes(`document.removeEventListener('${ev}'`), `${ev} is unhooked at the stop`);
for (const ev of ['resize', 'scroll']) check(code.includes(`vv.addEventListener('${ev}', sync)`) && code.includes(`vv.removeEventListener('${ev}', sync)`), `the visual viewport's ${ev} is unhooked at the stop`);

// 3. The marks.
const count = (s, m) => s.split(m).length - 1;
for (const p of ['login', 'signup']) {
  const s = read(`src/app/[locale]/${p}/page.tsx`);
  check(count(s, 'data-kf-kb-page=""') === 1 && count(s, 'data-kf-kb-head=""') === 1 && count(s, 'data-kf-kb-title=""') === 1 && count(s, 'data-kf-kb-hide=""') === 4, `${p}: one scroller, one title, and the icon, the line, the providers and "or" not drawn`);
  check(/<button type="submit" data-kf-kb-action="stick"/.test(s), `${p}: its gold button is the one kept above the keyboard`);
}
for (const p of ['forgot-password', 'reset-password']) {
  const s = read(`src/app/[locale]/${p}/page.tsx`);
  check(count(s, 'data-kf-kb-page="surface"') === 1 && count(s, 'data-kf-kb-title=""') === 1 && count(s, 'data-kf-kb-hide=""') === 1 && /<button type="submit" data-kf-kb-action="stick"/.test(s), `${p}: one scroller, one title, the logo not drawn, the button kept`);
}
check(/<div data-kf-kb-action="stick" className="flex">\n\s*<button type="submit"/.test(read('src/app/[locale]/dashboard/knowledge/new/page.tsx')), 'new subject: its button is kept above the keyboard');
check(/data-kf-kb-page=\{native \? '' : undefined\}/.test(read('src/components/layout/DashboardShell.tsx')), "the signed-in <main> is a scroller inside the app only");
{
  const s = read('src/components/materials/SubjectSettings.tsx');
  check(count(s, 'data-kf-kb-sheet=""') === 1 && /<div data-kf-kb-action="stick"[^>]*>\n\s*<button type="button" onClick=\{onDone\}/.test(s), 'the subject settings sheet: the form is marked and Cancel and Save are kept');
}
check(/data-kf-kb-action=""/.test(read('src/components/dashboard/DeleteAccountCard.tsx')) && /data-kf-kb-action=""/.test(read('src/components/materials/RenameMaterialControl.tsx')), "delete account and a file's rename name their buttons");

// 4. The CSS.
const css = read('src/app/globals.css');
const at = css.indexOf("/* Big item 10, B3: the app's other text fields");
const block = css.slice(at, css.indexOf('/* The floating tab bar', at)).replace(/\/\*[\s\S]*?\*\//g, '');
check(at > 0 && block.length > 500, 'globals.css holds the block');
{
  const dvh = [...block.matchAll(/^\s*((?:max-)?height): calc\(100dvh([^;]*);$/gm)];
  check(dvh.length === 3 && dvh.every((m) => block.includes(`${m[1]}: calc(100vh${m[2]};\n`)), `each of the ${dvh.length} dvh heights has its vh twin (iOS 15.0 to 15.3)`);
}
check(!/:has\(/.test(block) && !/!important/.test(block), 'no :has() and no !important');
for (const sel of [...block.matchAll(/([^{}]+)\{/g)].map((m) => m[1].trim()).join(',\n').split(/,\s*\n/)) {
  if (!/data-kf-keyboard="fields"|data-kf-kb-tight|data-kf-kb-stick|data-kf-kb-on/.test(sel)) check(false, `a rule applies with no keyboard up: ${sel}`);
}

// 5. The proofs.
const job = read('.github/workflows/ask-pills-webkit.yml');
check(/node scripts\/design-c\/fieldkeyboard\.mjs --out "\$RUNNER_TEMP\/field-keyboard"/.test(job) && /- 'src\/lib\/field-keyboard\.ts'/.test(job), 'the WebKit job runs check 51, on a change to the rule too');
const c51 = read('scripts/design-c/fieldkeyboard.mjs');
check(/py\(\['--judge-fields', join\(out, 'cases\.json'\)\]\)/.test(c51) && /const READ = py\(\['--read-js'\]\);/.test(c51), "check 51 is judged by keyboard_proof.py's own checks on its own reading");
for (const name of ['nofix', 'gap', 'button', 'clock', 'title', 'tab']) check(new RegExp(`\\n  ${name}: \\{`).test(c51), `check 51 has the forced case "${name}"`);

// The signed-in run's list, built by the workflow's own lines.
const si = read('.github/workflows/ios-signed-in.yml');
const from = si.indexOf('cat > "$RUNNER_TEMP/steps.json" <<\'JSON\'');
const to = si.indexOf('steps=$(base64 < "$RUNNER_TEMP/steps.json"', from);
const lines = si.slice(si.lastIndexOf('\n', from) + 1, to).split('\n').map((l) => l.replace(/^ {10}/, ''));
const raw = lines.slice(1, lines.indexOf('JSON')).join('\n');
const dir = mkdtempSync(join(tmpdir(), 'kf-steps-'));
const file = join(dir, 'steps.json');
writeFileSync(file, raw);
const python = ['python3', 'python'].find((c) => { const r = spawnSync(c, ['--version'], { encoding: 'utf8' }); return !r.error && r.status === 0; });
const rest = lines.slice(lines.indexOf('JSON') + 1);
let built = true;
for (let i = 0; i < rest.length; i++) {
  const l = rest[i];
  if (!l.startsWith('python3 ')) continue;
  let r;
  if (/^python3 - "\$RUNNER_TEMP\/steps\.json" <<'PY'$/.test(l)) {
    const end = rest.indexOf('PY', i);
    r = spawnSync(python, ['-', file], { cwd: ROOT, input: rest.slice(i + 1, end).join('\n'), encoding: 'utf8' });
    i = end;
  } else {
    const args = l.replace('"$RUNNER_TEMP/steps.json"', 'STEPS').split(' ').slice(1).map((a) => (a === 'STEPS' ? file : a));
    r = spawnSync(python, args, { cwd: ROOT, encoding: 'utf8' });
  }
  if (r.status !== 0) { built = false; console.log(r.stderr || r.stdout); }
}
check(built, "the signed-in run's step list is built by its own lines");
const list = JSON.parse(readFileSync(file, 'utf8'));
const names = list.map((s) => s.name);
check(new Set(names).size === names.length, `its ${names.length} step names are all different`);
const order = ['to-login', 'apple-login', 'kbl-pick', 'kbl-open', 'kbl-open2', 'kbl-after-idle', 'kbl-clean', 'to-signup', 'kbs-pick', 'kbs-open2', 'kbs-clean', 'back-to-login', 'login', 'subjects', 'to-new-subject', 'kbn-pick', 'kbn-clean', 'back-to-subjects', 'subject', 'sheet-open', 'kbt-pick', 'kbt-clean', 'sheet-close', 'summary'];
const idx = order.map((n) => names.indexOf(n));
check(idx.every((v, i) => v >= 0 && (i === 0 || v > idx[i - 1])), `the four cycles stand where their screens are open: ${order.filter((_, i) => idx[i] < 0 || (i && idx[i] <= idx[i - 1])).join(', ') || 'in order'}`);
for (const s of list) { try { new Function(s.js); if (s.settle) new Function(s.settle); } catch (e) { check(false, `step ${s.name} is not JavaScript: ${e.message}`); } }
check(/for ok, msg, _ in field_checks\(by, prefix, kind\):\n\s*need\(ok, msg\)/.test(si), 'and the run asserts field_checks on each');

if (failures.length) {
  console.error(`\n${failures.length} failure(s)`);
  process.exit(1);
}
console.log('\nthe text-field keyboard-up layout: rule, wiring, marks, CSS and proofs in place');
