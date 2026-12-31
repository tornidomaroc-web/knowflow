'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { buttonVariants } from '@/components/ui';
import { cn } from '@/lib/utils';
import { type Locale, useTranslation } from '@/lib/i18n';
import { readRefusalCode } from '@/lib/limit-messages';
import { ACCOUNT_DAY_REFUSAL, accountDayMessage, FREE_CEILING_REFUSAL, freeCeilingMessage } from '@/lib/free-ceiling';
import { AI_ALLOWANCE_REFUSAL } from '@/lib/ai-allowance';
import { useAiConsent } from '@/components/ai-consent/AiConsentProvider';
import { useSingleFlight } from '@/lib/use-single-flight';
import { FileName } from '@/components/ui/FileName';
import { ClayChoiceEmpty, ClayChoicePicked, ClayChoiceRight } from '@/components/clay/ClayIcons';
import { QuizItems, type GradedResultView } from '@/components/quiz/QuizItems';
import { firstQuizzes, FIRST_QUIZ, lengthsFor, type PracticeFile, type PracticeItem } from '@/lib/practice/plan';
import { clearDraft, readDraft, writeDraft } from '@/lib/practice/draft';

/**
 * THE PRACTICE TEST, from questions already saved: choose files, choose a
 * length, answer, see the result (`/[locale]/dashboard/practice/<subject>`).
 *
 * REGISTER #29. This component reads no table. The questions come without
 * their key from /api/practice/questions; the key arrives in the answer of
 * /api/practice/submit, for the questions the student attempted.
 *
 * A CHOSEN FILE WITH NO QUIZ gets its first one from /api/quiz/generate, the
 * route the subject page uses, with everything that route checks: the
 * permission sheet, the day's quizzes, the ceilings. Only as many as the
 * length needs, and never more than the line above Start says. What was made
 * is kept if a later one fails, and a test starts whenever there is a question.
 *
 * NO PLAN IS NAMED HERE, on any platform (the owner, 2026-12-31). The routes'
 * own sentences name one on the web ("Pro has higher limits."), so a refusal is
 * read by its code and said in the dictionary's words; no offer is drawn.
 *
 * NO RATING TRIGGER, as on the review of past mistakes.
 */
type Phase = 'opening' | 'choose' | 'starting' | 'taking' | 'submitting' | 'result';

const fill = (text: string, values: Record<string, number>) => text.replace(/\{(\w+)\}/g, (_, k) => String(values[k]));
const post = (url: string, body: unknown) =>
  fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

export function PracticeTest({ files: given, subjectId, userId, locale }: { files: PracticeFile[]; subjectId: string; userId: string; locale: Locale }) {
  const t = useTranslation(locale);
  const p = t.dashboard.practice;
  const q = t.dashboard.quiz;
  const { ensure: ensureAiConsent } = useAiConsent();

  const [phase, setPhase] = useState<Phase>('choose');
  const [files, setFiles] = useState(given);
  // One file is chosen already; with several, those that cost nothing.
  const [chosen, setChosen] = useState<string[]>(() => {
    const can = given.filter((f) => !f.thin);
    return (can.length === 1 ? can : can.filter((f) => f.saved > 0)).map((f) => f.id);
  });
  const [length, setLength] = useState<number | null>(null);
  const [items, setItems] = useState<PracticeItem[]>([]);
  const [picks, setPicks] = useState<Record<string, number>>({});
  const [used, setUsed] = useState<string[]>([]);
  const [started, setStarted] = useState('');
  const [results, setResults] = useState<GradedResultView[]>([]);
  const [error, setError] = useState<string | null>(null);
  // Why a first quiz was not made, over a test that started without it.
  const [note, setNote] = useState<string | null>(null);
  // Questions of a deleted file left this test.
  const [gone, setGone] = useState(false);
  // An unfinished test that could not be opened (offline): it is still on the device.
  const [held, setHeld] = useState(false);

  const picked = files.filter((f) => !f.thin && chosen.includes(f.id));
  const lengths = lengthsFor(picked);
  const count = length !== null && lengths.includes(length) ? length : lengths[lengths.length - 1] ?? FIRST_QUIZ;
  const toMake = firstQuizzes(picked, count);

  // Nothing goes on after the student has left: no further quiz is made, and
  // no test is written to the device.
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => { here.current = false; };
  }, []);

  // A new view starts at its top: Start and Check my answers are at the bottom of a long page.
  const title = useRef<HTMLHeadingElement>(null);
  const top = () => requestAnimationFrame(() => {
    window.scrollTo(0, 0);
    title.current?.focus({ preventScroll: true });
  });

  // A refusal is drawn beside the button that was pressed, clear of the tab bar.
  const alert = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (error) alert.current?.scrollIntoView({ block: 'center' });
  }, [error, phase]);

  const routeError = (status: number) =>
    status === 400 ? q.errors.badRequest : status === 401 ? q.errors.session : q.errors.temporary;

  const makeError = (status: number, code: string | null): string => {
    if (code === 'quiz-declined') return q.errors.declined;
    if (code === 'daily-limit') return q.errors.limit;
    if (code === FREE_CEILING_REFUSAL) return freeCeilingMessage(locale, 'native'); // the app's line, on the web too: it names no plan
    if (code === ACCOUNT_DAY_REFUSAL) return accountDayMessage(locale);
    if (code === AI_ALLOWANCE_REFUSAL) return t.dashboard.aiAllowance.used;
    if (status === 401) return q.errors.session;
    if (status === 403) return t.dashboard.aiConsent.declined;
    if (status === 404) return q.errors.notFound;
    if (status === 409) return q.errors.processing;
    if (status === 422) return p.thin;
    return q.errors.temporary;
  };

  const once = useSingleFlight();

  /** Opens a test on these questions and writes it to the device. */
  const open = (next: { items: PracticeItem[]; files: string[]; count: number; used: string[]; started: string; picks?: Record<string, number> }) => {
    const ids = next.items.map((it) => it.id);
    const kept: Record<string, number> = {};
    for (const it of next.items) {
      const pick = next.picks?.[it.id];
      if (pick !== undefined && pick < it.options.length) kept[it.id] = pick;
    }
    setItems(next.items);
    setChosen(next.files);
    setLength(next.count);
    setUsed(next.used);
    setStarted(next.started);
    setPicks(kept);
    setResults([]);
    setHeld(false);
    setPhase('taking');
    writeDraft(userId, subjectId, { files: next.files, count: next.count, used: next.used, ids, picks: kept, started: next.started });
    top();
  };

  /** The files that are no longer there leave the list. */
  const dropFiles = (left: (f: PracticeFile) => boolean) => setFiles((prev) => prev.filter(left));

  // THE TEST LEFT OPEN opens by itself, where it was.
  const resume = once(async () => {
    const draft = readDraft(userId, subjectId);
    if (!draft) { setHeld(false); setPhase('choose'); return; }
    setPhase('opening');
    setError(null);
    try {
      const res = await post('/api/practice/questions', { item_ids: draft.ids });
      if (!here.current) return;
      if (!res.ok) {
        // 400: what the device kept is not a test. Anything else can pass.
        if (res.status === 400) clearDraft(userId, subjectId);
        setHeld(res.status !== 400);
        setError(routeError(res.status));
        setPhase('choose');
        return;
      }
      const data = (await res.json()) as { items: PracticeItem[] };
      const lost = data.items.length < draft.ids.length;
      setGone(lost);
      if (data.items.length === 0) {
        clearDraft(userId, subjectId);
        setHeld(false);
        setPhase('choose');
        return;
      }
      open({ ...draft, items: data.items });
    } catch {
      if (!here.current) return;
      setHeld(true);
      setError(q.errors.connection);
      setPhase('choose');
    }
  });

  // Before the first paint of a visit, so the file list does not flash first.
  useLayoutEffect(() => {
    if (readDraft(userId, subjectId)) void resume();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** A new test from saved questions. `line`: what a first quiz that failed said. */
  const begin = async (from: PracticeFile[], want: number, already: string[], line: string | null) => {
    const ids = from.map((f) => f.id);
    const res = await post('/api/practice/questions', { document_ids: ids, count: want, skip: already, locale });
    if (!here.current) return;
    if (!res.ok) {
      setError(routeError(res.status));
      return setPhase(already.length ? 'result' : 'choose');
    }
    const data = (await res.json()) as { items: PracticeItem[]; files: string[]; started_at: string };
    const left = ids.filter((id) => data.files.includes(id));
    if (left.length < ids.length) dropFiles((f) => !ids.includes(f.id) || left.includes(f.id));
    if (data.items.length === 0) {
      setError(line ?? (left.length < ids.length ? q.errors.notFound : q.errors.temporary));
      setItems([]);
      setResults([]);
      setUsed([]);
      return setPhase('choose');
    }
    setGone(from.some((f) => f.saved > 0 && !left.includes(f.id)));
    setNote(line);
    open({ items: data.items, files: left, count: want, used: already, started: data.started_at });
  };

  const start = once(async () => {
    if (phase !== 'choose' || picked.length === 0) return;
    setPhase('starting');
    setError(null);
    setGone(false);
    let line: string | null = null;
    let now = picked;
    try {
      // The permission sheet, only when a quiz must be made. Saved questions need none.
      if (toMake.length > 0 && !(await ensureAiConsent(null, { trigger: 'quiz' }))) line = t.dashboard.aiConsent.declined;
      // The sheet outlives this screen: a yes given after leaving makes nothing.
      else if (!here.current) return;
      else {
        for (const file of toMake) {
          const res = await post('/api/quiz/generate', { document_id: file.id, locale }).catch(() => null);
          if (!here.current) return;
          if (res?.ok) {
            const made: number = (await res.json()).items?.length ?? 0;
            if (made === 0) line = q.errors.incomplete;
            const add = (f: PracticeFile) => (f.id === file.id ? { ...f, saved: made } : f);
            now = now.map(add);
            setFiles((prev) => prev.map(add));
            continue;
          }
          line = res ? makeError(res.status, await readRefusalCode(res)) : q.errors.connection;
          // These say something about this file alone; the next one may still work.
          if (res && [404, 409, 422, 502].includes(res.status)) {
            if (res.status === 404) {
              dropFiles((f) => f.id !== file.id);
              now = now.filter((f) => f.id !== file.id);
            }
            continue;
          }
          break;
        }
      }
      if (now.some((f) => f.saved > 0)) return await begin(now, count, [], line);
      setError(line ?? q.errors.incomplete);
      setPhase('choose');
    } catch {
      if (!here.current) return;
      setError(q.errors.connection);
      setPhase('choose');
    }
  });

  const choose = (itemId: string, option: number) => {
    if (phase !== 'taking') return;
    const next = { ...picks, [itemId]: option };
    setPicks(next);
    writeDraft(userId, subjectId, { files: chosen, count, used, ids: items.map((it) => it.id), picks: next, started });
  };

  const submit = once(async () => {
    if (phase !== 'taking') return;
    setPhase('submitting');
    setError(null);
    try {
      // Every shown question is sent, a blank one as null, never a made-up pick.
      const answers = items.map((it) => ({ item_id: it.id, selected_index: picks[it.id] ?? null }));
      const res = await post('/api/practice/submit', { answers, started_at: started });
      if (!res.ok) {
        setError(routeError(res.status));
        return setPhase('taking');
      }
      const data = (await res.json()) as { results: GradedResultView[] };
      const graded = new Set(data.results.map((r) => r.item_id));
      const left = items.filter((it) => graded.has(it.id));
      clearDraft(userId, subjectId);
      if (!here.current) return;
      if (left.length < items.length) {
        const lost = new Set(items.filter((it) => !graded.has(it.id)).map((it) => it.document_id));
        dropFiles((f) => !lost.has(f.id));
        setChosen((prev) => prev.filter((id) => !lost.has(id)));
        setGone(true);
      }
      setItems(left);
      setResults(data.results);
      setNote(null);
      setPhase(left.length === 0 ? 'choose' : 'result');
      top();
    } catch {
      setError(q.errors.connection);
      setPhase('taking');
    }
  });

  // The questions this sitting has used, and whether the chosen files hold more.
  const usedNow = [...used, ...items.map((it) => it.id)];
  const more = picked.reduce((n, f) => n + f.saved, 0) > usedNow.length;
  const another = once(async () => {
    if (phase !== 'result') return;
    setPhase('starting');
    setError(null);
    setGone(false);
    try {
      await begin(picked, count, usedNow, null);
    } catch {
      if (!here.current) return;
      setError(q.errors.connection);
      setPhase('result');
    }
  });

  // The same questions again: they are already here, and it costs nothing.
  const retake = () => {
    setError(null);
    setGone(false);
    open({ items, files: chosen, count, used, started });
  };
  const back = () => {
    setError(null);
    setGone(false);
    setItems([]);
    setUsed([]);
    setPhase('choose');
    top();
  };

  const showing = phase === 'result' || (phase === 'starting' && results.length > 0 && items.length > 0);
  const testing = phase === 'taking' || phase === 'submitting';
  const answered = items.filter((it) => picks[it.id] !== undefined).length;
  const scoreOf = (list: PracticeItem[]) => list.filter((it) => results.find((r) => r.item_id === it.id)?.is_correct).length;
  const byFile = [...new Set(items.map((it) => it.document_id))].map((id) => items.filter((it) => it.document_id === id));
  const secondary = cn(buttonVariants({ variant: 'secondary' }), 'w-full');
  const primary = cn(buttonVariants({ variant: 'primary' }), 'w-full');
  const small = 'px-1 text-xs font-medium text-muted-foreground';
  const said = testing ? note : held ? error : null;
  const lines = (
    <div role="status">
      {gone && <p data-kf-practice-gone="" className="pb-3 text-sm font-medium text-foreground">{p.gone}</p>}
      {said && <p data-kf-practice-error="" className="pb-3 text-sm font-medium text-danger">{said}</p>}
    </div>
  );
  const refused = !held && error && <p ref={alert} role="alert" data-kf-practice-error="" className="px-1 pb-2 text-sm font-medium text-danger">{error}</p>;

  return (
    <div data-kf-practice={showing ? 'result' : phase} className="max-w-3xl space-y-[1.125rem] [text-wrap:balance]">
      <h1 ref={title} tabIndex={-1} className="px-1 text-[2rem] font-extrabold leading-[2.5rem] text-foreground outline-none">
        {p.name}
      </h1>

      {phase === 'opening' ? (
        <div aria-busy="true" className="kf-well space-y-3 rounded-[1.5rem] p-3 md:p-4">
          {[0, 1].map((i) => <div key={i} className="kf-card h-56 !rounded-[1.25rem]" />)}
        </div>
      ) : testing || showing ? (
        <div className="kf-well rounded-[1.5rem] p-3 md:p-4">
          {testing && <p data-kf-practice-progress="" className="px-1 pb-3 text-sm font-bold text-foreground">{fill(p.progress, { n: answered, total: items.length })}</p>}
          <div className="px-1">{lines}</div>
          {showing && (
            <div className="mb-3 space-y-2">
              <p data-kf-quiz-score="" className="kf-tile flex min-h-11 items-center gap-2 rounded-2xl px-3 py-2 text-[0.9375rem] font-extrabold text-foreground">
                <ClayChoiceRight width={22} height={22} className="shrink-0" />
                <span>{q.score}: {scoreOf(items)} / {items.length}</span>
              </p>
              {results.some((r) => r.correct_index !== undefined && !r.is_correct) && <p data-kf-practice-comeback="" className={small}>{p.comeBack}</p>}
              {byFile.length > 1 && (
                <section data-kf-practice-byfile="" className="kf-tile rounded-2xl px-3 py-2.5">
                  <h2 className="text-xs font-bold text-muted-foreground">{p.byFile}</h2>
                  <ul>
                    {byFile.map((list) => (
                      <li key={list[0].document_id} className="flex items-center justify-between gap-3 pt-1.5 text-sm font-semibold text-foreground">
                        <span className="min-w-0"><FileName name={list[0].filename} withoutExtension /></span>
                        <span dir="ltr" className="shrink-0">{scoreOf(list)} / {list.length}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}

          <QuizItems
            items={items}
            showingResults={showing}
            results={results}
            selections={picks}
            submitting={phase === 'submitting'}
            onChoose={choose}
            noAnswer={q.noAnswer}
            correctAnswer={q.correctAnswer}
            lang={{ app: locale, item: (it) => it.lang }}
            itemHead={(it) => (
              <div data-kf-practice-file="" className="flex min-w-0">
                <FileName name={it.filename} withoutExtension className="text-xs font-medium text-muted-foreground" />
              </div>
            )}
          />

          <div className="space-y-3 pt-4">
            {testing ? (
              <>
                {answered < items.length && <p data-kf-practice-blank="" className={small}>{fill(p.blank, { n: items.length - answered })}</p>}
                {/* Beside the button: the top of a long test is far away. */}
                {refused}
                <button data-kf-practice-act="submit" onClick={submit} disabled={phase === 'submitting'} className={primary}>
                  {phase === 'submitting' ? q.submitting : q.submit}
                </button>
              </>
            ) : (
              <>
                {refused}
                {more && <button data-kf-practice-act="another" onClick={another} disabled={phase === 'starting'} className={primary}>{p.another}</button>}
                <button data-kf-practice-act="retake" onClick={retake} disabled={phase === 'starting'} className={secondary}>{q.retake}</button>
                <button data-kf-practice-act="files" onClick={back} disabled={phase === 'starting'} className={secondary}>{p.choose}</button>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="kf-well space-y-4 rounded-[1.5rem] p-3 md:p-4">
          <section>
            <div className="px-1">
              {lines}
              {held && <button data-kf-practice-act="resume" onClick={() => void resume()} disabled={phase === 'starting'} className={cn(secondary, 'mb-4')}>{q.retake}</button>}
            </div>
            <h2 className="px-1 pb-2 text-sm font-bold text-foreground">{p.choose}</h2>
            <ul className="space-y-2">
              {files.map((f) => {
                const on = !f.thin && chosen.includes(f.id);
                return (
                  <li key={f.id}>
                    <label
                      data-kf-practice-pick={f.thin ? 'thin' : on ? 'on' : 'off'}
                      className={cn('kf-pill flex min-h-14 items-center gap-3 rounded-2xl px-3 py-2.5 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring', on && '!bg-accent-subtle', !f.thin && 'cursor-pointer')}
                    >
                      <input
                        type="checkbox"
                        className="sr-only"
                        checked={on}
                        disabled={f.thin || phase === 'starting'}
                        onChange={() => setChosen((prev) => (prev.includes(f.id) ? prev.filter((id) => id !== f.id) : [...prev, f.id]))}
                      />
                      {f.thin ? <span className="w-5 shrink-0" /> : on ? <ClayChoicePicked className="shrink-0" /> : <ClayChoiceEmpty className="shrink-0" />}
                      <span className="min-w-0 flex-1">
                        <span className="flex min-w-0">
                          <FileName name={f.filename} withoutExtension className="text-sm font-semibold text-foreground" />
                        </span>
                        <span className="block text-xs font-medium text-muted-foreground">
                          {f.thin ? p.thin : f.saved ? fill(p.fileCount, { n: f.saved }) : t.dashboard.subjectDetail.quizTodo}
                        </span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </section>
          {lengths.length > 1 && (
            <fieldset data-kf-practice-lengths="">
              <legend className="px-1 pb-2 text-sm font-bold text-foreground">{p.length}</legend>
              <div className="flex flex-wrap gap-2">
                {lengths.map((n) => (
                  <label
                    key={n}
                    className={cn('kf-pill inline-flex min-h-11 min-w-16 cursor-pointer items-center justify-center rounded-full px-4 text-sm font-bold text-foreground has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring', n === count && '!bg-accent-subtle')}
                  >
                    <input type="radio" name="practice-length" className="sr-only" checked={n === count} disabled={phase === 'starting'} onChange={() => setLength(n)} />
                    {n}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <div>
            {toMake.length > 0 && <p data-kf-practice-uses="" className={cn(small, 'pb-2')}>{fill(p.uses, { n: toMake.length })}</p>}
            {refused}
            <button data-kf-practice-act="start" onClick={start} disabled={phase === 'starting' || picked.length === 0} className={primary}>
              {phase === 'starting' && toMake.length > 0 ? q.starting : p.start}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
