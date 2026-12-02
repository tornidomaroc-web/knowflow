/**
 * G3 PR 2: the two READS of `quiz_mistakes`, through the student's own
 * RLS-scoped client ("Users can read own quiz_mistakes").
 *
 *   - countDueMistakes: the home card's number (one head:true count, served by
 *     the index quiz_mistakes_user_id_due_on_idx). It rides in the home's
 *     Promise.all, so it adds no round trip.
 *   - readDueMistakes: the review screen's questions, at most
 *     MISTAKES_SESSION_SIZE of them, oldest due first.
 *
 * "Due today" is `due_on <= today` (overdue counts), with `today` from
 * localDay in the student's `kf_tz` zone: the day the streak counts too
 * (src/lib/local-day.ts).
 *
 * REGISTER #29. Neither read selects the answer key. The key reaches a student
 * only inside a grading response (/api/mistakes/submit), for an item they
 * attempted. scripts/verify-mistakes-ui.mjs proves the select lists.
 *
 * Both FAIL TOWARD THE OLD UI: an error or a throw gives `null` (the home then
 * draws exactly what it drew before G3) or an empty list (the screen's empty
 * state), never a 500.
 */
import type { createClient } from '@/lib/supabase/server';
import { localDay } from '@/lib/mistakes/schedule';

type ServerSupabaseClient = Awaited<ReturnType<typeof createClient>>;

/** The most questions one review session shows. */
export const MISTAKES_SESSION_SIZE = 10;

/** The columns the review screen reads. Never the answer key. */
export const DUE_SELECT = 'quiz_item_id, stage, due_on, quiz_items(id, question, options, quizzes(lang, documents(filename)))';

/** One question of a review session, as the screen draws it. */
export interface DueMistake {
  id: string;
  question: string;
  options: string[];
  /** The language the quiz was written in ('ar' | 'en'), for lang/dir. */
  lang: string;
  /** The material the question came from. */
  filename: string;
}

/**
 * How many mistakes are due today, or null when that is not known.
 * No zone yet (the first paint, before TimeZoneSync) is null too: the card
 * appears one refresh later, exactly like the streak.
 */
export async function countDueMistakes(
  supabase: ServerSupabaseClient,
  userId: string,
  timeZone: string | undefined,
  now: Date = new Date()
): Promise<number | null> {
  if (!timeZone) return null;
  try {
    const { count, error } = await supabase
      .from('quiz_mistakes')
      .select('quiz_item_id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .lte('due_on', localDay(now, timeZone));
    if (error) {
      console.error('quiz_mistakes count failed; the home draws no card', { error });
      return null;
    }
    return typeof count === 'number' ? count : null;
  } catch (e) {
    console.error('quiz_mistakes count threw; the home draws no card', { error: e });
    return null;
  }
}

type Row = {
  quiz_item_id: string;
  quiz_items: {
    id: string;
    question: string;
    options: unknown;
    quizzes: { lang: string | null; documents: { filename: string | null } | null } | null;
  } | null;
};

/** Today's review session: the due questions, oldest due first, at most MISTAKES_SESSION_SIZE. */
export async function readDueMistakes(
  supabase: ServerSupabaseClient,
  userId: string,
  timeZone: string | undefined,
  now: Date = new Date()
): Promise<DueMistake[]> {
  try {
    const { data, error } = await supabase
      .from('quiz_mistakes')
      .select(DUE_SELECT)
      .eq('user_id', userId)
      .lte('due_on', localDay(now, timeZone))
      .order('due_on', { ascending: true })
      .order('created_at', { ascending: true })
      .limit(MISTAKES_SESSION_SIZE);
    if (error) {
      console.error('quiz_mistakes read failed; the screen shows its empty state', { error });
      return [];
    }
    const out: DueMistake[] = [];
    for (const row of (data ?? []) as unknown as Row[]) {
      const item = row.quiz_items;
      // A row whose item is gone cannot be drawn (the cascade normally removes it first).
      if (!item || !Array.isArray(item.options) || item.options.length === 0) continue;
      out.push({
        id: item.id,
        question: item.question,
        options: item.options.map(String),
        lang: item.quizzes?.lang === 'ar' ? 'ar' : 'en',
        filename: item.quizzes?.documents?.filename ?? '',
      });
    }
    return out;
  } catch (e) {
    console.error('quiz_mistakes read threw; the screen shows its empty state', { error: e });
    return [];
  }
}
