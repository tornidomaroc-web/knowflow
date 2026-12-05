/**
 * Executable proof for big item 6b, PR 2 of 2: the "Delete subject" button in
 * the subject settings sheet and its confirm view. The server half (DELETE
 * /api/subjects/[id]) is PR 1, proven by verify-subject-delete.mjs.
 * Plain node, no database, no app running, no network.
 *
 *   1. THE REQUEST (src/lib/subject-delete-client.ts), against a recording
 *      fake fetch and a recording fake router: ONE call, DELETE, to
 *      /api/subjects/{id}, no body; 200 and 404 are `gone` and go home with
 *      router.replace('/{locale}/dashboard') THEN router.refresh(); 400, 401,
 *      500 and a thrown network error are `failed` and touch the router not
 *      at all.
 *   2. PLANTED. The same judge run on four wrong clients (two requests; 500
 *      taken as gone; the wrong URL; refresh without replace). Each must be
 *      caught, or the proof fails: the judge is not blind.
 *   3. THE SHEET, rendered for real (SubjectSettingsControl, demo states), en
 *      and ar: the form ends with a hairline and the full-width danger button
 *      at the default size (h-11, 44 px; never sm's h-9), after Cancel/Save;
 *      the confirm view REPLACES the form (no name field, no fieldset), the
 *      dialog is named by its title, the title is focusable (tabindex -1),
 *      the warning and the kept line, "Delete permanently" then "Keep
 *      subject"; "deleting": the deleting label with aria-busy, never
 *      `disabled`, and Keep disabled; "deleteFailed": the failed line as an
 *      alert and both buttons working.
 *   4. THE WIRING (source): the sheet's close is refused while the request
 *      runs; the click goes through useSingleFlight and stops once gone;
 *      Keep returns focus to the delete button; the title takes focus.
 *   5. KEEP-TOGETHER: KEEP_TOGETHER_SUBJECT_DELETE is exactly ar.ts's
 *      deleteConfirm, deleteKeep and deleteOpen; the Arabic buttons carry the
 *      no-break space; the English ones are untouched.
 *   6. THE STRINGS: the eight English values as decided.
 *
 * Usage:
 *   node --experimental-strip-types scripts/verify-subject-delete-ui.mjs
 */
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, resolve as resolvePath } from 'node:path';
import { readFileSync, existsSync } from 'node:fs';
import { installTsxHooks } from './lib/tsx-hooks.mjs';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
installTsxHooks(ROOT, {
  '@/lib/supabase/client': 'export function createClient(){ throw new Error("no client in this proof"); }',
});
const React = (await import('react')).default;
const { renderToStaticMarkup } = await import('react-dom/server');
const read = (p) => (existsSync(resolvePath(ROOT, p)) ? readFileSync(resolvePath(ROOT, p), 'utf8') : '');
const h = React.createElement;

let pass = 0;
const failures = [];
function check(name, ok, detail = '') {
  if (ok) pass += 1;
  else failures.push(name);
  console.log(`  ${ok ? 'OK  ' : 'FAIL'}  ${name}${!ok && detail ? `\n        ${detail}` : ''}`);
}
async function load(p) {
  try {
    return await import(pathToFileURL(resolvePath(ROOT, p)).href);
  } catch (e) {
    console.log(`  (could not load ${p}: ${String(e).slice(0, 160)})`);
    return null;
  }
}

const client = await load('src/lib/subject-delete-client.ts');
const sheetMod = await load('src/components/materials/SubjectSettings.tsx');
const keepMod = await load('src/lib/keep-together.ts');
const en = (await load('src/lib/i18n/locales/en.ts'))?.en;
const ar = (await load('src/lib/i18n/locales/ar.ts'))?.ar;
const SID = '3f1c2a9e-7b4d-4c1e-9a2f-0d6b8e5c4a11';

// --- 1 + 2. the request and the judge --------------------------------------------------------
/**
 * The judge: runs a client (`run(subjectId, locale, router, send)`) through every answer and
 * returns what is wrong. An empty list is a pass.
 */
async function judge(run) {
  const wrong = [];
  const cases = [
    { answer: 200, want: 'gone' },
    { answer: 404, want: 'gone' },
    { answer: 400, want: 'failed' },
    { answer: 401, want: 'failed' },
    { answer: 500, want: 'failed' },
    { answer: 'throw', want: 'failed' },
  ];
  for (const c of cases) {
    const calls = [];
    const nav = [];
    const send = async (url, init) => {
      calls.push({ url, method: init && init.method, body: init && init.body });
      if (c.answer === 'throw') throw new TypeError('Failed to fetch');
      return { status: c.answer };
    };
    const router = { replace: (href) => nav.push(`replace ${href}`), refresh: () => nav.push('refresh') };
    let out;
    try { out = await run(SID, 'ar', router, send); } catch (e) { wrong.push(`${c.answer}: threw ${e}`); continue; }
    if (calls.length !== 1) wrong.push(`${c.answer}: ${calls.length} request(s), want 1`);
    if (calls[0] && calls[0].url !== `/api/subjects/${SID}`) wrong.push(`${c.answer}: the request went to ${calls[0].url}`);
    if (calls[0] && calls[0].method !== 'DELETE') wrong.push(`${c.answer}: method ${calls[0].method}`);
    if (calls[0] && calls[0].body !== undefined) wrong.push(`${c.answer}: a body was sent`);
    if (out !== c.want) wrong.push(`${c.answer}: outcome ${out}, want ${c.want}`);
    const wantNav = c.want === 'gone' ? ['replace /ar/dashboard', 'refresh'] : [];
    if (JSON.stringify(nav) !== JSON.stringify(wantNav)) wrong.push(`${c.answer}: router ${JSON.stringify(nav)}, want ${JSON.stringify(wantNav)}`);
  }
  return wrong;
}

console.log('1. the request (src/lib/subject-delete-client.ts):');
if (client) {
  const real = await judge((id, locale, router, send) => client.deleteSubjectAndGoHome(id, locale, router, send));
  check('one DELETE to /api/subjects/{id}; 200/404 go home (replace then refresh); 400/401/500/network fail and stay', real.length === 0, real.join('; '));
  check('the home is /{locale}/dashboard', client.subjectDeleteHome('en') === '/en/dashboard' && client.subjectDeleteHome('ar') === '/ar/dashboard');
  // The default send is the browser's fetch, called once, same origin, as DELETE.
  const was = globalThis.fetch;
  const seen = [];
  globalThis.fetch = async (url, init) => { seen.push([url, init && init.method]); return { status: 200 }; };
  try {
    const out = await client.requestSubjectDelete(SID);
    check('with no send given it uses fetch, once, DELETE, a relative URL', out === 'gone' && seen.length === 1 && seen[0][0] === `/api/subjects/${SID}` && seen[0][1] === 'DELETE', JSON.stringify(seen));
  } finally { globalThis.fetch = was; }

  console.log('');
  console.log('2. planted (each must be caught):');
  const plants = {
    'two requests': async (id, locale, router, send) => { await send(`/api/subjects/${id}`, { method: 'DELETE' }); return client.deleteSubjectAndGoHome(id, locale, router, send); },
    '500 taken as gone': async (id, locale, router, send) => {
      const r = await send(`/api/subjects/${id}`, { method: 'DELETE' });
      if (r.status === 200 || r.status === 404 || r.status === 500) { router.replace(`/${locale}/dashboard`); router.refresh(); return 'gone'; }
      return 'failed';
    },
    'wrong URL': async (id, locale, router, send) => client.deleteSubjectAndGoHome(id, locale, router, (url, init) => send(url.replace('/api/subjects/', '/api/knowledge/'), init)),
    'refresh without replace': async (id, locale, router, send) => client.deleteSubjectAndGoHome(id, locale, { replace: () => {}, refresh: router.refresh }, send),
  };
  for (const [name, run] of Object.entries(plants)) {
    const w = await judge(run);
    check(`planted "${name}" is caught`, w.length > 0, 'the judge passed a wrong client');
    console.log(`        (${w.length} finding(s); first: ${w[0] || 'none'})`);
  }
} else {
  check('src/lib/subject-delete-client.ts loads', false);
}

// --- 3. the sheet, rendered ------------------------------------------------------------------
console.log('');
console.log('3. the sheet, rendered:');
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;');
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
if (sheetMod && en && ar && keepMod) {
  const { SubjectSettingsControl } = sheetMod;
  for (const [lang, dict] of [['en', en], ['ar', ar]]) {
    const L = dict.dashboard.subjectSettings;
    const kt = (s) => esc(keepMod.keepTogetherSubjectDelete(s));
    const render = (demo) => renderToStaticMarkup(h(SubjectSettingsControl, { subjectId: SID, name: 'Microeconomics', icon: null, labels: L, locale: lang, demo }));
    const open = render('open');
    const btn = open.match(/<button type="button" data-kf-subject-delete-open=""[^>]*>[^<]*<\/button>/)?.[0] ?? '';
    check(`${lang}: the form has the "${L.deleteOpen}" button`, btn.includes(`>${kt(L.deleteOpen)}</button>`), btn.slice(0, 200));
    check(`${lang}: it is full width, danger, default size (h-11), never sm (h-9)`, /\bw-full\b/.test(btn) && /text-danger/.test(btn) && /\bh-11\b/.test(btn) && !/\bh-9\b/.test(btn));
    const iSave = open.indexOf('data-kf-subject-save');
    const iDel = open.indexOf('data-kf-subject-delete-open');
    const between = open.slice(iSave, iDel);
    check(`${lang}: below Cancel/Save, after a hairline, inside the form`, iSave > 0 && iDel > iSave && /border-t border-border/.test(between) && open.indexOf('</form>') > iDel);
    check(`${lang}: the form is named by the settings title and has no confirm view`, open.includes(`aria-label="${esc(L.title)}"`) && !open.includes('data-kf-subject-delete='));
    const conf = render('delete');
    check(`${lang}: "delete": the confirm view replaces the form (no form, no name field, no icon group)`, conf.includes('data-kf-subject-delete="confirm"') && !conf.includes('data-kf-subject-sheet') && !conf.includes('<form') && !conf.includes('data-kf-subject-name') && !conf.includes('<fieldset'));
    // The dialog's own name (the header tile is named "Subject settings" too, which is the settings title).
    const dialogName = (html) => html.match(/role="dialog" aria-modal="true" aria-label="([^"]*)"/)?.[1];
    check(`${lang}: the sheet is named by the confirm title`, dialogName(conf) === esc(L.deleteTitle) && dialogName(open) === esc(L.title), `${dialogName(conf)} / ${dialogName(open)}`);
    check(`${lang}: the title, focusable by script only (tabindex -1)`, new RegExp(`<h2 [^>]*tabindex="-1"[^>]*data-kf-subject-delete-title=""[^>]*>${reEsc(esc(L.deleteTitle))}</h2>`, 'i').test(conf));
    check(`${lang}: the warning and the kept line`, conf.includes(`>${esc(L.deleteWarning)}</p>`) && conf.includes(`>${esc(L.deleteKept)}</p>`));
    const iC = conf.indexOf('data-kf-subject-delete-confirm');
    const iK = conf.indexOf('data-kf-subject-delete-keep');
    check(`${lang}: "${L.deleteConfirm}" then "${L.deleteKeep}", both full width`, iC > 0 && iK > iC && conf.includes(`>${kt(L.deleteConfirm)}</button>`) && conf.includes(`>${kt(L.deleteKeep)}</button>`) && (conf.match(/data-kf-subject-delete-(confirm|keep)=""[^>]*\bw-full\b/g) || []).length === 2);
    check(`${lang}: no failed line, nothing busy, Keep enabled`, !conf.includes('data-kf-subject-delete-failed') && !conf.includes('aria-busy') && !/data-kf-subject-delete-keep=""[^>]*disabled=""/.test(conf));
    const busy = render('deleting');
    const cb = busy.match(/<button [^>]*data-kf-subject-delete-confirm=""[^>]*>[^<]*<\/button>/)?.[0] ?? '';
    check(`${lang}: "deleting": "${L.deleting}", aria-busy, never disabled`, busy.includes('data-kf-subject-delete="deleting"') && cb.includes(`>${esc(L.deleting)}</button>`) && /aria-busy="true"/.test(cb) && /aria-disabled="true"/.test(cb) && !/ disabled=""/.test(cb), cb);
    check(`${lang}: "deleting": Keep is disabled`, /<button [^>]*data-kf-subject-delete-keep=""[^>]*disabled=""/.test(busy) || /<button [^>]*disabled=""[^>]*data-kf-subject-delete-keep=""/.test(busy));
    const failed = render('deleteFailed');
    check(`${lang}: "deleteFailed": the failed line as an alert, both buttons working`, failed.includes(`role="alert" data-kf-subject-delete-failed=""`) && failed.includes(esc(L.deleteFailed)) && !/data-kf-subject-delete-keep=""[^>]*disabled=""/.test(failed) && !failed.includes('aria-busy'));
  }
} else {
  check('the sheet, the dictionaries and keep-together load', false);
}

// --- 4. the wiring ---------------------------------------------------------------------------
console.log('');
console.log('4. the wiring (src/components/materials/SubjectSettings.tsx):');
const src = read('src/components/materials/SubjectSettings.tsx');
check('the sheet does not close while the request runs (Escape and the backdrop both call onClose)', /onClose=\{\(\) => \{\s*if \(!deleting\.current\) setOpen\(false\);\s*\}\}/.test(src));
check('the flag is set before the request and cleared only on failure', /deleting\.current = true;\s*const outcome = await deleteSubjectAndGoHome\(subjectId, locale, router\);\s*\/\/[^\n]*\n\s*if \(outcome === 'failed'\) deleting\.current = false;/.test(src));
check('the press goes through useSingleFlight and stops once the subject is gone', /const confirm = once\(async \(\) => \{\s*if \(demo \|\| gone\.current\) return;/.test(src) && /gone\.current = true;/.test(src));
check('the title takes focus when the confirm view arrives', /useEffect\(\(\) => \{\s*titleRef\.current\?\.focus\(\);\s*\}, \[\]\);/.test(src));
check('Keep returns focus to the delete button', /if \(focusDelete\) deleteRef\.current\?\.focus\(\);/.test(src) && /setReturning\(true\);\s*onView\('form'\);/.test(src));
check('the sheet label follows the view', /label=\{view === 'confirm' \? labels\.deleteTitle : labels\.title\}/.test(src));
check('each opening starts on the form', /setOpening\(\(n\) => n \+ 1\);\s*setView\('form'\);/.test(src));
const page = read('src/app/[locale]/dashboard/knowledge/[id]/page.tsx');
check('the subject page passes its locale', /labels=\{t\.dashboard\.subjectSettings\}\s*locale=\{safeLocale\}/.test(page));

// --- 5. keep-together ------------------------------------------------------------------------
console.log('');
console.log('5. keep-together:');
if (keepMod && ar && en) {
  const S = ar.dashboard.subjectSettings;
  const list = [...(keepMod.KEEP_TOGETHER_SUBJECT_DELETE || [])];
  check('KEEP_TOGETHER_SUBJECT_DELETE is ar.ts deleteConfirm, deleteKeep, deleteOpen', JSON.stringify(list) === JSON.stringify([S.deleteConfirm, S.deleteKeep, S.deleteOpen]));
  for (const k of ['deleteConfirm', 'deleteKeep', 'deleteOpen']) {
    const out = keepMod.keepTogetherSubjectDelete(S[k]);
    check(`ar ${k}: one no-break space, no plain space`, (out.match(/ /g) || []).length === 1 && !out.includes(' '));
  }
  const E = en.dashboard.subjectSettings;
  check('en: the three labels are not changed', ['deleteConfirm', 'deleteKeep', 'deleteOpen'].every((k) => keepMod.keepTogetherSubjectDelete(E[k]) === E[k]));
  // The planted twin: a list missing an entry must leave that label breakable.
  const planted = S.deleteKeep.replace(' ', ' ') !== keepMod.keepTogether(S.deleteKeep);
  check('planted: the plain keepTogether() leaves the Arabic "Keep subject" breakable (the list is what glues it)', planted);
}

// --- 6. the strings --------------------------------------------------------------------------
console.log('');
console.log('6. the strings:');
const WANT = {
  deleteOpen: 'Delete subject',
  deleteTitle: 'Delete this subject?',
  deleteWarning: 'The subject and everything in it are deleted permanently: its materials and their files, summaries and quizzes, and its Ask conversations. Nothing can be restored.',
  deleteKept: "Your streak stays as it is. Deleting does not give back what you used of today's or this month's limits.",
  deleteConfirm: 'Delete permanently',
  deleteKeep: 'Keep subject',
  deleting: 'Deleting...',
  deleteFailed: 'The subject was not deleted. You can try again.',
};
for (const [k, v] of Object.entries(WANT)) check(`en ${k}`, en?.dashboard?.subjectSettings?.[k] === v);
for (const k of Object.keys(WANT)) check(`ar ${k} is set (docs/copy/ARABIC_STRINGS_app_v18.md; verify-arabic-copy asserts the value)`, typeof ar?.dashboard?.subjectSettings?.[k] === 'string' && ar.dashboard.subjectSettings[k].length > 0);

console.log('');
console.log(`${pass} passed, ${failures.length} failed, ${pass + failures.length} total`);
if (failures.length) {
  console.log('FAILURES:');
  for (const f of failures) console.log(`  - ${f}`);
  process.exit(1);
}
