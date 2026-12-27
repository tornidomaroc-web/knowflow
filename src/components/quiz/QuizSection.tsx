'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import { buttonVariants } from '@/components/ui';
import { cn } from '@/lib/utils';
import { Locale, useTranslation, resolveLocale } from '@/lib/i18n';
import { readRefusalCode, readServerLimitMessage } from '@/lib/limit-messages';
import { StudyLimitOffer } from '@/components/iap/ProOffer';
import { useAiConsent } from '@/components/ai-consent/AiConsentProvider';
import { useReviewTrigger } from '@/components/review/ReviewTrigger';
import { noteSetback } from '@/lib/review/store';
import { useSingleFlight } from '@/lib/use-single-flight';
import { ClayChoiceRight, ClayDoc, ClayQuiz } from '@/components/clay/ClayIcons';
import { QuizItems, type GradedResultView } from '@/components/quiz/QuizItems';

// Only the fields this section needs from a document, mirroring SummarySection's
// SummaryDoc rather than accepting a whole `Document`.
//
// A quiz CANNOT be seeded from the document row the way a summary can: a summary
// is a column on `documents` (already fetched by the page), but a quiz lives in
// its own `quizzes` + `quiz_items` tables. So this component obtains the quiz by
// calling POST /api/quiz/generate, which returns the CACHED quiz (`cached: true`,
// no Claude call, no counter charge) whenever one already exists.
//
// SECURITY / register #29 — read this before adding any query here. This component
// performs NO client-side Supabase read against `quizzes` or `quiz_items`, and it
// must never gain one. That is what closes #29 STRUCTURALLY rather than by
// discipline: there is no client read of the answer table, so no `select('*')` can
// leak `correct_index`. The only way this UI ever sees a correct answer is inside a
// grading response, for an item the student actually attempted.
interface QuizDoc {
  id: string;
  status: string;
}

// Exactly what /api/quiz/generate returns per item. Deliberately NOT imported from
// `@/types` as `ClientQuizItem`: this is JSON off the wire, so any type here is an
// assertion, not a check (the lesson recorded in register #29). It documents the
// shape; it does not enforce it. The enforcement lives in the route's select list.
interface QuizItemView {
  id: string;
  quiz_id: string;
  question: string;
  options: string[];
  position: number;
}

// What /api/quiz/submit returns per item is `GradedResultView` (QuizItems.tsx),
// with `correct_index` present only on attempted items.

type Phase = 'idle' | 'loading' | 'taking' | 'submitting' | 'result';

// TRAP 1 and TRAP 2 (the reveal by key presence, an out-of-range pick drawn as
// no answer) live with the list they guard: revealedIndex and answeredIndex in
// QuizItems.tsx.

/** `previewEmpty` (design previews only): open on the drawn "no quiz from this file" state. */
export function QuizSection({ doc, previewEmpty = false }: { doc: QuizDoc; previewEmpty?: boolean }) {
  const params = useParams<{ locale: Locale }>();
  const safeLocale: Locale = resolveLocale(params.locale);
  // `useTranslation` is a plain dictionary lookup, not a React hook, despite the
  // name — register #25 tracks the rename across all 8 call sites. Following the
  // surrounding file's pattern here rather than refactoring someone else's code in
  // a feature PR.
  const t = useTranslation(safeLocale);
  const q = t.dashboard.quiz;
  const { ensure: ensureAiConsent } = useAiConsent();

  const [phase, setPhase] = useState<Phase>('idle');
  const [items, setItems] = useState<QuizItemView[]>([]);
  const [quizId, setQuizId] = useState<string | null>(null);
  const [isPartial, setIsPartial] = useState(false);
  // item_id -> chosen option index. Absent key = the student left it blank.
  const [selections, setSelections] = useState<Record<string, number>>({});
  const [results, setResults] = useState<GradedResultView[]>([]);
  const [score, setScore] = useState(0);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(previewEmpty ? q.errors.notEnoughText : null);
  // The code of the last refusal (src/lib/limit-messages.ts, readRefusalCode), for the way to Pro under it.
  const [refusal, setRefusal] = useState<string | null>(null);
  // In-app rating (item 4h): the result screen is the one moment the app may
  // ask Apple; nothing is drawn, the reading is an inert attribute on the root.
  const review = useReviewTrigger(phase, score, total);

  // Status map for POST /api/quiz/generate. Its real set, read from the route:
  // 400 (missing document_id — unreachable from this UI), 401, 404, 409, 422,
  // 429 + 503 (both from enforceLimit), 500, 502. Note this is NOT summarize's
  // map: it is a superset (502) and 503 is a distinct fail-closed denial.
  // A 502 carrying the code 'quiz-declined' is the model declining to make a
  // quiz from this material (big item 7, PR 4b): its own line, which does not
  // invite a retry. Any other 502 stays retryable.
  const generateError = (status: number, code: string | null): string => {
    if (status === 502 && code === 'quiz-declined') return q.errors.declined;
    if (status === 401) return q.errors.session;
    if (status === 404) return q.errors.notFound;
    if (status === 409) return q.errors.processing;
    if (status === 422) return q.errors.notEnoughText;
    if (status === 429) return q.errors.limit;
    return q.errors.temporary; // 400 / 500 / 502 / 503 / anything else — retryable
  };

  // Status map for POST /api/quiz/submit. Its real set, read from the route:
  // 400, 401, 404, 409, 500. There is NO 422, NO 429 and NO 502 here — grading is
  // unpaid, so no limit can fire. And 409 means something ENTIRELY DIFFERENT from
  // summarize's 409: not "still processing" but "this quiz has no items and cannot
  // be graded" (register #30's orphan-quiz window). Copying summarize's map would
  // have shown the student the wrong sentence.
  const submitError = (status: number): string => {
    if (status === 400) return q.errors.badRequest;
    if (status === 401) return q.errors.session;
    if (status === 404) return q.errors.notFound;
    if (status === 409) return q.errors.incomplete;
    return q.errors.temporary; // 500 / anything else — retryable
  };

  // Generation is user-initiated only; never on page open. A cached quiz costs
  // nothing, but the FIRST call is a paid Haiku generation against the daily cap.
  // Item 4j: one press, one request, for starting AND for checking the
  // answers (src/lib/single-flight.ts): the phase below is React state, read
  // from the last render, so two presses before a commit both passed it.
  const once = useSingleFlight();
  const start = once(async () => {
    if (phase === 'loading') return;
    // Apple 5.1.2(i): a first quiz sends the material's text to Anthropic, so
    // the permission is asked before the request. (A stored quiz would send
    // nothing, but the page cannot know which it is before asking the route.)
    if (!(await ensureAiConsent(null, { trigger: 'quiz' }))) {
      setError(t.dashboard.aiConsent.declined);
      setRefusal(null);
      return;
    }
    setPhase('loading');
    setError(null);
    setRefusal(null);
    try {
      const res = await fetch('/api/quiz/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // locale drives the question language server-side (register #27). A quiz is
        // generate-once, so the language is fixed permanently at this moment
        // (register #31) — there is no regenerate path.
        body: JSON.stringify({ document_id: doc.id, locale: safeLocale }),
      });

      if (!res.ok) {
        // On a 429 the route returns enforceLimit's own message, already in this
        // student's locale AND carrying how long until the cap resets — which the
        // dictionary line cannot say, having no clock. Prefer it; q.errors.limit
        // stays the fallback for an unreadable body.
        // A 403 is the route's own consent refusal (src/lib/ai-consent.ts).
        const fromServer = res.status === 429 || res.status === 403 ? await readServerLimitMessage(res) : null;
        const code = await readRefusalCode(res);
        setError(fromServer ?? generateError(res.status, code));
        noteSetback();
        // The way to Pro under a limit it lifts: the day's quizzes, or the
        // 30-day AI allowance (StudyLimitOffer).
        setRefusal(res.status === 429 ? code : null);
        setPhase('idle');
        return;
      }

      const data = await res.json();
      const loaded: QuizItemView[] = (data.items ?? [])
        .slice()
        .sort((a: QuizItemView, b: QuizItemView) => a.position - b.position);

      // A quizzes row can exist with zero items (register #30's orphan window).
      // /api/quiz/submit would refuse it with a 409; say so now rather than letting
      // the student answer nothing and then fail.
      if (loaded.length === 0) {
        setError(q.errors.incomplete);
        noteSetback();
        setPhase('idle');
        return;
      }

      setItems(loaded);
      setQuizId(data.quiz?.id ?? null);
      setIsPartial(Boolean(data.is_partial));
      setSelections({});
      setResults([]);
      setPhase('taking');
    } catch {
      setError(q.errors.connection);
      noteSetback();
      setPhase('idle');
    }
  });

  const choose = (itemId: string, optionIndex: number) => {
    if (phase !== 'taking') return;
    setSelections((prev) => ({ ...prev, [itemId]: optionIndex }));
  };

  const submit = once(async () => {
    if (phase !== 'taking' || !quizId) return;
    setPhase('submitting');
    setError(null);
    try {
      // Send ONLY what the student actually selected. Never fabricate a selection
      // for a blank item: the route grades an unanswered item as incorrect and
      // reveals no answer for it, which is the honest outcome. Inventing a 0 here
      // would both lie about their answer and buy them a free answer reveal.
      const answers = Object.entries(selections).map(([item_id, selected_index]) => ({
        item_id,
        selected_index,
      }));

      const res = await fetch('/api/quiz/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quiz_id: quizId, answers }),
      });

      if (!res.ok) {
        setError(submitError(res.status));
        noteSetback();
        setPhase('taking');
        return;
      }

      const data = await res.json();
      setResults(data.results ?? []);
      setScore(data.score ?? 0);
      setTotal(data.total ?? items.length);
      setPhase('result');
    } catch {
      setError(q.errors.connection);
      noteSetback();
      setPhase('taking');
    }
  });

  // Retake. Multiple attempts are allowed by design, and this costs nothing: we
  // already hold the items, so no route is called. Clearing `results` is what
  // returns the answers to hidden.
  const retake = () => {
    setSelections({});
    setResults([]);
    setScore(0);
    setTotal(0);
    setError(null);
    setPhase('taking');
  };

  // Only a fully-processed material has usable text; anything else gets a 409 from
  // the route, so we don't offer a quiz until it is ready. Mirrors SummarySection.
  if (doc.status !== 'ready') return null;

  if (phase === 'idle' || phase === 'loading') {
    // Design "C", PR 3: as SummarySection, a row of its own on a phone, one line.
    return (
      <div data-kf-study="quiz">
        <button
          onClick={start}
          disabled={phase === 'loading'}
          className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }), 'w-full whitespace-nowrap')}
        >
          {phase === 'loading' ? q.starting : q.start}
        </button>
        {/* Step Redesign-3: "no quiz can be made from this file" is the one
            quiz empty state the app has (there is no list of quizzes), so it
            is drawn, with the route's sentence under the picture. */}
        {error && error === q.errors.notEnoughText ? (
          <div data-kf-quiz-empty="" className="kf-well mt-3 flex flex-col items-center rounded-2xl p-5 text-center">
            <ClayDoc tone="peach" width={56} height={56} data-kf-clay-art="empty-quiz" />
            <p className="mt-2 text-sm text-muted-foreground">{error}</p>
          </div>
        ) : (
          error && <p className="mt-2 text-xs text-danger">{error}</p>
        )}
        {error && <StudyLimitOffer kind="quiz" refusal={refusal} />}
      </div>
    );
  }

  const showingResults = phase === 'result';
  // Design "C", PR 4: the quiz is a pressed-in well across the card's row,
  // each question a clay card in it, each option a clay choice whose state
  // reads by its MARKER'S SHAPE as well as its colour: an empty dimple, the
  // gold coin with a dot (picked), a green coin with a tick (the right
  // answer, shown only where the route revealed it), a red coin with a cross
  // (a wrong pick). An unanswered question keeps its sentence.
  return (
    <div data-kf-quiz={phase} {...(review ? { 'data-kf-review': review } : {})} className="kf-well col-span-full rounded-[1.5rem] p-3 md:p-4">
      <h3 className="mb-3 flex items-center gap-2 px-1 text-[0.9375rem] font-extrabold text-foreground">
        <ClayQuiz width={22} height={22} className="shrink-0" />
        <span>{q.heading}</span>
      </h3>

      {isPartial && (
        <p className="mb-3 rounded-xl bg-primary-subtle px-3 py-2 text-xs text-primary">
          {q.partialNotice}
        </p>
      )}

      {showingResults && (
        <p data-kf-quiz-score="" className="kf-tile mb-3 flex min-h-11 items-center gap-2 rounded-2xl px-3 py-2 text-[0.9375rem] font-extrabold text-foreground">
          <ClayChoiceRight width={22} height={22} className="shrink-0" />
          <span>{q.score}: {score} / {total}</span>
        </p>
      )}

      {/* The questions: QuizItems (QuizItems.tsx), shared with today's review
          of past mistakes (G3); extracted with no change to what it draws. */}
      <QuizItems
        items={items}
        showingResults={showingResults}
        results={results}
        selections={selections}
        submitting={phase === 'submitting'}
        onChoose={choose}
        noAnswer={q.noAnswer}
        correctAnswer={q.correctAnswer}
      />

      {error && <p className="mt-3 text-xs text-danger">{error}</p>}

      <div className="mt-4">
        {showingResults ? (
          <button onClick={retake} className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }), 'w-full whitespace-nowrap')}>
            {q.retake}
          </button>
        ) : (
          <button
            onClick={submit}
            disabled={phase === 'submitting'}
            className={cn(buttonVariants({ variant: 'primary', size: 'sm' }), 'w-full whitespace-nowrap')}
          >
            {phase === 'submitting' ? q.submitting : q.submit}
          </button>
        )}
      </div>
    </div>
  );
}
