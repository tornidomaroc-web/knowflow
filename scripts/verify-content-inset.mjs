/**
 * iOS 1.1.1, Ask follow-up 7: the shell's web view adds no scroll-view inset
 * of its own (capacitor.config.ts `ios.contentInset: 'never'`), and both iOS
 * simulator runs assert that one web-keyboard open and close leaves the page
 * where it was.
 *
 * Why (probe #385, run 49377373697, iPhone 16, iOS 26.2): with 'automatic'
 * the page stayed scrolled by the 34 pt bottom inset after the keyboard
 * closed (title 67 -> 33, innerHeight 852 -> 818, tab bar 806 -> 772); with
 * 'never' it came back exactly. The page clears the notch, the status bar
 * and the home indicator itself (viewport-fit=cover + env(safe-area-inset-*),
 * scripts/verify-safe-areas.mjs).
 *
 * Holds, from the sources (no Mac here: the readings are ios-smoke's and
 * ios-signed-in's):
 *   1. capacitor.config.ts says contentInset 'never' once and 'automatic'
 *      nowhere; the committed iOS copy (what the shell reads) says "never";
 *      Capacitor's own default is never too (CAPInstanceDescriptor.m), so a
 *      dropped key would not bring 'automatic' back, only this line can.
 *   2. ios-smoke: the built app's capacitor.config.json is read and must say
 *      never; the hardware keyboard is disconnected before the boot; the
 *      smoke keyboard steps go in after wording-unplant (the sign-up twin);
 *      the assertions are keyboard_proof.checks; the workflow runs on a
 *      change to scripts/ios/.
 *   3. ios-signed-in: the same disconnect before the boot; the ask steps go
 *      in after ask-voice (the English Ask screen) and are asserted there.
 *   4. scripts/ios/keyboard_proof.py --self-test: the #385 'never' readings
 *      pass, its 'automatic' readings fail, and every planted wrong reading
 *      fails its own check; no step types a value, clicks or sends.
 *
 * Tier 0: no network, no credential, no database, no app.
 *
 * Usage: node --experimental-strip-types scripts/verify-content-inset.mjs
 */
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, resolve as resolvePath } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(resolvePath(ROOT, p), 'utf8').replace(/\r/g, '');
const failures = [];
const check = (ok, msg) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`);
  if (!ok) failures.push(msg);
};

// 1. The config and its iOS copy.
const cap = read('capacitor.config.ts');
check((cap.match(/contentInset: 'never'/g) || []).length === 1 && !/contentInset: '(automatic|always|scrollableAxes)'/.test(cap), "capacitor.config.ts: ios.contentInset is 'never', once");
const iosCopy = JSON.parse(read('ios/App/App/capacitor.config.json'));
check(iosCopy?.ios?.contentInset === 'never', `ios/App/App/capacitor.config.json (what the shell reads): contentInset = ${iosCopy?.ios?.contentInset}`);
check(iosCopy?.ios?.appendUserAgent === 'KnowFlowApp/2', 'ios/App/App/capacitor.config.json keeps the KnowFlowApp/2 marker');
const pkg = JSON.parse(read('package.json'));
check(/^\^?8\./.test(pkg.dependencies?.['@capacitor/ios'] || pkg.devDependencies?.['@capacitor/ios'] || ''), `@capacitor/ios is 8.x (the version whose default is never): ${pkg.dependencies?.['@capacitor/ios'] || pkg.devDependencies?.['@capacitor/ios']}`);

// 2 and 3. The workflows.
const disconnect = /defaults write com\.apple\.iphonesimulator ConnectHardwareKeyboard -bool false[^\n]*\n[^\n]*DevicePreferences\.\$udid\.ConnectHardwareKeyboard" -bool false/;
const smoke = read('.github/workflows/ios-smoke.yml');
check(/python3 -c 'import json,sys; print\(json\.load\(open\(sys\.argv\[1\]\)\)\["ios"\]\.get\("contentInset"\)\)' "\$app\/capacitor\.config\.json"/.test(smoke) && /test "\$inset" = "never"/.test(smoke), "ios-smoke reads the built shell's contentInset and fails unless it is never");
{
  const m = disconnect.exec(smoke);
  const boot = smoke.indexOf('xcrun simctl boot "$udid"');
  check(!!m && boot > m.index, 'ios-smoke disconnects the hardware keyboard before it boots the simulator');
}
check(/python3 scripts\/ios\/keyboard_proof\.py --insert smoke "\$RUNNER_TEMP\/steps\.json" --after wording-unplant\n\s*steps=\$\(base64 < "\$RUNNER_TEMP\/steps\.json"/.test(smoke), 'ios-smoke writes the keyboard steps into the online steps before it encodes them (after wording-unplant, on the sign-up twin)');
check(/from keyboard_proof import checks as keyboard_checks\n\s*for ok, msg, _ in keyboard_checks\(by\):\n\s*need\(ok, "15\. " \+ msg\)/.test(smoke), 'ios-smoke asserts keyboard_proof.checks on the online readings (proof 15)');
check(/#   15\. The web keyboard leaves the page where it was/.test(smoke), "ios-smoke's header lists proof 15");
check(/- 'scripts\/ios\/\*\*'/.test(smoke) && /- 'capacitor\.config\.ts'/.test(smoke), 'ios-smoke runs on a change to scripts/ios/ and to capacitor.config.ts');

const si = read('.github/workflows/ios-signed-in.yml');
{
  const m = disconnect.exec(si);
  const boot = si.indexOf('nohup xcrun simctl boot "$udid"');
  check(!!m && boot > m.index, 'ios-signed-in disconnects the hardware keyboard before it boots the simulator');
}
check(/python3 scripts\/ios\/keyboard_proof\.py --insert ask "\$RUNNER_TEMP\/steps\.json" --after ask-voice\n/.test(si) && si.indexOf('--after ask-voice\n') < si.indexOf('steps=$(base64 < "$RUNNER_TEMP/steps.json"'), 'ios-signed-in writes the Ask keyboard steps in after ask-voice, before it encodes them');
check(/from keyboard_proof import checks as keyboard_checks\n\s*for ok, msg, _ in keyboard_checks\(by\):\n\s*need\(ok, msg\)/.test(si) && /the keyboard cycle ran on the English Ask screen/.test(si), 'ios-signed-in asserts keyboard_proof.checks, on the English Ask screen');
check((si.match(/keyboard_proof\.py --insert ask/g) || []).length === 2 && /keyboard_proof\.py --insert ask "\$RUNNER_TEMP\/steps\.json" --after ar-ask --prefix kbar\n/.test(si) && si.indexOf('--after ar-ask --prefix kbar\n') < si.indexOf('steps=$(base64 < "$RUNNER_TEMP/steps.json"'), 'ios-signed-in runs the keyboard cycle twice, on the English and the Arabic Ask screen (the screens scenario only)');
check(/for ok, msg, _ in keyboard_checks\(by, "kbar"\):\n\s*need\(ok, msg\)/.test(si) && /the keyboard cycle ran on the Arabic Ask screen/.test(si), 'ios-signed-in asserts the Arabic cycle too');

// 4. The asserter's self-test.
const kp = read('scripts/ios/keyboard_proof.py');
check(/def checks\(by, prefix="kb"\):/.test(kp) && /def steps\(kind, prefix="kb"\):/.test(kp) && /def open_checks\(b, o, p="kb"\):/.test(kp) && /MIN_DROP = 250/.test(kp), 'scripts/ios/keyboard_proof.py holds the steps and the checks (keyboard drop >= 250 pt)');
const py = ['python3', 'python'].map((cmd) => spawnSync(cmd, ['scripts/ios/keyboard_proof.py', '--self-test'], { cwd: ROOT, encoding: 'utf8' })).find((r) => !r.error && !/was not found/.test(r.stderr || ''));
const st = py ? `${py.stdout}${py.stderr}` : '';
check(!!py && py.status === 0 && /^self-test: (\d+) forced case\(s\), all caught; the never readings pass$/m.test(st), `keyboard_proof.py --self-test: ${(/^self-test:.*$/m.exec(st) || [st.trim().split('\n').pop() || 'no result'])[0]}`);

if (failures.length) {
  console.error(`\n${failures.length} failure(s)`);
  process.exit(1);
}
console.log('\ncontent inset: never, and both iOS runs assert the keyboard cycle');
