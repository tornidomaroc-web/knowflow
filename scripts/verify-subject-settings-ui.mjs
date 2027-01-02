/**
 * Executable proof for big item 6, subject settings PR 2 of 2: the sheet that
 * renames a subject and picks its icon, the one write behind it, the tiles
 * that draw a chosen icon, and the creation form's blank name.
 * Plain node, no database, no app running, no network.
 *
 *   1. THE RULE. validateSubjectSettings (src/lib/subject-settings.ts) refuses
 *      an unknown icon key (and 'book', which is null, and a non-string), a
 *      blank name (empty, spaces, a tab and a no-break space), and a name of
 *      61 characters; it accepts 60, counts characters as Postgres does (code
 *      points: 60 emoji pass, 61 do not), trims, and keeps null.
 *   2. THE WRITE. saveSubjectSettings, against a recording fake client: a
 *      refused value never reaches the client; an accepted one is ONE call,
 *      from('knowledge_bases').update({ name, icon }) with exactly those two
 *      keys, .eq('id', <subject>), .select('id, name, icon'), .single(); an
 *      error, no row back, or a throw is `failed`; the row comes back as the
 *      key or null.
 *   3. NULL IS THE BOOK. <SubjectGlyph icon={null} index={i}/> is byte-equal
 *      to <ClayBook index={i}/> for i = 0..5, and at 22 px to the Ask header's
 *      <ClayBook width={22} height={22}/>; 'book', '' and an unknown key draw
 *      the book too; subjectTint(null, i) is (i % 3) + 1; a chosen key draws
 *      its own glyph (data-kf-subject-glyph) on SUBJECT_ICON_TINT's tint.
 *   4. EVERY TILE GOES THROUGH IT. The home, the subjects list and the Ask
 *      header draw SubjectGlyph on subjectTint (none draws ClayBook itself);
 *      Ask keeps `kf-tile` for null; the subject header's tile is the
 *      settings control at every width (no `hidden sm:block`, no spark book).
 *   5. THE READS. The home reads 'id, name, icon'; the list, Ask and the
 *      subject page read '*'; Ask passes kbIcon; the list passes kb.icon.
 *   6. THE SHEET, rendered for real (SubjectSettingsControl, demo states):
 *      named dialog; the name field (maxLength 60, 16 px below md, labelled);
 *      one fieldset with a legend and 12 radios of one name, book first then
 *      the keys in order, each named by its approved name in en and ar;
 *      exactly one checked; the caption is the checked one's name; Save and
 *      Cancel; "empty" shows the approved sentence and aria-invalid; "saving"
 *      shows the saving label, aria-busy and no `disabled`; "failed" shows
 *      the failed line as an alert; the header button is named "Subject
 *      settings". The sheet asks the shared Sheet for `portal`, which draws
 *      it under <body> and holds the page still (design-c check 38 opens it
 *      from the page).
 *   7. THE STRINGS. dashboard.subjectSettings has the 22 keys in en and ar,
 *      the twelve icon names exactly book + SUBJECT_ICON_KEYS.
 *   8. THE CREATION FORM (item 5): it trims the name, refuses a blank one
 *      with dashboard.subjectSettings.nameEmpty before any request, sends the
 *      trimmed name, never shows the database's message for 23514, and
 *      turns the browser's own bubble off (noValidate).
 *
 * Usage:
 *   node --experimental-strip-types scripts/verify-subject-settings-ui.mjs
 */
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, resolve as resolvePath } from 'node:path';
import { readFileSync, existsSync } from 'node:fs';
import { installTsxHooks } from './lib/tsx-hooks.mjs';

const ROOT = resolvePath(dirname(fileURLToPath(import.meta.url)), '..');
installTsxHooks(ROOT, {
  // The sheet's save is never pressed here; the client is never called.
  '@/lib/supabase/client': 'export function createClient(){ throw new Error("no client in this proof"); }',
});
const React = (await import('react')).default;
const { renderToStaticMarkup } = await import('react-dom/server');
const read = (p) => (existsSync(resolvePath(ROOT, p)) ? readFileSync(resolvePath(ROOT, p), 'utf8') : '');

let pass = 0;
const failures = [];
function check(name, ok, detail = '') {
  if (ok) pass += 1;
  else failures.push(`${name}${detail ? `\n      ${detail}` : ''}`);
  console.log(`  ${ok ? 'OK  ' : 'FAIL'}  ${name}${!ok && detail ? `\n        ${detail}` : ''}`);
}
async function load(p) {
  if (!existsSync(resolvePath(ROOT, p))) return null;
  try {
    return await import(pathToFileURL(resolvePath(ROOT, p)).href);
  } catch (e) {
    console.log(`  (could not load ${p}: ${String(e).slice(0, 160)})`);
    return null;
  }
}

const KEYS = ['science', 'maths', 'physics', 'chemistry', 'languages', 'literature', 'social', 'islamic', 'philosophy', 'economics', 'computing'];
const helper = await load('src/lib/subject-settings.ts');
const keysMod = await load('src/lib/subject-icons.ts');
const glyphMod = await load('src/components/clay/SubjectGlyph.tsx');
const clay = await load('src/components/clay/ClayIcons.tsx');
const sheetMod = await load('src/components/materials/SubjectSettings.tsx');
const en = (await load('src/lib/i18n/locales/en.ts'))?.en;
const ar = (await load('src/lib/i18n/locales/ar.ts'))?.ar;

// --- 1. the rule --------------------------------------------------------------------------
console.log('1. the rule:');
const v = helper?.validateSubjectSettings ?? (() => ({ ok: null }));
const refused = (input, reason) => {
  const r = v(input);
  return r.ok === false && r.reason === reason;
};
check('an unknown icon key is refused', refused({ name: 'Maths', icon: 'astronomy' }, 'icon'));
check("'book' is refused (the book is null, never a stored key)", refused({ name: 'Maths', icon: 'book' }, 'icon'));
check('a non-string icon is refused', refused({ name: 'Maths', icon: 3 }, 'icon') && refused({ name: 'Maths', icon: undefined }, 'icon'));
check('a key in another case is refused', refused({ name: 'Maths', icon: 'Maths' }, 'icon'));
check('an empty name is refused as nameEmpty', refused({ name: '', icon: null }, 'nameEmpty'));
check('a name of spaces is refused as nameEmpty', refused({ name: '     ', icon: null }, 'nameEmpty'));
check('a name of a tab, a newline and a no-break space is refused', refused({ name: '\t\n ', icon: 'maths' }, 'nameEmpty'));
check('a non-string name is refused', refused({ name: null, icon: null }, 'nameEmpty'));
check('61 characters are refused as nameLong', refused({ name: 'a'.repeat(61), icon: null }, 'nameLong'));
const ok60 = v({ name: 'a'.repeat(60), icon: null });
check('60 characters are accepted', ok60.ok === true && ok60.value?.name.length === 60);
const okEmoji = v({ name: '\u{1F4D8}'.repeat(60), icon: 'science' });
check('60 emoji (120 UTF-16 units) are accepted: code points, as char_length counts', okEmoji.ok === true);
check('61 emoji are refused', refused({ name: '\u{1F4D8}'.repeat(61), icon: null }, 'nameLong'));
const trimmed = v({ name: '   Physics 2  ', icon: 'physics' });
check('the name is trimmed and the key kept', trimmed.ok === true && trimmed.value?.name === 'Physics 2' && trimmed.value?.icon === 'physics');
const padded = v({ name: '  ' + 'b'.repeat(60) + '  ', icon: null });
check('64 typed with 60 after trim are accepted (the bound is on the stored name)', padded.ok === true && padded.value?.name.length === 60);
const okNull = v({ name: 'History', icon: null });
check('null (the book) is accepted and stays null', okNull.ok === true && okNull.value?.icon === null);
check('every key is accepted', KEYS.every((k) => v({ name: 'x', icon: k }).ok === true));

// --- 2. the write -------------------------------------------------------------------------
console.log('');
console.log('2. the write:');
function fakeClient(result) {
  const calls = [];
  const chain = {
    update(row) { calls.push(['update', row]); return chain; },
    eq(c, val) { calls.push(['eq', c, val]); return chain; },
    select(cols) { calls.push(['select', cols]); return chain; },
    async single() {
      calls.push(['single']);
      if (result === 'throw') throw new Error('network');
      return result;
    },
  };
  return { calls, from(t) { calls.push(['from', t]); return chain; } };
}
const save = helper?.saveSubjectSettings;
const SID = '11111111-2222-4333-8444-555555555555';
if (save) {
  for (const [label, input, reason] of [
    ['an unknown key', { name: 'x', icon: 'astronomy' }, 'icon'],
    ['a blank name', { name: '   ', icon: null }, 'nameEmpty'],
    ['61 characters', { name: 'c'.repeat(61), icon: null }, 'nameLong'],
  ]) {
    const c = fakeClient({ data: { id: SID, name: 'x', icon: null }, error: null });
    const r = await save(c, SID, input);
    check(`${label} never reaches the client and comes back as ${reason}`, c.calls.length === 0 && r.ok === false && r.reason === reason, JSON.stringify(c.calls));
  }
  const c = fakeClient({ data: { id: SID, name: 'Physics', icon: 'physics' }, error: null });
  const r = await save(c, SID, { name: ' Physics ', icon: 'physics' });
  const upd = c.calls.find((x) => x[0] === 'update')?.[1];
  check('an accepted value is one update of knowledge_bases', JSON.stringify(c.calls.map((x) => x[0])) === '["from","update","eq","select","single"]' && c.calls[0][1] === 'knowledge_bases', JSON.stringify(c.calls));
  check('the update carries exactly { name, icon }, the name trimmed', upd && JSON.stringify(Object.keys(upd).sort()) === '["icon","name"]' && upd.name === 'Physics' && upd.icon === 'physics', JSON.stringify(upd));
  check('it is scoped to the one subject id', JSON.stringify(c.calls[2]) === JSON.stringify(['eq', 'id', SID]));
  check("it reads the row back ('id, name, icon')", c.calls[3][1] === 'id, name, icon');
  check('success returns the row', r.ok === true && r.row?.name === 'Physics' && r.row?.icon === 'physics');
  const cNull = fakeClient({ data: { id: SID, name: 'Hist', icon: null }, error: null });
  const rNull = await save(cNull, SID, { name: 'Hist', icon: null });
  check('null is written as null (the book)', cNull.calls[1][1].icon === null && rNull.ok === true && rNull.row?.icon === null);
  const rErr = await save(fakeClient({ data: null, error: { code: '42501', message: 'permission denied' } }), SID, { name: 'x', icon: null });
  check('a database error is `failed`', rErr.ok === false && rErr.reason === 'failed');
  const rNone = await save(fakeClient({ data: null, error: null }), SID, { name: 'x', icon: null });
  check('no row back (another student, or deleted) is `failed`, not a silent success', rNone.ok === false && rNone.reason === 'failed');
  const rThrow = await save(fakeClient('throw'), SID, { name: 'x', icon: null });
  check('a thrown network error is `failed`', rThrow.ok === false && rThrow.reason === 'failed');
  const rOdd = await save(fakeClient({ data: { id: SID, name: 'x', icon: 'astronomy' }, error: null }), SID, { name: 'x', icon: 'science' });
  check('a row back with an unknown icon reads as null', rOdd.ok === true && rOdd.row?.icon === null);
} else {
  check('saveSubjectSettings exists in src/lib/subject-settings.ts', false);
}

// --- 3. null is the book ------------------------------------------------------------------
console.log('');
console.log('3. null is the book:');
const h = React.createElement;
const html = (el) => renderToStaticMarkup(el);
if (glyphMod && clay) {
  const { SubjectGlyph, subjectTint } = glyphMod;
  const allBook = [0, 1, 2, 3, 4, 5].every((i) => html(h(SubjectGlyph, { icon: null, index: i })) === html(h(clay.ClayBook, { index: i })));
  check('<SubjectGlyph icon={null} index={i}/> is byte-equal to <ClayBook index={i}/>, i = 0..5', allBook);
  check('at 22 px it is byte-equal to the Ask header\'s <ClayBook width={22} height={22}/>',
    html(h(SubjectGlyph, { icon: null, width: 22, height: 22 })) === html(h(clay.ClayBook, { width: 22, height: 22 })));
  check("'book', '' and an unknown key draw the book", ['book', '', 'astronomy', 7].every((x) => html(h(SubjectGlyph, { icon: x, index: 1 })) === html(h(clay.ClayBook, { index: 1 }))));
  check('subjectTint(null, i) is (i % 3) + 1, the position tint', [0, 1, 2, 3, 4, 5, 6].every((i) => subjectTint(null, i) === (i % 3) + 1));
  const T = keysMod?.SUBJECT_ICON_TINT ?? {};
  check('a chosen key keeps its fixed tint at every position', KEYS.every((k) => [0, 1, 2, 5].every((i) => subjectTint(k, i) === T[k])));
  check('a chosen key draws its own glyph, marked data-kf-subject-glyph', KEYS.every((k) => {
    const m = html(h(SubjectGlyph, { icon: k, index: 0 }));
    return m.includes(`data-kf-subject-glyph="${k}"`) && m !== html(h(clay.ClayBook, { index: 0 }));
  }));
} else {
  check('src/components/clay/SubjectGlyph.tsx exports SubjectGlyph and subjectTint', false);
}

// --- 4. every tile goes through it --------------------------------------------------------
console.log('');
console.log('4. every tile goes through SubjectGlyph:');
const home = read('src/components/dashboard/StudentHome.tsx');
const list = read('src/components/dashboard/SubjectsList.tsx');
const chat = read('src/components/agent/ChatBox.tsx');
const header = read('src/components/materials/SubjectHeader.tsx');
const sheetSrc = read('src/components/materials/SubjectSettings.tsx');
check('the home tile: kf-tint-${subjectTint(s.icon, i)} + <SubjectGlyph icon={s.icon} index={i} />',
  /kf-tint-\$\{subjectTint\(s\.icon, i\)\}/.test(home) && /<SubjectGlyph icon=\{s\.icon\} index=\{i\} \/>/.test(home) && !/<ClayBook\b/.test(home));
check('the list tile: kf-tint-${subjectTint(s.icon, index)} + <SubjectGlyph icon={s.icon} index={index} />',
  /kf-tint-\$\{subjectTint\(s\.icon, index\)\}/.test(list) && /<SubjectGlyph icon=\{s\.icon\} index=\{index\} \/>/.test(list) && !/<ClayBook\b/.test(list));
check("the Ask header: SubjectGlyph at 22 px, 'kf-tile' kept for null",
  /<SubjectGlyph icon=\{kbIcon\} width=\{22\} height=\{22\} \/>/.test(chat) && /subjectIconKey\(kbIcon\) \? `kf-tint-\$\{subjectTint\(kbIcon, 0\)\}` : 'kf-tile'/.test(chat) && !/<ClayBook\b/.test(chat));
check('the subject header shows its tile at every width (no spark book, no hidden sm:block)',
  /\{icon\}/.test(header) && !/ClaySparkBook/.test(header) && !/hidden shrink-0 sm:block/.test(header));
check('the settings control is the tile: SubjectGlyph on subjectTint, 52 px, named by labels.open',
  /aria-label=\{labels\.open\}/.test(sheetSrc) && /kf-tint-\$\{subjectTint\(key, 0\)\}/.test(sheetSrc) && /h-\[3\.25rem\] w-\[3\.25rem\]/.test(sheetSrc));

// --- 5. the reads -------------------------------------------------------------------------
console.log('');
console.log('5. the reads:');
const homePage = read('src/app/[locale]/dashboard/(home)/page.tsx');
check("the home reads 'id, name, icon', newest first", /from\('knowledge_bases'\)\.select\('id, name, icon', \{ count: 'exact' \}\)\.order\('created_at', \{ ascending: false \}\)\.limit\(6\)/.test(homePage));
check('buildHomeProgress carries the icon', /icon: s\.icon \?\? null/.test(read('src/lib/home-props.ts')));
check("the list reads '*' and passes kb.icon", /from\('knowledge_bases'\)\.select\('\*'\)/.test(read('src/app/[locale]/dashboard/knowledge/(list)/page.tsx')) && /icon: kb\.icon,/.test(read('src/app/[locale]/dashboard/knowledge/(list)/page.tsx')));
check("Ask reads '*' and passes kbIcon", /from\('knowledge_bases'\)\.select\('\*'\)/.test(read('src/app/[locale]/dashboard/agent/page.tsx')) && /kbIcon=\{selectedKb\.icon\}/.test(read('src/components/agent/KBSelector.tsx')));
const subjectPage = read('src/app/[locale]/dashboard/knowledge/[id]/page.tsx');
check("the subject page reads '*' and hands the icon and the student's save to the control",
  /\.select\('\*'\)/.test(subjectPage) && /<SubjectSettingsControl/.test(subjectPage) && /icon=\{kb\.icon\}/.test(subjectPage) && /onSaved=\{\(row\) => setKb/.test(subjectPage));
check('no new route and no service role in the change', !/service_role|SUPABASE_SERVICE/.test(sheetSrc + read('src/lib/subject-settings.ts')) && !existsSync(resolvePath(ROOT, 'src/app/api/subject-settings')));

// --- 6. the sheet, rendered ---------------------------------------------------------------
console.log('');
console.log('6. the sheet, rendered:');
if (sheetMod && en && ar) {
  const { SubjectSettingsControl, SUBJECT_ICON_TILES } = sheetMod;
  check('the grid is the book (null) then the eleven keys in order', JSON.stringify(SUBJECT_ICON_TILES) === JSON.stringify([null, ...KEYS]));
  for (const [lang, dict] of [['en', en], ['ar', ar]]) {
    const L = dict.dashboard.subjectSettings;
    const render = (demo, icon = null) => html(h(SubjectSettingsControl, { subjectId: SID, name: 'Microeconomics', icon, labels: L, demo }));
    const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const open = render('open');
    const radios = [...open.matchAll(/<input type="radio"[^>]*>/g)].map((m) => m[0]);
    check(`${lang}: the dialog is named by the title`, open.includes(`role="dialog"`) && open.includes(`aria-label="${esc(L.title)}"`));
    check(`${lang}: the header button is named "${L.open}"`, open.includes(`aria-label="${esc(L.open)}"`) && /<button type="button" data-kf-subject-settings="book" aria-haspopup="dialog"/.test(open));
    check(`${lang}: the name field: labelled, maxLength 60, 16 px below md, the hint`,
      /<input[^>]*maxLength="60"[^>]*data-kf-subject-name=""/.test(open) && /<input[^>]*class="[^"]*text-base md:text-sm/.test(open) && open.includes(esc(L.nameLabel)) && open.includes(esc(L.nameHint)));
    check(`${lang}: one fieldset with the icon legend`, (open.match(/<fieldset/g) || []).length === 1 && open.includes(`<legend class="text-sm font-medium text-foreground">${esc(L.iconLabel)}</legend>`));
    check(`${lang}: 12 radios of one name`, radios.length === 12 && radios.every((r) => r.includes('name="subject-icon"')));
    const tileOrder = [...open.matchAll(/data-kf-icon-tile="([a-z]+)"/g)].map((m) => m[1]);
    check(`${lang}: the tiles in order, book first`, JSON.stringify(tileOrder) === JSON.stringify(['book', ...KEYS]));
    const named = ['book', ...KEYS].every((k) => {
      const tile = open.split(`data-kf-icon-tile="${k}"`)[1]?.split('</label>')[0] ?? '';
      return tile.includes(`<span class="sr-only">${esc(L.icons[k])}</span>`);
    });
    check(`${lang}: each radio is named by its approved icon name`, named);
    check(`${lang}: exactly one checked, the book for a subject with none`, radios.filter((r) => /checked=""/.test(r)).length === 1 && /checked="" value="book"/.test(open), radios.slice(0, 2).join(' '));
    check(`${lang}: the caption is the checked one's name`, open.includes(`data-kf-icon-caption="" aria-hidden="true" class="mt-2 text-sm font-medium text-foreground">${esc(L.icons.book)}</p>`));
    check(`${lang}: Save and Cancel`, open.includes(`>${esc(L.save)}</button>`) && open.includes(`>${esc(L.cancel)}</button>`));
    const chosen = render('open', 'physics');
    check(`${lang}: a subject with an icon opens with that tile checked`, /checked="" value="physics"/.test(chosen) && ([...chosen.matchAll(/ checked=""/g)].length === 1) && /data-kf-subject-settings="physics"/.test(chosen));
    const selected = render('selected');
    check(`${lang}: "selected": another tile checked, the gold edge and the check coin on it only`,
      /data-kf-icon-tile="economics" data-kf-checked=""/.test(selected) && (selected.match(/data-kf-checked=""/g) || []).length === 1 &&
      /data-kf-icon-tile="economics" data-kf-checked="" class="[^"]*border-accent/.test(selected));
    const empty = render('empty');
    check(`${lang}: "empty": the approved sentence under the field, aria-invalid, described by it`,
      empty.includes(`data-kf-subject-name-error="" class="text-sm font-medium text-danger">${esc(L.nameEmpty)}</p>`) && /aria-invalid="true"/.test(empty) && !empty.includes(esc(L.nameHint)));
    const saving = render('saving');
    check(`${lang}: "saving": the saving label, aria-busy, never disabled`,
      saving.includes(`>${esc(L.saving)}</button>`) && /data-kf-subject-save="" aria-disabled="true" aria-busy="true"/.test(saving) && !/data-kf-subject-save=""[^>]*disabled=""/.test(saving));
    const failed = render('failed');
    check(`${lang}: "failed": the failed line as an alert, the values kept`, failed.includes(`role="alert" data-kf-subject-failed=""`) && failed.includes(esc(L.failed)) && /value="Microeconomics"/.test(failed));
  }
} else {
  check('src/components/materials/SubjectSettings.tsx renders (SubjectSettingsControl)', false);
}
// The sheet is drawn under <body>, never inside the header card (the card's entrance leaves it a
// transform, which `position: fixed` is measured from: on a phone the sheet sat inside the card,
// its top cut off). design-c check 38 opens it from the page; this pins the two lines it rests on.
{
  const sheetSrc = read('src/components/ui/Sheet.tsx');
  const control = read('src/components/materials/SubjectSettings.tsx');
  const tag = control.match(/<Sheet\b[\s\S]*?\r?\n {6}>/)?.[0] ?? '';
  check('the settings sheet asks the shared Sheet for `portal`', /^\s+portal$/m.test(tag), tag.slice(0, 200));
  check('a `portal` Sheet is drawn under <body> once in the browser', /const inBody = portal && onClient;/.test(sheetSrc) && /return inBody \? createPortal\(sheet, document\.body\) : sheet;/.test(sheetSrc));
  check('a `portal` Sheet holds the page still while open and gives the old value back', /if \(!open \|\| !portal\) return;[\s\S]{0,160}root\.style\.overflow = 'hidden';[\s\S]{0,80}root\.style\.overflow = was;/.test(sheetSrc));
  check('`portal` is off unless asked (the other sheets are as they were)', /portal = false,/.test(sheetSrc));
}

// --- 7. the strings -----------------------------------------------------------------------
console.log('');
console.log('7. the strings:');
// Item 6b PR 2 added the delete button and its confirm view's eight (app v18), before the icons.
const TOP = ['open', 'title', 'nameLabel', 'nameHint', 'nameEmpty', 'iconLabel', 'save', 'saving', 'cancel', 'failed', 'deleteOpen', 'deleteTitle', 'deleteWarning', 'deleteKept', 'deleteConfirm', 'deleteKeep', 'deleting', 'deleteFailed', 'icons'];
for (const [lang, dict] of [['en', en], ['ar', ar]]) {
  const S = dict?.dashboard?.subjectSettings;
  check(`${lang}: dashboard.subjectSettings has its 18 strings and the icons`, !!S && JSON.stringify(Object.keys(S)) === JSON.stringify(TOP) && TOP.slice(0, -1).every((k) => typeof S[k] === 'string' && S[k].length > 0));
  check(`${lang}: the twelve icon names are book + the keys`, !!S && JSON.stringify(Object.keys(S.icons)) === JSON.stringify(['book', ...KEYS]) && Object.values(S.icons).every((x) => typeof x === 'string' && x.length > 0));
}

// --- 8. the creation form -----------------------------------------------------------------
console.log('');
console.log('8. the creation form (item 5):');
const form = read('src/app/[locale]/dashboard/knowledge/new/page.tsx');
const beforeRequest = form.split("await supabase.auth.getUser()")[0] ?? '';
check('it trims the name before anything is sent', /const trimmedName = trimSubjectName\(name\);/.test(beforeRequest) && /if \(!trimmedName\) \{\s*setNameEmpty\(true\);/.test(beforeRequest));
check('it inserts the trimmed name', /name: trimmedName,/.test(form) && !/^\s*name,\s*$/m.test(form));
check('a blank name shows dashboard.subjectSettings.nameEmpty under the field', /\{t\.dashboard\.subjectSettings\.nameEmpty\}/.test(form) && /aria-invalid=\{nameEmpty \|\| undefined\}/.test(form));
check("23514 (the name CHECK) is the sentence, never the database's message", /const failure = subjectInsertFailure\(insertError\);\n\s*if \(failure === 'name'\) \{/.test(form.replace(/\r\n/g, '\n')) && /if \(code === '23514'\) return 'name'/.test(readFileSync(resolvePath(ROOT, 'src/lib/subject-create.ts'), 'utf8')));
check("the browser's own bubble is off (noValidate), so the sentence shows for an empty field too", /<form onSubmit=\{handleSubmit\} noValidate/.test(form));
check('the field still stops at SUBJECT_NAME_MAX', /maxLength=\{SUBJECT_NAME_MAX\}/.test(form));

console.log('');
const total = pass + failures.length;
console.log(`${pass} passed, ${failures.length} failed, ${total} total`);
if (failures.length) {
  console.log('');
  console.log('FAILURES:');
  for (const f of failures) console.log('  - ' + f);
  process.exit(1);
}
