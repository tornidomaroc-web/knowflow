'use client';

import { useState } from 'react';
import Link from 'next/link';
import { buttonVariants } from '@/components/ui';
import { cn } from '@/lib/utils';
import { type Locale, useTranslation } from '@/lib/i18n';
import { useSingleFlight } from '@/lib/use-single-flight';
import { FileName } from '@/components/ui/FileName';
import { ClayChoiceRight, ClayQuiz } from '@/components/clay/ClayIcons';
import { QuizItems, type GradedResultView } from '@/components/quiz/QuizItems';

/**
 * G3 PR 2: today's review of past quiz mistakes, the screen behind the home's
 * "Today's review" card (`/[locale]/dashboard/mistakes`).
 *
 * The questions are drawn by QuizItems, the list the quiz itself uses, so a
 * question looks the same in both places. Above each one, the material it came
 * from; each question carries the language its quiz was written in (lang/dir),
 * since one session can mix an Arabic and an English quiz.
 *
 * REGISTER #29. The server page hands this component the question and the
 * options only, never `correct_index`. The key arrives in the grading response
 * of /api/mistakes/submit, for the items the student attempted.
 *
 * NO RATING TRIGGER. Nothing here imports src/lib/review/* or
 * useReviewTrigger: the rating rules are tuned to quiz results, and a review
 * score is by definition about past failures (design-c check 31 asserts no
 * data-kf-review on this screen). Named "mistakes", never "review", for the
 * same reason.
 *
 * No AI consent is asked: nothing is sent anywhere, the grading is server code.
 */

export interface MistakeItemView {
  id: string;
  question: string;
  options: string[];
  lang: string;
  filename: string;
}

type Phase = 'taking' | 'submitting' | 'result';

export function MistakesSession({ items, locale, homeHref }: { items: MistakeItemView[]; locale: Locale; homeHref: string }) {
  const t = useTranslation(locale);
  const q = t.dashboard.quiz;
  const m = t.dashboard.mistakes;

  const [phase, setPhase] = useState<Phase>('taking');
  const [selections, setSelections] = useState<Record<string, number>>({});
  const [results, setResults] = useState<GradedResultView[]>([]);
  const [score, setScore] = useState(0);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // /api/mistakes/submit's real set: 400, 401, 500. No 404, 409, 422 or 429:
  // there is no quiz id to miss, nothing to generate and no limit to reach.
  const submitError = (status: number): string => {
    if (status === 400) return q.errors.badRequest;
    if (status === 401) return q.errors.session;
    return q.errors.temporary;
  };

  const choose = (itemId: string, optionIndex: number) => {
    if (phase !== 'taking') return;
    setSelections((prev) => ({ ...prev, [itemId]: optionIndex }));
  };

  // One press, one request (src/lib/single-flight.ts), as the quiz.
  const once = useSingleFlight();
  const submit = once(async () => {
    if (phase !== 'taking') return;
    setPhase('submitting');
    setError(null);
    try {
      // EVERY shown question is sent; a blank one as null, never a made-up
      // pick. The route grades it unattempted: no reveal, and the item stays
      // due, unchanged.
      const answers = items.map((it) => ({ item_id: it.id, selected_index: selections[it.id] ?? null }));
      const res = await fetch('/api/mistakes/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers }),
      });
      if (!res.ok) {
        setError(submitError(res.status));
        setPhase('taking');
        return;
      }
      const data = await res.json();
      setResults(data.results ?? []);
      setScore(data.score ?? 0);
      setTotal(data.total ?? 0);
      setPhase('result');
    } catch {
      setError(q.errors.connection);
      setPhase('taking');
    }
  });

  const showingResults = phase === 'result';
  const backHome = (
    <Link href={homeHref} className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }), 'w-full whitespace-nowrap')}>
      {t.dashboard.nav.dashboard}
    </Link>
  );

  return (
    <div data-kf-mistakes={items.length === 0 ? 'empty' : phase} className="max-w-3xl space-y-[1.125rem]">
      <h1 className="px-1 text-[2rem] font-extrabold leading-[2.5rem] text-foreground">{m.title}</h1>

      {items.length === 0 ? (
        <div data-kf-mistakes-empty="" className="kf-card flex flex-col items-center p-6 text-center">
          <ClayQuiz width={56} height={56} />
          <p className="mt-2 text-sm font-bold text-foreground">{m.empty}</p>
          <div className="mt-4 w-full max-w-xs">{backHome}</div>
        </div>
      ) : (
        <div className="kf-well rounded-[1.5rem] p-3 md:p-4">
          {showingResults && (
            <p data-kf-quiz-score="" className="kf-tile mb-3 flex min-h-11 items-center gap-2 rounded-2xl px-3 py-2 text-[0.9375rem] font-extrabold text-foreground">
              <ClayChoiceRight width={22} height={22} className="shrink-0" />
              <span>{q.score}: {score} / {total}</span>
            </p>
          )}

          <QuizItems
            items={items}
            showingResults={showingResults}
            results={results}
            selections={selections}
            submitting={phase === 'submitting'}
            onChoose={choose}
            noAnswer={q.noAnswer}
            correctAnswer={q.correctAnswer}
            lang={{ app: locale, item: (it) => it.lang }}
            itemHead={(it) =>
              it.filename ? (
                <div data-kf-mistakes-file="" className="flex min-w-0">
                  <FileName name={it.filename} withoutExtension className="text-xs font-medium text-muted-foreground" />
                </div>
              ) : null
            }
          />

          {error && <p className="mt-3 text-xs text-danger">{error}</p>}

          <div className="mt-4">
            {showingResults ? (
              backHome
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
      )}
    </div>
  );
}
