/**
 * THE PRACTICE TEST FROM SAVED QUESTIONS, in design-c.
 *
 * WHAT IS DRAWN (preview/practice), ar and en, light and dark, none held to
 * main, which has no such screen: choosing with one file and with several, the
 * test, the result, at 390 (app), 360 (web) and 1280; and, at 390 and 360, the
 * day full with questions saved and with none, a deleted file at grading, a
 * test opened again after a reload, and a check pressed with no connection.
 * The card itself, on preview/subject?practice=entry, at the same three sizes.
 * Every state is reached through the real controls; the three routes are
 * answered in the page.
 *
 * CHECK 77 (practiceCheck, AFTER):
 *   the root's state; one title; no plan named and no "free" in either
 *   language, and no purchase element, inside the screen; no rating reading;
 *   choosing: every file one row, 44 px or more, a thin one that cannot be
 *   chosen; the lengths only when there is more than one; the "counts toward"
 *   line exactly when a quiz must be made;
 *   the test: five questions, each with its language, direction and file name;
 *   no right or wrong mark and no right answer anywhere before grading; the
 *   answered count; and what the device keeps holds no question and no option;
 *   the result: the score, the marks, one score per file, the line for wrong
 *   answers, and nothing left on the device; the deleted file's line exactly
 *   when a file was deleted.
 * practicePlant() then forces, after the shot: a plan's name written on the
 * screen ("plan"), a right mark before grading ("early"), a question written to
 * the device ("device"), the deleted file's line taken away ("gone"), the uses
 * line taken away ("uses"), a rating reading ("reading"), the subject page's card
 * taken away ("entry"). Each must be flagged.
 */
import { A360 } from './android360.mjs';
import { QUIZ } from './pr4.mjs';

export const PRACTICE_KINDS = ['plan', 'early', 'device', 'gone', 'uses', 'reading', 'entry'];

const FILE = (n) => `7d3f0c1a-2b4e-4c6d-8e9f-00000000000${n}`;
const ITEM = (n) => `7d3f0c1a-2b4e-4c6d-8e9f-0000000001${String(n).padStart(2, '0')}`;
// Three questions of the page's language from the first file, two of the other
// language from the second (a quiz made while the app was in that language).
const NAMES = { ar: 'ملاحظات المحاضرة 5.docx', en: 'Lecture-5-notes.docx' };
const OTHER = 'Organic chemistry, unit 3.pdf';
const itemsOf = (locale) => {
  const other = locale === 'ar' ? 'en' : 'ar';
  const it = (n, [question, options], lang, f, filename) => ({ id: ITEM(n), question, options, lang, document_id: FILE(f), filename });
  const [a, b] = [QUIZ[locale], QUIZ[other]];
  return [it(1, a[0], locale, 1, NAMES[locale]), it(2, b[1], other, 2, OTHER), it(3, a[1], locale, 1, NAMES[locale]), it(4, b[2], other, 2, OTHER), it(5, a[2], locale, 1, NAMES[locale])];
};
const RIGHT = [0, 2, 2, 1, 1];
const PICKS = [0, 1, null, 1, 1]; // right, wrong, blank, right, right

const VIEWS = {
  entry: { path: 'preview/subject', q: { practice: 'entry' }, state: 'entry', desk: true },
  one: { q: { view: 'one' }, state: 'choose', desk: true },
  several: { q: {}, state: 'choose', desk: true },
  taking: { q: {}, state: 'taking', desk: true },
  result: { q: {}, state: 'result', desk: true },
  dayfull: { q: {}, state: 'taking' },
  'dayfull-none': { q: { view: 'one' }, state: 'choose' },
  gone: { q: {}, state: 'result' },
  resumed: { q: {}, state: 'taking' },
  offline: { q: {}, state: 'taking' },
};

export function practiceScreens(add, { APP, SAFARI, DESK, DESKTOP }) {
  for (const [view, v] of Object.entries(VIEWS)) {
    const P = v.path ?? 'preview/practice';
    const o = { practice: { view }, same: false };
    add(`practice-${view}-app`, P, { platform: 'native', ...v.q }, APP, o);
    add(`practice-${view}-web-360`, P, { platform: 'web', ...v.q }, SAFARI, { view: A360, ...o });
    if (v.desk) add(`practice-${view}-desk`, P, { platform: 'web', ...v.q }, DESK, { view: DESKTOP, targets: false, ...o });
  }
}

export function practiceMock(job, r) {
  const path = new URL(r.url()).pathname;
  const { view } = job.s.practice;
  const json = (status, body) => { r.respond({ status, contentType: 'application/json', body: JSON.stringify(body) }); return true; };
  // The route's own web sentence, which names a plan: the screen must not repeat it.
  if (path === '/api/quiz/generate') return json(429, { error: "You've used all 5 of your quizzes for today. Pro has higher limits.", code: 'daily-limit' });
  if (path === '/api/practice/questions') {
    const body = JSON.parse(r.postData() || '{}');
    const all = itemsOf(job.locale);
    if (body.item_ids) return json(200, { items: all.filter((x) => body.item_ids.includes(x.id)), started_at: '2026-12-31T10:00:00.000Z' });
    return json(200, { items: all, files: body.document_ids, started_at: '2026-12-31T10:00:00.000Z' });
  }
  if (path === '/api/practice/submit') {
    if (view === 'offline') { r.abort('internetdisconnected'); return true; }
    const { answers } = JSON.parse(r.postData() || '{}');
    const results = answers
      .map((a, i) => ({ item_id: a.item_id, selected_index: a.selected_index, is_correct: a.selected_index === RIGHT[i], ...(a.selected_index === null ? {} : { correct_index: RIGHT[i] }) }))
      .filter((_, i) => view !== 'gone' || itemsOf(job.locale)[i].document_id === FILE(1));
    return json(200, { score: results.filter((x) => x.is_correct).length, total: results.length, results });
  }
  return false;
}

/** To the view, through the real controls. */
export async function practiceAct(tab, job, pin) {
  const { view } = job.s.practice;
  if (view === 'entry') return { act: view };
  const state = (s) => tab.waitForFunction((x) => document.querySelector(`[data-kf-practice="${x}"]`), { timeout: 10000 }, s);
  const press = (what) => tab.evaluate((x) => document.querySelector(`[data-kf-practice-act="${x}"]`).click(), what);
  await state('choose');
  // Hydrated: the root has React's own handle on it.
  await tab.waitForFunction(() => Object.keys(document.querySelector('[data-kf-practice]')).some((k) => k.startsWith('__react')), { timeout: 10000 });
  if (view === 'one') return { act: view };
  if (view === 'dayfull-none') {
    await press('start');
    await tab.waitForSelector('[data-kf-practice-error]', { timeout: 10000 });
    return { act: view };
  }
  if (view === 'several' || view === 'dayfull') {
    await tab.evaluate(() => document.querySelector('[data-kf-practice-pick="off"] input').click());
    await tab.waitForFunction(() => document.querySelectorAll('[data-kf-practice-lengths] input').length === 3, { timeout: 10000 });
    if (view === 'several') return { act: view };
  }
  await press('start');
  await state('taking');
  if (view === 'dayfull') return { act: view };
  const picks = view === 'taking' ? [0, 1] : PICKS;
  for (const [i, p] of picks.entries()) if (p !== null) await tab.evaluate((a, b) => document.querySelectorAll('[data-kf-practice] ol > li')[a].querySelectorAll('input')[b].click(), i, p);
  await tab.waitForFunction((n) => document.querySelectorAll('[data-kf-practice] [data-kf-choice="picked"]').length === n, { timeout: 10000 }, picks.filter((p) => p !== null).length);
  if (view === 'taking') return { act: view };
  if (view === 'resumed') {
    await tab.reload({ waitUntil: 'networkidle0', timeout: 90000 });
    await pin(); // the reload took the static fonts away
    await state('taking');
    await tab.waitForFunction(() => document.querySelectorAll('[data-kf-practice] [data-kf-choice="picked"]').length === 4, { timeout: 10000 });
    return { act: view };
  }
  await press('submit');
  if (view === 'offline') await tab.waitForSelector('[data-kf-practice-error]', { timeout: 10000 });
  else await state('result');
  return { act: view };
}

export function practiceExpect(job) {
  const { view } = job.s.practice;
  const n = view === 'gone' ? 3 : 5;
  return {
    view,
    state: VIEWS[view].state,
    questions: ['taking', 'result'].includes(VIEWS[view].state) ? n : 0,
    picked: { taking: 2, dayfull: 0, resumed: 4, offline: 4 }[view] ?? null,
    score: view === 'result' ? '3 / 5' : view === 'gone' ? '2 / 3' : null,
    byFile: view === 'result' ? 2 : 0,
    comeBack: view === 'result',
    gone: view === 'gone',
    error: ['dayfull', 'dayfull-none', 'offline'].includes(view),
    files: view === 'one' || view === 'dayfull-none' ? 1 : 4,
    lengths: view === 'several' ? 3 : 0,
    uses: ['one', 'several', 'dayfull-none'].includes(view),
    texts: itemsOf(job.locale).flatMap((x) => [x.question, ...x.options]),
  };
}

/** CHECK 77, in the page. Self-contained (passed to evaluate as source). */
export function practiceCheck(expect) {
  const f = [];
  const bad = (s) => f.push(`check 77: ${s}`);
  if (expect.state === 'entry') {
    const cards = [...document.querySelectorAll('[data-kf-practice-entry]')];
    const link = cards[0]?.querySelector('a');
    if (cards.length !== 1 || !link) return { finding: `check 77: ${cards.length} practice card(s) on the subject page, want 1 with its link`, measured: {} };
    const [r, d] = [link.getBoundingClientRect(), document.querySelector('[data-kf-dropzone], input[type="file"]')];
    if (r.height < 44) bad(`the card's link is ${r.height} px tall`);
    if (!/\/practice/.test(link.getAttribute('href'))) bad(`the card leads to ${link.getAttribute('href')}`);
    if (d && !(cards[0].compareDocumentPosition(d) & Node.DOCUMENT_POSITION_FOLLOWING)) bad('the card is not above the upload');
    if (/\b(pro|free|premium|plan)\b|الاحترافي|مجان|باقة/i.test(link.innerText)) bad('the card names a plan');
    return { finding: f.length ? f.join('; ') : null, measured: { height: r.height } };
  }
  const root = document.querySelector('[data-kf-practice]');
  if (!root) return { finding: 'check 77: no practice test on the screen', measured: {} };
  const m = { state: root.getAttribute('data-kf-practice') };
  const all = (s) => [...root.querySelectorAll(s)];
  // A file's name starts where its line below starts, whatever language it is in.
  for (const n of all('[data-kf-practice-pick] [data-filename]')) {
    const [a, b] = [n.getBoundingClientRect(), n.closest('label').querySelector('input ~ span:last-child').getBoundingClientRect()];
    if (Math.abs(getComputedStyle(root).direction === 'rtl' ? a.right - b.right : a.left - b.left) > 1) bad(`the file name "${n.textContent}" is not at the start of its row`);
  }
  if (m.state !== expect.state) bad(`the root reads ${m.state}, want ${expect.state}`);
  if (all('h1').length !== 1 || !root.querySelector('h1').textContent.trim()) bad('want one title');
  // The app's own words (a student's file name or question may say anything).
  const own = root.cloneNode(true);
  for (const e of own.querySelectorAll('[data-kf-generated], [data-filename]')) e.remove();
  // Joined with spaces: textContent glues a button's word to the next line's.
  const words = [];
  for (const w = document.createTreeWalker(own, NodeFilter.SHOW_TEXT); w.nextNode(); ) words.push(w.currentNode.data);
  const plan = words.join(' ').match(/\b(pro|free|premium|plan|upgrade)\b|الاحترافي|مجان|باقة/i);
  if (plan) bad(`the screen says "${plan[0]}": no plan is named here`);
  if (root.querySelector('[data-kf-iap]') || root.querySelector('a[href*="/pro"], a[href*="/pricing"]')) bad('a purchase element or a way to one');
  if (document.querySelector('[data-kf-review]')) bad('a data-kf-review (the rating trigger)');
  const kept = Object.keys(localStorage).filter((k) => k.startsWith('kf-practice:')).map((k) => localStorage.getItem(k));
  m.kept = kept.length;
  for (const text of expect.texts) if (kept.some((k) => k.includes(JSON.stringify(text).slice(1, -1)))) { bad(`the device keeps a question or an option: "${text.slice(0, 30)}"`); break; }
  m.error = all('[data-kf-practice-error]').length;
  if (m.error !== (expect.error ? 1 : 0)) bad(`${m.error} refusal line(s), want ${expect.error ? 1 : 0}`);
  m.gone = all('[data-kf-practice-gone]').length;
  if (m.gone !== (expect.gone ? 1 : 0)) bad(`${m.gone} deleted-file line(s), want ${expect.gone ? 1 : 0}`);
  if (expect.state === 'choose') {
    const rows = all('[data-kf-practice-pick]');
    if (rows.length !== expect.files) bad(`${rows.length} files, want ${expect.files}`);
    for (const r of rows) if (r.getBoundingClientRect().height < 44) bad(`a file row is ${r.getBoundingClientRect().height} px tall`);
    for (const r of rows) if ((r.getAttribute('data-kf-practice-pick') === 'thin') !== r.querySelector('input').disabled) bad('a file with too little text can be chosen, or another cannot');
    const lengths = all('[data-kf-practice-lengths] label');
    if (lengths.length !== expect.lengths) bad(`${lengths.length} lengths, want ${expect.lengths}`);
    for (const l of lengths) if (l.getBoundingClientRect().height < 44) bad('a length is under 44 px');
    m.uses = all('[data-kf-practice-uses]').length;
    if (m.uses !== (expect.uses ? 1 : 0)) bad(`${m.uses} "counts toward today" line(s), want ${expect.uses ? 1 : 0}`);
  } else {
    const items = all('ol > li');
    if (items.length !== expect.questions) bad(`${items.length} questions, want ${expect.questions}`);
    for (const li of items) {
      const l = li.getAttribute('lang');
      if (!['ar', 'en'].includes(l) || getComputedStyle(li).direction !== (l === 'ar' ? 'rtl' : 'ltr')) bad(`a question with lang ${l} and direction ${getComputedStyle(li).direction}`);
      if (!li.querySelector('[data-kf-practice-file] [data-filename]')) bad('a question without its file name');
    }
    const marks = all('[data-kf-choice="right"], [data-kf-choice="wrong"]').length;
    if (expect.state === 'taking') {
      if (marks) bad('a right or wrong mark before grading');
      const picked = all('[data-kf-choice="picked"]').length;
      if (picked !== expect.picked) bad(`${picked} picked, want ${expect.picked}`);
      const n = (root.querySelector('[data-kf-practice-progress]')?.textContent.match(/\d+/g) || []).join('/');
      if (n !== `${expect.picked}/${expect.questions}`) bad(`the count reads ${n}, want ${expect.picked}/${expect.questions}`);
      const blank = (root.querySelector('[data-kf-practice-blank]')?.textContent.match(/\d+/g) || []).join();
      if (blank !== String(expect.questions - expect.picked)) bad(`the blank line reads ${blank}`);
      if (kept.length !== 1) bad(`${kept.length} tests on the device, want 1`);
    } else {
      if (!marks) bad('a result with no mark');
      if (!root.querySelector('[data-kf-quiz-score]')?.textContent.includes(expect.score)) bad(`the score reads "${root.querySelector('[data-kf-quiz-score]')?.textContent}", want ${expect.score}`);
      if (all('[data-kf-practice-byfile] li').length !== expect.byFile) bad(`${all('[data-kf-practice-byfile] li').length} file scores, want ${expect.byFile}`);
      if (!!root.querySelector('[data-kf-practice-comeback]') !== expect.comeBack) bad('the line for wrong answers is there without one, or missing');
      if (kept.length) bad('a finished test is still on the device');
    }
  }
  return { finding: f.length ? f.join('; ') : null, measured: m };
}

/** Check 77's forced cases, after the shot, on AFTER. Self-contained; needs window.practiceCheck. */
export function practicePlant(expect) {
  const out = [];
  const run = (kind, apply, undo) => {
    apply();
    try { out.push({ kind, caught: !!window.practiceCheck(expect).finding }); } finally { undo(); }
  };
  const card = document.querySelector('[data-kf-practice-entry]');
  if (expect.state === 'entry') {
    if (card) { const at = document.createComment(''); run('entry', () => card.replaceWith(at), () => at.replaceWith(card)); }
    return out;
  }
  const root = document.querySelector('[data-kf-practice]');
  if (!root) return out;
  const said = document.createElement('p');
  said.textContent = document.documentElement.lang === 'ar' ? 'الباقة الاحترافية تتيح حدودًا أعلى.' : 'Pro has higher limits.';
  run('plan', () => root.appendChild(said), () => said.remove());
  run('reading', () => root.setAttribute('data-kf-review', 'storage'), () => root.removeAttribute('data-kf-review'));
  const key = 'kf-practice:planted';
  run('device', () => localStorage.setItem(key, JSON.stringify({ q: expect.texts[0] })), () => localStorage.removeItem(key));
  if (expect.state === 'taking') {
    const c = root.querySelector('[data-kf-choice]');
    const was = c.getAttribute('data-kf-choice');
    run('early', () => c.setAttribute('data-kf-choice', 'right'), () => c.setAttribute('data-kf-choice', was));
  }
  for (const [kind, sel] of [['gone', '[data-kf-practice-gone]'], ['uses', '[data-kf-practice-uses]']]) {
    const e = root.querySelector(sel);
    if (e) { const at = document.createComment(''); run(kind, () => e.replaceWith(at), () => at.replaceWith(e)); }
  }
  return out;
}
