/**
 * Executable proof for big item 6b, PR 2 of 2: the "Delete subject" button in
 * the subject settings sheet and its confirm view. The server half (DELETE
 * /api/subjects/[id]) is PR 1, proven by verify-subject-delete.mjs.
 * Plain node, no database, no app running, no network.
 *
 *   1. THE REQUEST (src/lib/subject-delete-client.ts), against a recording
 *      fake fetch and a recording fake router: ONE call, DELETE, to
 *      /api/subjects/{id}, no body; 200 and 404 are `gone` and go home with
 *      router.replace('/{locale}/dashboard') THEN router.refresh(); 401 is
 *      `signin` and goes to router.replace('/{locale}/login') (no refresh,
 *      no retry); 400, 500 and a thrown network error are `failed` and touch
 *      the router not at all. THE FALLBACK (the owner's decision on #370,
 *      2026-12-05): after `gone` or `signin` one 3 s timer; with a router
 *      that navigates it does nothing, with a planted router that never
 *      navigates it calls window.location.assign exactly once, to the same
 *      href.
 *   2. PLANTED. The same judge run on wrong clients (two requests; 500
 *      taken as gone; the wrong URL; refresh without replace; 401 treated as
 *      failed; no fallback; a fallback that fires though the page left).
 *      Each must be caught, or the proof fails: the judge is not blind.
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
 *   7. THE WARNING'S LAST SENTENCE: keepLastSentence glues the warning's
 *      whole last sentence (en 4 words, ar 5), found by script after the last
 *      sentence stop, the strings unchanged; with no stop, the last three
 *      words; a539370's three-word glue and no glue are both caught. A last
 *      sentence of more than six words falls back to the last three words;
 *      a stop followed by closing quotes or brackets then a space is a stop;
 *      9298eb8's helper is planted on both and caught.
 *   8. "ASK PAGE" AND THE LONE PARTICLES (the owner's iPhone, 393 pt, on
 *      9298eb8): the list's fourth entry is cut from ar.ts by script; the
 *      warning's page name is one unbreakable run in ar and en, its last
 *      sentence still glued; no breakable space follows a one- or two-letter
 *      word in the warning or the kept line; 9298eb8's warning and kept line
 *      are planted and caught.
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
async function judge(run, { navigates = true } = {}) {
  const wrong = [];
  const cases = [
    { answer: 200, want: 'gone' },
    { answer: 404, want: 'gone' },
    { answer: 400, want: 'failed' },
    { answer: 401, want: 'signin' },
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
    // The page: where it is; a working router moves it, a dead one (navigates: false) never does.
    let at = `/ar/dashboard/knowledge/${SID}`;
    const timers = [];
    const assigns = [];
    const page = { here: () => at, assign: (href) => assigns.push(href), later: (fn, ms) => timers.push({ fn, ms }) };
    const router = { replace: (href) => { nav.push(`replace ${href}`); if (navigates) at = href.split('?')[0]; }, refresh: () => nav.push('refresh') };
    let out;
    try { out = await run(SID, 'ar', router, send, page); } catch (e) { wrong.push(`${c.answer}: threw ${e}`); continue; }
    const delays = timers.map((t) => t.ms);
    // 3 s later.
    for (const t of timers.splice(0)) t.fn();
    if (calls.length !== 1) wrong.push(`${c.answer}: ${calls.length} request(s), want 1`);
    if (calls[0] && calls[0].url !== `/api/subjects/${SID}`) wrong.push(`${c.answer}: the request went to ${calls[0].url}`);
    if (calls[0] && calls[0].method !== 'DELETE') wrong.push(`${c.answer}: method ${calls[0].method}`);
    if (calls[0] && calls[0].body !== undefined) wrong.push(`${c.answer}: a body was sent`);
    if (out !== c.want) wrong.push(`${c.answer}: outcome ${out}, want ${c.want}`);
    const href = c.want === 'gone' ? '/ar/dashboard' : c.want === 'signin' ? '/ar/login' : null;
    const wantNav = c.want === 'gone' ? ['replace /ar/dashboard', 'refresh'] : c.want === 'signin' ? ['replace /ar/login'] : [];
    if (JSON.stringify(nav) !== JSON.stringify(wantNav)) wrong.push(`${c.answer}: router ${JSON.stringify(nav)}, want ${JSON.stringify(wantNav)}`);
    const wantAssign = href && !navigates ? [href] : [];
    if (JSON.stringify(assigns) !== JSON.stringify(wantAssign)) wrong.push(`${c.answer}: window.location.assign ${JSON.stringify(assigns)}, want ${JSON.stringify(wantAssign)} (router ${navigates ? 'navigates' : 'never navigates'})`);
    const wantDelays = href ? [3000] : [];
    if (JSON.stringify(delays) !== JSON.stringify(wantDelays)) wrong.push(`${c.answer}: timers ${JSON.stringify(delays)}, want ${JSON.stringify(wantDelays)}`);
  }
  return wrong;
}

console.log('1. the request (src/lib/subject-delete-client.ts):');
if (client) {
  const runReal = (id, locale, router, send, page) => client.deleteSubjectAndGoHome(id, locale, router, send, page);
  const real = await judge(runReal);
  check('one DELETE to /api/subjects/{id}; 200/404 go home (replace then refresh); 401 to login (replace); 400/500/network fail and stay; a working router: one 3 s timer, no assign', real.length === 0, real.join('; '));
  const dead = await judge(runReal, { navigates: false });
  check('a planted router that never navigates: exactly one window.location.assign, to /ar/dashboard (200, 404) or /ar/login (401); none on failure', dead.length === 0, dead.join('; '));
  check('the login is /{locale}/login; the fallback waits 3000 ms', client.subjectDeleteLogin('en') === '/en/login' && client.SUBJECT_DELETE_FALLBACK_MS === 3000);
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
    'two requests': async (id, locale, router, send, page) => { await send(`/api/subjects/${id}`, { method: 'DELETE' }); return client.deleteSubjectAndGoHome(id, locale, router, send, page); },
    '500 taken as gone': async (id, locale, router, send) => {
      const r = await send(`/api/subjects/${id}`, { method: 'DELETE' });
      if (r.status === 200 || r.status === 404 || r.status === 500) { router.replace(`/${locale}/dashboard`); router.refresh(); return 'gone'; }
      return 'failed';
    },
    'wrong URL': async (id, locale, router, send, page) => client.deleteSubjectAndGoHome(id, locale, router, (url, init) => send(url.replace('/api/subjects/', '/api/knowledge/'), init), page),
    'refresh without replace': async (id, locale, router, send, page) => client.deleteSubjectAndGoHome(id, locale, { replace: () => {}, refresh: router.refresh }, send, page),
    '401 treated as failed': async (id, locale, router, send, page) => client.deleteSubjectAndGoHome(id, locale, router, async (url, init) => { const r = await send(url, init); return r.status === 401 ? { status: 400 } : r; }, page),
    'no fallback (never navigates)': [async (id, locale, router, send, page) => client.deleteSubjectAndGoHome(id, locale, router, send, { ...page, later: () => {} }), { navigates: false }],
    'a fallback that fires though the page left': async (id, locale, router, send, page) => client.deleteSubjectAndGoHome(id, locale, router, send, { ...page, here: () => `/ar/dashboard/knowledge/${id}` }),
  };
  for (const [name, plant] of Object.entries(plants)) {
    const [run, opts] = Array.isArray(plant) ? plant : [plant, {}];
    const w = await judge(run, opts);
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
    check(`${lang}: the warning (keepSubjectDeleteWarning) and the kept line (keepSubjectDeleteKept)`, conf.includes(`>${esc(keepMod.keepSubjectDeleteWarning(L.deleteWarning))}</p>`) && conf.includes(`>${esc(keepMod.keepSubjectDeleteKept(L.deleteKept))}</p>`));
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
check('the press goes through useSingleFlight and stops once the subject is gone (or the session ended)', /const confirm = once\(async \(\) => \{\s*if \(demo \|\| gone\.current\) return;/.test(src) && /if \(outcome === 'gone' \|\| outcome === 'signin'\) \{\s*gone\.current = true;/.test(src));
check('the warning goes through keepSubjectDeleteWarning', /data-kf-subject-delete-warning=""[^>]*>\{keepSubjectDeleteWarning\(labels\.deleteWarning\)\}<\/p>/.test(src));
check('the kept line goes through keepSubjectDeleteKept', /data-kf-subject-delete-kept=""[^>]*>\{keepSubjectDeleteKept\(labels\.deleteKept\)\}<\/p>/.test(src));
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
  // The page name: the last two words before the Arabic warning's first sentence stop, cut here by
  // script (never typed), and the English "Ask conversations", which the English warning holds.
  const firstStop = S.deleteWarning.search(/[.!?\u061F]/);
  const askAr = S.deleteWarning.slice(0, firstStop).split(/ +/).slice(-2).join(' ');
  check('KEEP_TOGETHER_SUBJECT_DELETE is ar.ts deleteConfirm, deleteKeep, deleteOpen, then the warning page name (ar, en)', JSON.stringify(list) === JSON.stringify([S.deleteConfirm, S.deleteKeep, S.deleteOpen, askAr, 'Ask conversations']));
  check('the English warning holds "Ask conversations"', en.dashboard.subjectSettings.deleteWarning.includes('Ask conversations'));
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

// --- 7. the warning's last sentence ------------------------------------------------------------
console.log('');
console.log("7. the warning's last sentence (keepLastSentence):");
if (keepMod && en && ar) {
  const NB = '\u00A0';
  // The judge's own reading of the rule (not the helper's code): the last sentence is what follows the
  // last ". " (or "! ", "? ", the Arabic question mark and a space); every space in it is a no-break
  // space, every other space plain. With no such stop, the last three words.
  // Closing quotes or brackets may sit between the stop and the space; a last sentence of more than
  // six words is not glued whole (the last three words instead).
  const three = (text) => {
    const w = text.split(/ +/);
    return w.length <= 3 ? w.join(NB) : `${w.slice(0, -3).join(' ')} ${w.slice(-3).join(NB)}`;
  };
  const expect = (text) => {
    const parts = text.split(/(?<=[.!?\u061F]["'\u2019\u201D\u00BB\u00AB)\]}]*)\s+/);
    if (parts.length < 2) return three(text);
    const last = parts.pop();
    if (last.split(/ +/).length > 6) return three(text);
    return `${text.slice(0, text.length - last.length)}${last.split(/ +/).join(NB)}`;
  };
  const words = { en: 4, ar: 5 };
  for (const [lang, dict] of [['en', en], ['ar', ar]]) {
    const W = dict.dashboard.subjectSettings.deleteWarning;
    const out = keepMod.keepLastSentence(W);
    const n = (out.match(/\u00A0/g) || []).length;
    check(`${lang}: the whole last sentence glued (${words[lang]} words, ${words[lang] - 1} no-break spaces), the rest unchanged`, out === expect(W) && n === words[lang] - 1 && out.replace(/\u00A0/g, ' ') === W, `${n} no-break space(s)`);
    check(`${lang}: the sentence was found by script (lastSentenceStart > 0)`, keepMod.lastSentenceStart(W) > 0);
    check(`${lang}: the approved string has no no-break space (the glue is render-time only)`, !W.includes(NB));
    // Planted: the three-word glue of a539370 must not pass for the sentence glue.
    check(`${lang}: planted (a539370's last-three-words glue) is caught`, keepMod.keepLastWords(W) !== expect(W));
    check(`${lang}: planted (no glue) is caught`, W !== expect(W));
  }
  // Objection 9: a last sentence of more than six words falls back to the last three words.
  const long = 'First part. one two three four five six seven';
  const six = 'First part. one two three four five six';
  check('a last sentence of 7 words: the last three words only', keepMod.keepLastSentence(long) === `First part. one two three four five${NB}six${NB}seven` && keepMod.keepLastSentence(long) === expect(long));
  check('a last sentence of 6 words: glued whole', keepMod.keepLastSentence(six) === `First part. one${NB}two${NB}three${NB}four${NB}five${NB}six` && keepMod.keepLastSentence(six) === expect(six));
  // Objection 10: a stop followed by closing quotes or brackets, then a space, is a sentence stop.
  // Five-word last sentences: the three-word fallback and the whole-sentence glue differ there.
  const quoted = [`He said "done." Then it ended at last.`, `He said 'done.' Then it ended at last.`, `It ended (twice.) Then it ended at last.`, `He said \u201Cdone.\u201D Then it ended at last.`, `He said \u00ABdone.\u00BB Then it ended at last.`, `A b\u061F\u00BB Then it ended at last.`];
  for (const q of quoted) check(`closing mark after the stop: ${JSON.stringify(q.slice(0, 18))}... starts the last sentence at "Then"`, keepMod.lastSentenceStart(q) === q.indexOf('Then') && keepMod.keepLastSentence(q) === expect(q));
  // Planted: 9298eb8's helper (no cap, no closing marks) must be caught by the same judge.
  const old = (text) => {
    for (let i = text.length - 2; i >= 0; i--) if (/[.!?\u061F]/.test(text[i]) && /\s/.test(text[i + 1])) { let j = i + 1; while (j < text.length && /\s/.test(text[j])) j++; return text.slice(0, j) + text.slice(j).replace(/ +/g, NB); }
    return keepMod.keepLastWords(text);
  };
  check('planted: 9298eb8 keepLastSentence on a 7-word last sentence is caught', old(long) !== expect(long));
  check('planted: 9298eb8 keepLastSentence after a closing quote is caught', old(quoted[0]) !== expect(quoted[0]));
  check('planted: a judge-blind twin (closing marks ignored) differs on every quoted case', quoted.every((q) => old(q) !== expect(q)));
  // No sentence stop: the last three words.
  const one = 'one two three four five';
  check('no sentence stop: falls back to the last three words', keepMod.keepLastSentence(one) === `one two three${NB}four${NB}five` && keepMod.keepLastSentence(one) === expect(one));
  check('a stop without a space after it (a decimal, "e.g.x") is not a sentence end', keepMod.lastSentenceStart('Pi is 3.14 today') === -1);
  check('the Arabic question mark ends a sentence', keepMod.lastSentenceStart('a b\u061F c d.') === 5);
  check('keepLastWords still keeps a short text whole and leaves single words alone', keepMod.keepLastWords('a b') === `a${NB}b` && keepMod.keepLastWords('one') === 'one');
}

// --- 8. the page name and the lone particles (the owner's iPhone, 393 pt, on 9298eb8) ---------
console.log('');
console.log('8. "Ask page" kept whole and no line ending on a lone particle (keepSubjectDeleteWarning, keepSubjectDeleteKept):');
if (keepMod && en && ar) {
  const NB = '\u00A0';
  const list = [...keepMod.KEEP_TOGETHER_SUBJECT_DELETE];
  // The judge's reading: a lone particle is a word of one or two letters (marks not counted) with no
  // punctuation after it; the space after it must be a no-break space, every phrase's inner space too,
  // and the last sentence's spaces too (section 7).
  const lone = (w) => !/\p{P}$/u.test(w) && (w.match(/\p{L}/gu) || []).length >= 1 && (w.match(/\p{L}/gu) || []).length <= 2;
  const breaksAfterParticle = (out) => out.split(' ').slice(0, -1).some((seg) => lone(seg.split(NB).pop()));
  const phraseBreakable = (out) => list.some((p) => out.includes(p));
  for (const [lang, dict] of [['en', en], ['ar', ar]]) {
    const L = dict.dashboard.subjectSettings;
    const W = keepMod.keepSubjectDeleteWarning(L.deleteWarning);
    const K = keepMod.keepSubjectDeleteKept(L.deleteKept);
    check(`${lang}: the warning page name is one unbreakable run`, !phraseBreakable(W) && list.slice(3).some((p) => W.includes(p.replace(/ /g, NB))));
    check(`${lang}: the warning's last sentence is still glued whole (both rules hold at once)`, (() => { const at = keepMod.lastSentenceStart(L.deleteWarning); return at > 0 && !W.slice(W.length - (L.deleteWarning.length - at)).includes(' '); })());
    check(`${lang}: no breakable space after a lone particle in the warning or the kept line`, !breaksAfterParticle(W) && !breaksAfterParticle(K));
    check(`${lang}: only spaces change (the strings are the approved ones)`, W.replace(/\u00A0/g, ' ') === L.deleteWarning && K.replace(/\u00A0/g, ' ') === L.deleteKept);
    // Planted: 9298eb8's warning (keepLastSentence alone) and its plain kept line must both be caught.
    check(`${lang}: planted (9298eb8's warning) is caught: the page name breakable`, phraseBreakable(keepMod.keepLastSentence(L.deleteWarning)));
    check(`${lang}: planted (9298eb8's warning) is caught: a breakable space after a particle`, breaksAfterParticle(keepMod.keepLastSentence(L.deleteWarning)));
    check(`${lang}: planted (9298eb8's kept line, plain) is caught`, breaksAfterParticle(L.deleteKept));
  }
  check('a word ending in punctuation is not a lone particle ("is." and a two-letter word before the Arabic comma)', !keepMod.isLoneParticle('is.') && !keepMod.isLoneParticle('ab\u060C') && keepMod.isLoneParticle('in') && keepMod.isLoneParticle('\u0641\u064A'));
  check('marks are not letters (a two-letter word with a shadda and a tanween is still two letters)', keepMod.isLoneParticle('\u0623\u064A\u0651\u064B'));
  check('glueShortWords chains: "in it are" becomes one run', keepMod.glueShortWords('everything in it are deleted') === `everything in${NB}it${NB}are deleted`);
  check('glueShortWords leaves a short last word alone (nothing follows it)', keepMod.glueShortWords('the end is') === 'the end is');
  check('planted: a twin that ignores punctuation would glue "is." and is caught', keepMod.glueShortWords('stays as it is. Deleting') === `stays as${NB}it${NB}is. Deleting`);
}

// --- 9. no lookbehind in keep-together.ts (PR #371, fix 3) -------------------------------------
// WKWebView and Safari parse a regex lookbehind only from iOS 16.4; the app runs from iOS 15.0
// (IPHONEOS_DEPLOYMENT_TARGET 15.0). A lookbehind literal is a SyntaxError for the whole chunk, and
// keep-together.ts sits in the dashboard layout's chunk (AiConsentProvider). The guard reads the file.
console.log('');
console.log('9. keep-together.ts holds no regex lookbehind, and glueShortWords is the same function without one:');
{
  const LB = ['(?', '<='].join('');
  const NLB = ['(?', '<!'].join('');
  const hasLookbehind = (s) => s.includes(LB) || s.includes(NLB);
  const kt = read('src/lib/keep-together.ts');
  check('src/lib/keep-together.ts contains no "(?<=" and no "(?<!"', kt.length > 0 && !hasLookbehind(kt), 'a lookbehind is a SyntaxError on iOS 15.0 to 16.3');
  // Planted: 5be06fd's line, and a negative twin, must each be caught.
  const LINE_5BE06FD = `  return text.replace(/${LB}^|\\s)(\\S+) +(?=\\S)/gu, (m, word: string) => (isLoneParticle(word) ? \`\${word}\\u00A0\` : m));`;
  check('planted: 5be06fd\'s glueShortWords line is caught', hasLookbehind(kt + '\n' + LINE_5BE06FD));
  check('planted: a negative lookbehind is caught', hasLookbehind(kt + `\nconst X = /${NLB}a)b/;`));
  if (keepMod && en && ar) {
    const NB = '\u00A0';
    // 5be06fd's glueShortWords, rebuilt here (node parses a lookbehind) as the reference.
    const OLD = new RegExp(`${LB}^|\\s)(\\S+) +(?=\\S)`, 'gu');
    const oldGlue = (t) => t.replace(OLD, (m, word) => (keepMod.isLoneParticle(word) ? `${word}${NB}` : m));
    const oldWarning = (t) => oldGlue(keepMod.keepLastSentence(keepMod.keepTogetherSubjectDelete(t)));
    const fixed = [
      'everything in it are deleted', 'the end is', 'stays as it is. Deleting', '', ' ', 'a', 'a b', ' a b ', 'a  b',
      `a${NB}b c`, 'a\tb c', 'a\nb c', 'in it', 'x y z', 'ab cd ef', '\u0641\u064A \u0647\u0630\u0627', '\u0623\u064A\u0651\u064B \u0645\u0646',
      'ab\u060C cd', 'is. it', '1 2 3', '\u{1D400}\u{1D401} x',
    ];
    const real = [];
    for (const dict of [en, ar]) {
      const L = dict.dashboard.subjectSettings;
      real.push(L.deleteWarning, L.deleteKept, keepMod.keepLastSentence(keepMod.keepTogetherSubjectDelete(L.deleteWarning)));
    }
    const diffFixed = [...fixed, ...real].filter((t) => keepMod.glueShortWords(t) !== oldGlue(t));
    check(`glueShortWords equals 5be06fd's on ${fixed.length} fixed texts and the ${real.length} real ar and en ones`, diffFixed.length === 0, diffFixed.map((t) => JSON.stringify(t)).join('; '));
    const diffPipe = [en, ar].flatMap((d) => [d.dashboard.subjectSettings.deleteWarning]).filter((t) => keepMod.keepSubjectDeleteWarning(t) !== oldWarning(t));
    check('keepSubjectDeleteWarning (ar, en) equals 5be06fd\'s byte for byte', diffPipe.length === 0);
    // Generated texts: a fixed seed, short words, marks, punctuation, plain and no-break spaces, tabs, newlines.
    const PIECES = ['a', 'ab', 'abc', 'is.', 'in', '\u0641\u064A', '\u0623\u064A\u0651\u064B', '\u0645\u0646', '\u0627\u0644\u0645\u0627\u062F\u0629', 'ab\u060C', '7', '\u{1D400}', ' ', ' ', ' ', '  ', NB, '\t', '\n', '.', '?'];
    let seed = 371;
    const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    let diffGen = 0, firstGen = '';
    for (let n = 0; n < 20000; n++) {
      let t = '';
      const len = 1 + Math.floor(rnd() * 14);
      for (let k = 0; k < len; k++) t += PIECES[Math.floor(rnd() * PIECES.length)];
      if (keepMod.glueShortWords(t) !== oldGlue(t)) { diffGen++; if (!firstGen) firstGen = JSON.stringify(t); }
    }
    check('glueShortWords equals 5be06fd\'s on 20000 generated texts (seed 371)', diffGen === 0, `${diffGen} differ, first ${firstGen}`);
    // Planted: the capture-group rewrite ((^|\s) consumed) loses the chain, since the previous match
    // already took the space before the next word; the same comparison must catch it.
    const naive = (t) => t.replace(/(^|\s)(\S+) +(?=\S)/gu, (m, b, word) => (keepMod.isLoneParticle(word) ? `${b}${word}${NB}` : m));
    check('planted: a capture-group twin that consumes the leading space is caught on the real texts', [...fixed, ...real].some((t) => naive(t) !== oldGlue(t)));
  } else {
    check('keep-together and the dictionaries load (section 9)', false);
  }
}

console.log('');
console.log(`${pass} passed, ${failures.length} failed, ${pass + failures.length} total`);
if (failures.length) {
  console.log('FAILURES:');
  for (const f of failures) console.log(`  - ${f}`);
  process.exit(1);
}
