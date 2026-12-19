/**
 * BIG ITEM 10, ASK FOLLOW-UP 8: the app's Ask screen with the keyboard up.
 * What a pull request can hold without a phone:
 *   1. keyboardHeight (src/components/agent/ask-keyboard.ts), the one rule
 *      that turns the state on: the run's own numbers (844 and 441) give 403,
 *      and each reason to leave the screen alone gives 0;
 *   2. the wiring: AskScrollLock starts and stops the watcher (so it runs
 *      inside the app only), the state's attribute and variable are the ones
 *      globals.css reads, ChatBox carries the marker the shrink rule names;
 *   3. the CSS: each rule of the keyboard-up layout is there, `vh` before
 *      `dvh` (iOS 15.0 to 15.3 drop `dvh`), nothing keyed on `:has()`;
 *   4. the proofs are wired: the WebKit job runs check 47
 *      (scripts/design-c/askkeyboard.mjs) and ios-signed-in's cycle judges
 *      the keyboard-up reading (verify-content-inset.mjs holds the cycle).
 * The layout itself is judged by check 47 and by the simulator run.
 *
 * Usage: node --experimental-strip-types scripts/verify-ask-keyboard.mjs
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const failures = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failures.push(what); };

// 1. The rule.
const { keyboardHeight, KB_ATTR, KB_VAR, KB_MIN, ROOM_MIN } = await import(pathToFileURL(join(ROOT, 'src/components/agent/ask-keyboard.ts')).href);
const CASES = [
  ['the run 50442251283 numbers (844 layout, 441 visible, the composer focused)', [844, 441, 1, true], 403],
  ['probe #385 (852 and 449)', [852, 449, 1, true], 403],
  ['an iPhone SE (667 and 407)', [667, 407, 1, true], 260],
  ['the keyboard not up yet', [844, 844, 1, true], 0],
  ['the composer not focused (a field in a sheet, or none)', [844, 441, 1, false], 0],
  ['the page zoomed', [844, 441, 2, true], 0],
  ["a hardware keyboard's bar (55 pt)", [844, 789, 1, true], 0],
  [`a difference just under ${KB_MIN}`, [844, 844 - KB_MIN + 1, 1, true], 0],
  [`a difference of ${KB_MIN}`, [844, 844 - KB_MIN, 1, true], KB_MIN],
  [`too little room left (a phone on its side: 390 and 190, under ${ROOM_MIN})`, [390, 190, 1, true], 0],
  ['no viewport reading', [0, 0, 1, true], 0],
  ['a reading that is not a number', [NaN, 441, 1, true], 0],
];
for (const [what, args, want] of CASES) check(keyboardHeight(...args) === want, `keyboardHeight: ${what} -> ${keyboardHeight(...args)} (want ${want})`);

// 2. The wiring.
const kb = read('src/components/agent/ask-keyboard.ts');
const lock = read('src/components/agent/AskScrollLock.tsx');
const chat = read('src/components/agent/ChatBox.tsx');
const page = read('src/app/[locale]/dashboard/agent/page.tsx');
check(KB_ATTR === 'data-kf-keyboard' && KB_VAR === '--kf-keyboard', `the state is ${KB_ATTR} and ${KB_VAR}`);
check(/import \{ watchAskKeyboard \} from '\.\/ask-keyboard';/.test(lock) && /stopKeyboard = watchAskKeyboard\(\);/.test(lock) && /stopKeyboard\?\.\(\);\n\s*stopKeyboard = null;/.test(lock), 'AskScrollLock starts the watcher with the lock and stops it with it');
check(/\{platform === 'native' && <AskScrollLock \/>\}/.test(page), 'the Ask page mounts the lock inside the app only, so the web is never marked');
check(/a\.closest\('\[data-kf-ask-col\] \[data-kf-composer\]'\)/.test(kb) && /a\.tagName === 'TEXTAREA'/.test(kb), "only the composer's own field turns the state on (a field in a sheet is left to WebKit)");
check(!/:has\(/.test(kb.replace(/\/\*[\s\S]*?\*\//g, '')) && !/\(\?<[=!]/.test(kb), 'ask-keyboard.ts uses no :has() and no lookbehind (iOS 15.0)');
check(/const top = thread \? thread\.scrollTop : 0;/.test(kb) && /thread\.scrollTop = top \+ had - thread\.clientHeight;/.test(kb) && !/thread\.scrollTop \+=/.test(kb), "the conversation's place is set from the scrollTop read before the change, never added to a clamped one");
check(/window\.scrollTo\(0, 0\)/.test(kb) && /vv\.addEventListener\('resize', sync\)/.test(kb) && /vv\.removeEventListener\('resize', sync\)/.test(kb), 'the watcher follows the visual viewport, gives the scroll back and unhooks');
check(/<div data-kf-ask-chat="" className=\{`flex min-h-0 flex-col/.test(chat), "ChatBox's column carries data-kf-ask-chat");

// 3. The CSS.
const css = read('src/app/globals.css');
const has = (re, what) => check(re.test(css), `globals.css: ${what}`);
has(/html\[data-kf-keyboard\] \[data-kf-shell\],\nhtml\[data-kf-keyboard\] \[data-kf-shell\] > main \{ min-height: 0; \}/, 'the shell and <main> lose their screen-tall minimum');
has(/html\[data-kf-keyboard\] \{ overflow: hidden; \}\nhtml\[data-kf-keyboard\] body \{\n  height: calc\(100vh - var\(--kf-keyboard, 0px\)\);\n  height: calc\(100dvh - var\(--kf-keyboard, 0px\)\);\n  overflow: hidden;\n\}/, '<body> is held to what the keyboard leaves and clips, vh before dvh');
has(/html\[data-kf-keyboard\] \[data-kf-shell\] > main \{ padding-bottom: 0\.5rem; \}/, "<main> loses the tab bar's padding");
has(/html\[data-kf-keyboard\] \[data-kf-ask-col\] \{\n  height: calc\(100vh - 1rem - env\(safe-area-inset-top\) - var\(--kf-keyboard, 0px\)\);\n  height: calc\(100dvh - 1rem - env\(safe-area-inset-top\) - var\(--kf-keyboard, 0px\)\);/, "the column loses the keyboard's height, vh before dvh");
has(/@media \(min-width: 768px\) \{[^@]*html\[data-kf-keyboard\] \[data-kf-ask-col\] \{\n    height: calc\(100vh - 2\.5rem - var\(--kf-keyboard, 0px\)\);\n    height: calc\(100dvh - 2\.5rem - var\(--kf-keyboard, 0px\)\);/, 'the same from md up, on its own sum');
has(/html\[data-kf-keyboard\] \[data-kf-ask-card\],\nhtml\[data-kf-keyboard\] \[data-kf-ask-chat\],\nhtml\[data-kf-keyboard\] \[data-kf-thread\] \{ flex-shrink: 1; min-height: 0; \}/, 'the card, the chat column and the conversation give way, not the composer');
has(/@media \(max-width: 767px\) \{[^@]*html\[data-kf-keyboard\] \.kf-tabbar,\n  html\[data-kf-keyboard\] \.kf-tabfade,\n  html\[data-kf-keyboard\] \[data-kf-ask-col\] > h1\.kf-title,\n  html\[data-kf-keyboard\] \[data-kf-ask-col\] \[data-kf-ask-subject\] \{ display: none; \}/, 'on a phone the tab bar, its fade, the title and the "Asking about" line are not drawn');
check(!/\[data-kf-keyboard\][^{]*:has\(/.test(css), 'globals.css: no keyboard rule is keyed on :has()');
check((css.match(/data-kf-keyboard/g) || []).length >= 12 && !/data-kf-keyboard\]\s*\{[^}]*!important/.test(css), 'globals.css: the keyboard rules use no !important');

// 4. The proofs are wired.
const job = read('.github/workflows/ask-pills-webkit.yml');
check(/node scripts\/design-c\/askkeyboard\.mjs --out "\$RUNNER_TEMP\/ask-keyboard"/.test(job) && /playwright install --with-deps webkit chromium/.test(job) && /- 'scripts\/ios\/keyboard_proof\.py'/.test(job) && /- 'src\/components\/layout\/\*\*'/.test(job), 'the WebKit job runs check 47 in both engines, on a change to the proof or the shell too');
const c47 = read('scripts/design-c/askkeyboard.mjs');
check(/py\(\['--judge', join\(out, 'cases\.json'\)\]\)/.test(c47) && /const READ = py\(\['--read-js'\]\);/.test(c47), "check 47 is judged by keyboard_proof.py's own checks on its own reading");
for (const name of ['nofix', 'band', 'gap', 'tab', 'title']) check(new RegExp(`\\n  ${name}: \\{ css: `).test(c47), `check 47 has the forced case "${name}"`);
const proof = read('scripts/ios/keyboard_proof.py');
check(/out \+= open_checks\(b, o, p\)/.test(proof) && /hasAttribute\('data-kf-keyboard'\)/.test(proof), 'keyboard_proof.py judges the keyboard-up reading and reads the state');

if (failures.length) {
  console.error(`\n${failures.length} failure(s)`);
  process.exit(1);
}
console.log('\nthe Ask keyboard-up layout: rule, wiring, CSS and proofs in place');
