/**
 * Executable proof for CAMERA FIRST ON THE EMPTY HOME (the iOS app, shell 2).
 *
 *  1. WHO SEES IT. cameraFirstFromHeaders over the real user agents: the iOS
 *     app from shell 2 (iPhone and iPad, by header or marker) and nobody else:
 *     not Android's KnowFlowApp/2, not build 8, not the web.
 *  2. THE HOME draws it only at a subject count that was read and is 0, first
 *     under the greeting, and the preview follows the same rule.
 *  3. ONE TAP, NO SUBJECT. The card opens the phone's camera inside the tap and
 *     the shared camera screen; it creates nothing and names one id per card.
 *     The subject is made by the route (scripts/verify-page-reader.mjs).
 *  4. THE HANDOFF: taken once, only by its own subject.
 *  5. THE NEW-SUBJECT FORM never shows a database message, and a check-limit
 *     that failed is not "the limit".
 *
 * PLANTS (KF_CAMERA_FIRST_PLANT, each must fail): `android` lets every shell 2
 * in; `unread` treats an unread count as 0; `raw` puts the database's message
 * back on the form.
 *
 * Usage: node --experimental-strip-types scripts/verify-camera-first.mjs
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve as resolvePath } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { installTsxHooks } from './lib/tsx-hooks.mjs';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
const PLANT = process.env.KF_CAMERA_FIRST_PLANT || '';
if (PLANT && !['android', 'unread', 'raw'].includes(PLANT)) throw new Error(`unknown plant ${PLANT}`);
installTsxHooks(ROOT, {});
const load = (p) => import(pathToFileURL(resolvePath(ROOT, p)).href);
const read = (p) => readFileSync(resolvePath(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
let pass = 0;
const failures = [];
const check = (ok, name) => { if (ok) pass++; else failures.push(name); console.log(`  ${ok ? 'OK  ' : 'FAIL'}  ${name}`); };

console.log('1. who sees it');
{
  const P = await load('src/lib/platform.ts');
  const first = PLANT === 'android' ? (get) => P.cameraAllowed(P.shellVersionFromHeaders(get)) : P.cameraFirstFromHeaders;
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
  const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)';
  const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 7 Build/AP3A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36';
  for (const [ua, want, what] of [
    [`${IPHONE} KnowFlowApp/2`, true, 'the iPhone app, shell 2'],
    [`${IPHONE} KnowFlowApp/3`, true, 'the iPhone app, a later shell'],
    [`${IPAD} KnowFlowApp/2`, true, 'the iPad app that calls itself a Mac'],
    [`${ANDROID} KnowFlowApp/2`, false, 'the Android app, which sends shell 2 as well'],
    [`${IPHONE} KnowFlowApp/1`, false, 'build 8 (shell 1)'],
    [IPHONE, false, 'Safari on an iPhone'],
    [ANDROID, false, 'a browser on Android'],
    ['', false, 'no user agent'],
  ]) check(first((n) => (n.toLowerCase() === 'user-agent' ? ua : null)) === want, `${what}: ${want ? 'camera first' : 'the home it had'}`);
}

console.log('2. the home');
{
  let home = read('src/app/[locale]/dashboard/(home)/page.tsx');
  if (PLANT === 'unread') home = home.replace('show={kbCount === 0}', 'show={!kbCount}');
  check(home.includes('scanFirst={(await currentCameraFirst()) ? <ScanFirst locale={safeLocale} show={kbCount === 0} /> : null}'), 'drawn only when the subject count was read and is exactly 0 (a failed read is null)');
  check(/kbCount/.test(home) && /count/.test(home), 'the count is the home\'s own');
  const prev = read('src/app/[locale]/preview/student-home/page.tsx');
  check(prev.includes("(await currentCameraFirst()) ? <ScanFirst locale={safeLocale} show={counts.subjects === 0} /> : null}"), 'the preview draws the same component by the same rule');
  const sh = read('src/components/dashboard/StudentHome.tsx');
  check(/<\/header>\s*\{\/\* [^*]*Camera first[^*]*\*\/\}\s*\{scanFirst\}/.test(sh) && (sh.match(/\{scanFirst\}/g) || []).length === 1, 'it is the first thing under the greeting, once');
  check(/scanFirst = null/.test(sh), 'without it the home is the one it was');
}

console.log('3. one tap, no subject');
{
  const s = read('src/components/dashboard/ScanFirst.tsx');
  const code = s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const press = /const press = \(\) => \{([\s\S]*?)\n  \};/.exec(code)?.[1] ?? '';
  check(/^\s*if \(!cameraRef\.current\?\.holding\(\)\) cameraRef\.current\?\.capture\(\);/.test(press) && /setOpen\(true\)/.test(press) && !/await|setTimeout/.test(press), 'the tap opens the camera first thing, inside the activation, and the camera screen');
  check(/if \(!subjectId\) setSubjectId\(newBatchId\(\)\);/.test(press) && (code.match(/newBatchId\(\)/g) || []).length === 1, 'one id per card, kept across tries');
  check(!/supabase|fetch\(|from\('/.test(code), 'the card writes nothing');
  check(/labels\.title/.test(code) && /labels\.desc/.test(code) && !/>[^<>{}]*[A-Za-z\u0600-\u06FF]{2,}[^<>{}]*</.test(code.slice(code.lastIndexOf('return ('))), 'its words are the approved camera title and line, none typed here');
  check(/if \(mounted\.current\) \{\s*if \(openRef\.current\) router\.push\(subjectCreatedPath\(locale, result\.doc\.kb_id\)\);[^}]*\}\s*scanEnded\(\);/.test(code), 'it opens the new subject only for a student still on this screen');
  check(/if \(cameraRef\.current\?\.unsettled\(\)\) scanEnded\(\)/.test(code), 'closing after a send that did not end well draws the home again');
  check(/if \(!show && !open && !held\) return null;/.test(code) && /setHeld\(cameraRef\.current\?\.holding\(\) \?\? false\)/.test(code), 'photographed pages keep the card: a home drawn again with a subject does not throw them away');
  check(/const failed = \(\) => \{\s*if \(mounted\.current && openRef\.current\) return;[^\n]*\s*if \(mounted\.current\) setOpen\(true\);\s*(?:\/\/[^\n]*\s*)?scanEnded\(\);/.test(code), 'closed during the read and the read failed: the screen opens again with the reason');
  check(/useEffect\(\(\) => onScanEnded\(redraw, show\), \[redraw, show\]\);/.test(code) && !/router\.refresh/.test(code), 'every redraw of the home goes through useRedraw, never a bare router.refresh() (Next 15.5 can leave that undrawn)');
  const cam = read('src/components/upload/CameraPages.tsx');
  check((cam.match(/noteSetback\(\);\n\s*onFailed\?\.\(\);/g) || []).length === 3, 'every end of a send that is not a 200 is reported: no upload, no answer, a refusal');
  check(cam.includes('...(newSubject ? { new_subject: true } : {})') && /newSubject = false/.test(cam), 'only this caller asks for a subject to be made');
  check(cam.includes('{message && subjectsOffer && <ProLimitOffer kind="subjects" />}') && /setSubjectsOffer\(result\.status === 403 && reply\?\.code === SAMPLE_SUBJECT_LIMIT\)/.test(cam) && (cam.match(/setSubjectsOffer\(false\)/g) || []).length === (cam.match(/setFilesOffer\(false\)/g) || []).length, 'the subject limit shows the Pro offer, cleared wherever the files offer is');
  check(cam.indexOf("await ensure(null, { photos: true, trigger: 'camera' })") > 0 && cam.indexOf("await ensure(null, { photos: true, trigger: 'camera' })") < cam.indexOf('await sendPageBatch('), 'the permission is asked where it was, before a byte leaves');
}

console.log('4. the handoff');
{
  const H = await load('src/lib/camera-handoff.ts');
  const A = { doc: { kb_id: 'a' }, unread: [{ n: 2, problem: 'no-text' }] };
  check(H.takeCameraResult('a') === null, 'nothing waiting: nothing taken');
  H.putCameraResult(A);
  check(H.takeCameraResult('b') === null, 'another subject does not take it');
  check(H.takeCameraResult('a') === A && H.takeCameraResult('a') === null, 'its subject takes it, once');
  let [a, b] = [0, 0];
  const offA = H.onScanEnded(() => { a += 1; }, true);
  H.scanEnded();
  check(a === 1, 'the home on the screen hears that a scan ended');
  offA();
  H.scanEnded();
  const offB = H.onScanEnded(() => { b += 1; }, true);
  check(a === 1 && b === 1, 'a scan that ended with no home on the screen: the next stale home is told, once');
  offB();
  H.onScanEnded(() => { b += 1; }, true)();
  check(b === 2, 'it left before it was drawn again: so is the one after it');
  H.onScanEnded(() => { b += 1; }, false)();
  H.onScanEnded(() => { b += 1; }, true)();
  check(b === 2, 'a home the server drew with the subject asks for nothing, and ends it');
  const dz = read('src/components/upload/DropZone.tsx');
  const eff = /const done = previewCamera \|\| previewFile \? null : takeCameraResult\(kbId\);\s*if \(done\) (\w+)\(done\);/.exec(dz);
  check(eff?.[1] === 'showCameraDone' && !/onSuccess/.test(/const showCameraDone = ([\s\S]*?)\n  \};/.exec(dz)?.[1] ?? 'onSuccess'), 'the subject page shows it without adding the material a second time');
}

console.log('5. the new-subject form');
{
  const { subjectInsertFailure } = await load('src/lib/subject-create.ts');
  for (const [code, want] of [['23514', 'name'], ['42501', 'session'], ['PGRST301', 'session'], ['PGRST303', 'session'], ['PGRST204', 'unavailable'], ['57014', 'unavailable'], ['', 'unavailable'], [undefined, 'unavailable']])
    check(subjectInsertFailure({ code }) === want, `insert error ${JSON.stringify(code)}: ${want}`);
  check(subjectInsertFailure(null) === 'unavailable', 'no error object: unavailable');
  let form = read('src/app/[locale]/dashboard/knowledge/new/page.tsx');
  if (PLANT === 'raw') form = form.replace(/setError\(failure === 'session'[^\n]*/, 'setError(insertError.message);');
  const shown = [...form.matchAll(/setError\(([^\n]*)\);/g)].map((m) => m[1]);
  check(shown.length > 3 && shown.every((x) => !/insertError|\.message|details|hint/.test(x)), `no sentence on the form comes from an error object (${shown.length} read)`);
  const guard = /const res = await fetch\('\/api\/check-limit'\)\.catch\(\(\) => null\);([\s\S]*?)const \{ canCreate, limit, tier \} = room;/.exec(form)?.[1] ?? '';
  check(/typeof room\?\.canCreate !== 'boolean'/.test(guard) && /setLoading\(false\);\s*return;/.test(guard) && /res\?\.status === 401 \? t\.dashboard\.newKb\.errorAuth : TEMPORARILY_UNAVAILABLE/.test(guard), 'a check-limit that did not answer gives the button back and an approved sentence, never "a limit of undefined"');
}
console.log(`\n${pass} passed, ${failures.length} failed`);
for (const f of failures) console.log(`  ! ${f}`);
process.exit(failures.length ? 1 : 0);
