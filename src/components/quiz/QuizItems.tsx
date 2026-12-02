import type { ReactNode } from 'react';
import { ClayChoiceEmpty, ClayChoicePicked, ClayChoiceRight, ClayChoiceWrong } from '@/components/clay/ClayIcons';

/**
 * The list of questions of a quiz, drawn the same way wherever questions are
 * answered: the quiz on a subject's page (QuizSection) and today's review of
 * past mistakes (MistakesSession, G3 PR 2). Presentational only: the caller
 * owns the phase, the selections, the grading request and the results.
 *
 * Extracted from QuizSection without a change to a class, an attribute or the
 * order of anything it draws (design-c check 22 holds every quiz screen to
 * main's picture). The two optional props draw nothing when absent.
 *
 * TWO LANGUAGES IN ONE CARD (`lang`, the review only). A card takes its
 * question's language and direction, since one review can mix an Arabic and
 * an English quiz. The APP's own words in that card (the blank question's
 * sentence, the "Correct answer" label) are not the question's: they take the
 * app's lang and dir, so they read, and start, as every other line of the
 * page (632138b drew "You didn't answer this question." with its full stop at
 * the start in an Arabic card). The answer quoted after the label keeps the
 * question's language, as its own isolate. design-c check 36 holds both.
 */

const dirOf = (lang: string): 'rtl' | 'ltr' => (lang === 'ar' ? 'rtl' : 'ltr');

// Exactly what a grading route returns per item. `correct_index` is OPTIONAL — it
// is present only for items the student attempted with an in-range choice, and is
// ABSENT (not null) otherwise.
export interface GradedResultView {
  item_id: string;
  selected_index: number | null;
  is_correct: boolean;
  correct_index?: number;
}

/** A question as the list draws it: never the answer key (register #29). */
export interface QuizItemLike {
  id: string;
  question: string;
  options: string[];
}

// TRAP 1 (register #29 / P4.3 spec). `correct_index` is optional AND 0 is a valid,
// common answer index. A truthiness test — `if (r.correct_index)` — silently
// misreads a correct answer of 0 as "not revealed", so the first option could never
// be shown as the right one. Test for KEY PRESENCE, never for truthiness.
export function revealedIndex(r: GradedResultView): number | null {
  return 'correct_index' in r && r.correct_index !== undefined ? r.correct_index : null;
}

// TRAP 2. A grading route echoes `selected_index` VERBATIM, including a value it
// graded as out of range (it deliberately does not rewrite the client's own
// input). Rendering `options[99]` would print nothing or crash a `.map`. Anything
// outside the item's own options is treated as "no answer" — which is exactly how
// the route graded it, and how it decided not to reveal the key.
export function answeredIndex(r: GradedResultView, optionCount: number): number | null {
  const s = r.selected_index;
  if (s === null || s === undefined) return null;
  if (!Number.isInteger(s) || s < 0 || s >= optionCount) return null;
  return s;
}

export function QuizItems<T extends QuizItemLike>({
  items,
  showingResults,
  results,
  selections,
  submitting,
  onChoose,
  noAnswer,
  correctAnswer,
  itemHead,
  lang,
}: {
  items: T[];
  showingResults: boolean;
  results: GradedResultView[];
  selections: Record<string, number>;
  submitting: boolean;
  onChoose: (itemId: string, optionIndex: number) => void;
  noAnswer: string;
  correctAnswer: string;
  /** Drawn above an item's question (the review names the material). */
  itemHead?: (item: T) => ReactNode;
  /**
   * The languages, both or neither: `item` is the language an item was
   * written in (its card's lang and dir), `app` the page's locale (the lang
   * and dir of the app's own words in the card).
   */
  lang?: { app: string; item: (item: T) => string };
}) {
  const resultFor = (itemId: string): GradedResultView | null =>
    results.find((r) => r.item_id === itemId) ?? null;

  return (
    <ol className="space-y-3">
      {items.map((item, qIndex) => {
        const result = showingResults ? resultFor(item.id) : null;
        const revealed = result ? revealedIndex(result) : null;
        const answered = result ? answeredIndex(result, item.options.length) : null;
        const itemLang = lang ? lang.item(item) : undefined;
        // The app's own words: the page's lang and dir (nothing without `lang`,
        // so the quiz draws exactly what it drew).
        const appText = lang ? { lang: lang.app, dir: dirOf(lang.app) } : {};

        return (
          <li key={item.id} data-kf-question="" className="kf-card space-y-2 !rounded-[1.25rem] p-3.5" {...(itemLang ? { lang: itemLang, dir: dirOf(itemLang) } : {})}>
            {itemHead ? itemHead(item) : null}
            <p data-kf-generated="" className="text-sm font-semibold text-foreground">
              {qIndex + 1}. {item.question}
            </p>

            {/* An unattempted item in the results: the route revealed nothing for
                it, so there is nothing to show but the honest fact. */}
            {showingResults && answered === null && (
              <p className="text-xs font-medium text-muted-foreground" {...appText}>{noAnswer}</p>
            )}

            <div className="space-y-2">
              {item.options.map((option, oIndex) => {
                const chosen = showingResults
                  ? answered === oIndex
                  : selections[item.id] === oIndex;
                const isRevealedCorrect = revealed !== null && revealed === oIndex;
                const isWrongChoice = showingResults && chosen && !result?.is_correct;

                // The state, by fill AND marker. CORRECT is the mint the app
                // uses for "done" (never the gold of "picked", which is what
                // the quiz showed before and which read the same as a pick);
                // WRONG the danger tokens. Every pair is in the contrast table.
                let state: 'idle' | 'picked' | 'right' | 'wrong' = 'idle';
                if (showingResults && isRevealedCorrect) state = 'right';
                else if (isWrongChoice) state = 'wrong';
                else if (chosen) state = 'picked';
                const tone = {
                  idle: 'kf-pill text-foreground',
                  picked: 'kf-pill !bg-accent-subtle font-semibold text-foreground',
                  right: 'kf-pill !bg-mint-subtle font-semibold text-mint',
                  wrong: 'kf-pill !bg-danger-subtle font-semibold text-danger',
                }[state];
                const Marker = { idle: ClayChoiceEmpty, picked: ClayChoicePicked, right: ClayChoiceRight, wrong: ClayChoiceWrong }[state];

                return (
                  <label
                    key={oIndex}
                    data-kf-choice={state}
                    className={`flex min-h-11 items-center gap-3 rounded-2xl px-3 py-2.5 text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring ${tone} ${
                      showingResults ? 'cursor-default' : 'cursor-pointer'
                    }`}
                  >
                    <input
                      type="radio"
                      name={item.id}
                      checked={chosen}
                      disabled={showingResults || submitting}
                      onChange={() => onChoose(item.id, oIndex)}
                      className="sr-only"
                    />
                    <Marker className="shrink-0" />
                    <span data-kf-generated="" className="min-w-0">{option}</span>
                  </label>
                );
              })}
            </div>

            {/* The correct answer is shown only where the grading response
                actually carried correct_index — i.e. only on items the student
                attempted in range. Never inferred, never guessed. */}
            {showingResults && revealed !== null && !result?.is_correct && (
              <p data-kf-generated="" className="text-xs font-semibold text-mint" {...appText}>
                {correctAnswer}: {itemLang ? <bdi lang={itemLang} dir={dirOf(itemLang)}>{item.options[revealed]}</bdi> : item.options[revealed]}
              </p>
            )}
          </li>
        );
      })}
    </ol>
  );
}
