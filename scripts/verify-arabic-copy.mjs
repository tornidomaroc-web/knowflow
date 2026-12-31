/**
 * Executable proof for the owner's Arabic microcopy batches (register #123).
 *
 * The approved batch files live in `docs/copy/ARABIC_STRINGS_*_v*.md`, one
 * table row per key: key | new Arabic | old Arabic. This proof reads every
 * such file and holds the REAL dictionary (`src/lib/i18n/locales/ar.ts`) to it:
 *
 *  1. Every row's key exists in ar.ts and holds exactly the approved new value.
 *  2. The key set did not change: ar.ts has exactly the English keys plus the
 *     four Arabic-only plural forms (streakUnit zero/two/few/many), 410 leaves
 *     (378 after #127 retired two keys, 380 after #128 added statusNoText and
 *     noTextLine, 381 after #130 added auth.noticeRecoveryExpired, 399 after
 *     STORE_PATH.md S4 added the 18 strings of dashboard.aiConsent, 409 after
 *     S3(a) added the 10 of dashboard.studyReminder, 410 after the login line
 *     for Google-registered students added auth.googleAccountHint, 413 after
 *     Step Wording-1 added the app's three: nav.createAccount,
 *     dashboard.newKb.errorLimitApp, dashboard.settings.subtitleApp; 418 after
 *     Step Redesign-2 added upload.uploadButton, typesLabel, sizeLine,
 *     dropHereTouch and agent.sources; 424 after Step Redesign-3 added the
 *     six of dashboard.subjectDetail.fileTypes; 426 after Option C added
 *     dashboard.subjectDetail.someNoTextLine and noTextFix; 428 after design
 *     "C" PR 3 added dashboard.upload.fromDevice and fromDeviceDesc; 429 after
 *     its review added dashboard.subjects.nothingToSummarise; 433 after G2
 *     added dashboard.agent.sourcePage, sourcePages, sourceSlide and
 *     sourceSlides, approved in app v7; 434 after activation 5 added
 *     dashboard.upload.awaitingConsent, approved in app v8; 444 after #317
 *     added auth.checkInboxApp and the nine of auth.errors, approved in app
 *     v9; 452 after the sample file added seven of dashboard.home.sample*
 *     and dashboard.agent.sampleQuestion, approved in app v10; 453 after the
 *     AI allowance added dashboard.aiAllowance.used, a DRAFT wired for review,
 *     docs/copy-drafts/ai_monthly_allowance.md; 481 after the camera screen
 *     added the 27 of dashboard.upload.camera and dashboard.aiConsent.photos,
 *     approved 2026-11-18 in app v11; 515 after in-app Pro added the 34 of
 *     dashboard.iap, approved 2026-11-18 in app v12; 516 after the
 *     restore fix added dashboard.iap.restoreFailed, approved in app v12 too;
 *     529 after voice input in Ask added the 13 of dashboard.agent.voice,
 *     approved 2026-11-19 in app v13; 533 after Sign in with Apple retired
 *     auth.appleFailed and added auth.appleUnfinished and four of
 *     dashboard.settings.deleteAccount, approved 2026-11-20 in app v14; 535
 *     after the in-app rating added dashboard.settings.rate and rateDesc,
 *     approved 2026-11-21 in app v15; 534 after login first (#360) left
 *     auth.noAccount unread and the login-title PR retired it; 543 after
 *     G3 PR 2 added the nine of dashboard.mistakes (title, description,
 *     the six forms of unit, empty), approved 2026-12-01 in app v16, four
 *     of them Arabic-only plural forms like streakUnit's; 565 after subject
 *     settings PR 2 added the 22 of dashboard.subjectSettings (the sheet and
 *     the twelve icon names), approved 2026-12-03 in app v17; 573 after
 *     item 6b PR 2 added the 8 of dashboard.subjectSettings.delete* and
 *     deleting (the delete button and its confirm view), approved
 *     2026-12-05 in app v18; 574 after big item 7 PR 2b added
 *     dashboard.agent.refused, the answer's own refusal line, approved
 *     2026-12-08 in app v19; 575 after big item 7 PR 4b added
 *     dashboard.quiz.errors.declined, the quiz's own decline line, approved
 *     2026-12-11 in app v20; 572 after big item 8 replaced the seven
 *     pricing.free.features and pricing.pro.features lines with four: the
 *     plan rows pricing.rowSummaries and rowQuizzes, pricing.note and
 *     pricing.pro.processing, wired as drafts and approved by the owner
 *     2026-12-11 in public v5 with pricing.title, both periods and
 *     pricing.checkout.misconfigured; still 572); 578 after /app, the
 *     Meta campaign's page, added the six of appPage, PROPOSED in public
 *     v6 on 2026-12-14 and awaiting the owner's review; 579 after the
 *     summary ceiling fix added dashboard.summary.errors.notCounted, wired
 *     as a draft and approved by the owner 2026-12-16 in app v21; 580 after
 *     the consent PR (#397) moved the AI permission sheet's signed-out line
 *     into the dictionaries as dashboard.aiConsent.signedOut, approved by the
 *     owner 2026-12-20 in app v22; 581 after camera first added
 *     dashboard.upload.camera.subjectName, wired as a draft and approved by
 *     the owner 2026-12-22 in app v23; 641 after the new home page (landing
 *     PR 1) added the sixty of landing2, all approved by the owner 2026-12-23
 *     in public v8: 58 with the page's table, then landing2.demo.summaryText
 *     and atpRespiration, drafted without the disputed ATP figure); 643 after
 *     the account page added dashboard.settings.now and twoSubscriptions,
 *     approved by the owner 2026-12-23 in app v24; 644 after the minimum age
 *     added legal.minimumAge, approved by the owner 2026-12-24 in public v9;
 *     647 after the account page's Paddle states added unknownState,
 *     oneEnding and errorUnconfirmed under dashboard.settings.
 *     cancelSubscription, approved by the owner 2026-12-26 in app v25; 653
 *     after the way back from a cancellation added the six of
 *     dashboard.settings.resumeSubscription, same approval, in app v26; 655
 *     after the home page's own tab title and share picture added
 *     landing2.meta.title and imageAlt, approved by the owner 2026-12-26 in
 *     public v10; still 655 after Pro at 20 summaries and 20 quizzes changed
 *     three strings and added none, approved 2026-12-27 in public v11; 656
 *     after the photographed material's card added
 *     dashboard.subjectDetail.photographedLine, approved by the owner
 *     2026-12-28 in app v27; 658 after sign-up with confirm-email off added
 *     auth.errors.accountExists and auth.emailHint and changed five strings,
 *     approved by the owner 2026-12-29 in public v12; 660 after the Free
 *     daily ceiling added dashboard.freeDay.web and app, approved by the
 *     owner 2026-12-29 in app v28; 663 after the human check on sign-up added
 *     auth.errors.check, auth.errors.checkBlocked and auth.checkBox, approved
 *     by the owner 2026-12-29 in public v13; 664 after a purchase the app could
 *     not confirm added dashboard.iap.purchaseUnknown, approved by the owner
 *     2026-12-31 in app v29; 665 after one Free account's own day added
 *     dashboard.accountDay, approved by the owner 2026-12-31 in app v30; 666
 *     after the question before Restore Purchases added
 *     dashboard.iap.restoreAsk, approved by the owner 2026-12-31 in app v31;
 *     680 after the practice test added its fourteen dashboard.practice keys,
 *     approved by the owner 2026-12-31 in app v32.
 *  7. RETIRED KEYS. A key the app no longer has is listed in RETIRED with the
 *     ruling that removed it. Its rows stay in the batch files, which are the
 *     owner's approved record and are never edited; they are read and checked
 *     for shape, but not asserted against ar.ts. The key must be absent from
 *     BOTH ar.ts and en.ts, so a retired key cannot quietly come back.
 *  3. Every {placeholder} survived: on every key, the Arabic placeholders are
 *     the English placeholders, as a set.
 *  4. Western digits only: no Arabic-Indic or Eastern Arabic-Indic digit
 *     anywhere in ar.ts.
 *  5. The batch files are internally sound: no key twice, no placeholder
 *     added or dropped between the old and new column, except where the owner
 *     approved new words that count (GAINED, by file and key).
 *  6. ORDER AND PRECEDENCE. Files are named
 *     `ARABIC_STRINGS_<group>_v<N>.md` for a batch and
 *     `ARABIC_STRINGS_<group>_v<N>_fix[<M>].md` for a correction to it, and are
 *     applied in that order (group, version, then the batch before its fixes).
 *     A later row for a key SUPERSEDES the earlier one: only its value is
 *     asserted, so no key is ever asserted at two values. A superseding row is
 *     accepted only if its "old" equals the value it supersedes, so a correction
 *     cannot skip a step or be written against the wrong base. Any .md under
 *     docs/copy/ that is neither the export (ARABIC_STRINGS.md) nor a validly
 *     named batch fails the proof rather than being silently ignored, and so
 *     does a table row in a batch that does not parse.
 *  8. ENGLISH TWINS. A batch that lists the approved English as bullets,
 *     "- `full.dotted.key`: English", holds en.ts to it byte for byte, in the
 *     same order (a later bullet for a key supersedes an earlier one). A
 *     dotted key that is not in en.ts fails; a bullet naming a short name
 *     (no dot, as in app v5's notes) is prose and is not read.
 *
 * A new batch or correction is landed by adding its file under docs/copy/;
 * this proof picks it up with no change here.
 *
 * KEYS ARE WRITTEN AS THE EXPORT WRITES THEM. `docs/copy/ARABIC_STRINGS.md`
 * names an array item `landing.features[0].title`, and a batch copied from it
 * does too; this proof walks the dictionary as `landing.features.0.title`. A
 * row's `[N]` is read as `.N`, so both spellings name the same leaf and are
 * checked for duplicates and supersession as one key. Before batch 3 no batch
 * held an array key, and such a row failed as "not a key in ar.ts".
 *
 * Tier 0: no network, no credential, no database, no app.
 *
 * Usage: node --experimental-strip-types scripts/verify-arabic-copy.mjs
 */
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, resolve as resolvePath } from 'node:path';
import { readFileSync, readdirSync } from 'node:fs';
import { installTsxHooks } from './lib/tsx-hooks.mjs';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
installTsxHooks(ROOT);
const failures = [];
const check = (ok, msg) => { if (!ok) failures.push(msg); };
const load = async (p) => import(pathToFileURL(resolvePath(ROOT, p)).href);

const { ar } = await load('src/lib/i18n/locales/ar.ts');
const { en } = await load('src/lib/i18n/locales/en.ts');

const leaves = (o, p = [], out = new Map()) => {
  if (typeof o === 'string') out.set(p.join('.'), o);
  else if (Array.isArray(o)) o.forEach((v, i) => leaves(v, [...p, String(i)], out));
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) leaves(v, [...p, k], out);
  return out;
};
const A = leaves(ar);
const E = leaves(en);
const ph = (s) => (s.match(/\{[a-zA-Z]+\}/g) ?? []).sort().join(',');

// 7. Keys the app no longer has, and the ruling that removed each.
const RETIRED = new Map([
  ['dashboard.upload.processing', '#127: never read; the upload box shows the reading/preparing/stillWorking stages'],
  ['dashboard.kbDetail.chunks', '#127: the chunk count left the material card'],
  ['auth.appleFailed', 'Sign in with Apple, item 4f (the owner-approved study siwa-study-daf888c, D1): its "could not open" was the web OAuth wording; auth.appleUnfinished replaces it'],
  ['auth.noAccount', 'login first (#360): the login page shows a full-width Create account button (nav.createAccount) and no longer reads this line'],
]);
for (const [key, why] of RETIRED) {
  check(!A.has(key), `${key} is retired (${why}) but is still in ar.ts`);
  check(!E.has(key), `${key} is retired (${why}) but is still in en.ts`);
}
let retiredRows = 0;
// 5. Rows approved with a placeholder their old value did not have.
const GAINED = new Map([['ARABIC_STRINGS_public_v11.md dashboard.iap.lead', '{n}']]);

// 1 + 5 + 6. The batch files, in order, with later rows superseding earlier ones.
const dir = resolvePath(ROOT, 'docs/copy');
const NAME = /^ARABIC_STRINGS_(.+)_v(\d+)(?:_fix(\d*))?\.md$/;
// Every .md here is either the export or a batch. Any other name (say
// "ARABIC_COPY_BATCH_2.md") would never be read, and this proof would pass
// without asserting a single one of its rows, so it fails instead.
const candidates = readdirSync(dir).filter((f) => /\.md$/i.test(f) && f !== 'ARABIC_STRINGS.md');
for (const f of candidates) check(NAME.test(f), `${f}: neither the export (ARABIC_STRINGS.md) nor a batch name (ARABIC_STRINGS_<group>_v<N>[_fix[<M>]].md); its rows would never be asserted`);
const batches = candidates
  .filter((f) => NAME.test(f))
  .map((f) => { const m = f.match(NAME); return { f, group: m[1], v: Number(m[2]), fix: m[3] === undefined ? -1 : Number(m[3] || 1) }; })
  .sort((a, b) => a.group.localeCompare(b.group) || a.v - b.v || a.fix - b.fix);
check(batches.length > 0, 'no approved batch file under docs/copy/');

// key -> { value, file } after every file is applied in order.
const approved = new Map();
let rowsTotal = 0;
let superseded = 0;
for (const { f } of batches) {
  const md = readFileSync(resolvePath(dir, f), 'utf8');
  const rows = [...md.matchAll(/^\| `([^`]+)` \| (.*?) \| (.*?) \|\s*$/gm)].map((m) => ({ key: m[1].replace(/\[(\d+)\]/g, '.$1'), neu: m[2], old: m[3] }));
  check(rows.length > 0, `${f}: no rows parsed`);
  // A table row the pattern above does not read (a key without backticks, a
  // missing closing pipe) would be skipped silently; every body row must parse.
  const bodyRows = md.split('\n').filter((l) => /^\|/.test(l) && !/^\|\s*Key\s*\|/.test(l) && !/^\|[\s|:-]+\|?\s*$/.test(l));
  check(bodyRows.length === rows.length, `${f}: ${bodyRows.length} table rows but ${rows.length} parsed; a row is not in the form | \`key\` | new | old |`);
  rowsTotal += rows.length;
  const seen = new Set();
  for (const r of rows) {
    check(!seen.has(r.key), `${f}: ${r.key} appears twice`);
    seen.add(r.key);
    check(ph(r.neu) === (GAINED.get(`${f} ${r.key}`) ?? ph(r.old)), `${f}: ${r.key} changes its placeholders ({${ph(r.old)}} -> {${ph(r.neu)}})`);
    if (RETIRED.has(r.key)) { retiredRows++; continue; }
    if (!A.has(r.key)) { check(false, `${f}: ${r.key} is not a key in ar.ts`); continue; }
    const prior = approved.get(r.key);
    if (prior) {
      superseded++;
      check(r.old === prior.value, `${f}: ${r.key} supersedes ${prior.file}, but its old value ${JSON.stringify(r.old)} is not the value that file approved, ${JSON.stringify(prior.value)}`);
    }
    approved.set(r.key, { value: r.neu, file: f });
  }
}
let wrong = 0;
for (const [key, { value, file }] of approved) {
  if (A.get(key) !== value) {
    wrong++;
    if (wrong <= 5) check(false, `${key} is ${JSON.stringify(A.get(key))}, approved ${JSON.stringify(value)} (${file})`);
  }
}
if (wrong > 5) check(false, `${wrong - 5} more keys do not hold their approved value`);
for (const { f } of batches) {
  const keys = [...approved.values()].filter((a) => a.file === f).length;
  console.error(`${f}: ${keys} keys asserted from this file`);
}
console.error(`${approved.size} keys asserted, ${superseded} earlier rows superseded, ${retiredRows} rows for retired keys, ${approved.size - wrong} hold`);

// 2. The key set.
{
  const pluralOnly = ['dashboard.home.streakUnit.zero', 'dashboard.home.streakUnit.two', 'dashboard.home.streakUnit.few', 'dashboard.home.streakUnit.many',
    'dashboard.mistakes.unit.zero', 'dashboard.mistakes.unit.two', 'dashboard.mistakes.unit.few', 'dashboard.mistakes.unit.many'];
  const onlyAr = [...A.keys()].filter((k) => !E.has(k)).sort();
  const onlyEn = [...E.keys()].filter((k) => !A.has(k)).sort();
  check(onlyAr.join() === [...pluralOnly].sort().join(), `keys only in ar.ts: ${onlyAr.join(', ') || '(none)'}; expected the eight Arabic-only plural forms`);
  check(onlyEn.length === 0, `keys missing from ar.ts: ${onlyEn.join(', ')}`);
  check(A.size === 680, `ar.ts has ${A.size} leaves, expected 680`);
}

// 3. Placeholders on every key.
{
  const diff = [...A.keys()].filter((k) => E.has(k) && ph(A.get(k)) !== ph(E.get(k)));
  check(diff.length === 0, `placeholders differ from English on: ${diff.join(', ')}`);
}

// 4. Western digits.
{
  const eastern = [...A.entries()].filter(([, v]) => /[٠-٩۰-۹]/.test(v)).map(([k]) => k);
  check(eastern.length === 0, `Eastern Arabic digits in: ${eastern.join(', ')}`);
}

// 8. English twins listed in the batches.
const approvedEn = new Map();
for (const { f } of batches) {
  const md = readFileSync(resolvePath(dir, f), 'utf8');
  for (const m of md.matchAll(/^- `([^`]+\.[^`]+)`: (.*)$/gm)) {
    const key = m[1].replace(/\[(\d+)\]/g, '.$1');
    if (!E.has(key)) { check(false, `${f}: English bullet for ${key}, which is not a key in en.ts`); continue; }
    approvedEn.set(key, { value: m[2].replace(/\r$/, ''), file: f });
  }
}
for (const [key, { value, file }] of approvedEn) check(E.get(key) === value, `en.ts ${key} is ${JSON.stringify(E.get(key))}, approved ${JSON.stringify(value)} (${file})`);
console.error(`${approvedEn.size} English twins asserted from the batch bullets`);

if (failures.length === 0) {
  console.log(`PASS: ${approved.size} approved Arabic strings hold in ar.ts (${rowsTotal} rows in ${batches.length} files, ${superseded} superseded, ${retiredRows} for retired keys), ${approvedEn.size} English twins hold in en.ts; the key set, every placeholder and Western digits are unchanged.`);
  process.exit(0);
}
console.log(`FAIL: ${failures.length} problem(s)`);
for (const f of failures) console.log('  ! ' + f);
process.exit(1);
