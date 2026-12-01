/**
 * G3: the one writer of quiz-time mistakes. Called by /api/quiz/submit with the
 * ids of the items the student ATTEMPTED and got WRONG (see isAttempted,
 * src/lib/quiz-grading.ts); skipped and right answers never reach here.
 *
 * Each id becomes `nextState(…, 'wrong', 'quiz', today)`: stage 0, due today + 1,
 * last_wrong_at now. One upsert on the primary key (user_id, quiz_item_id), so a
 * wrong answer in a later retake resets an existing row rather than failing on
 * the key, and `created_at` (not sent) keeps the first time it was missed.
 *
 * Through the student's own RLS-scoped client: the insert/update policies of
 * 20261201_quiz_mistakes.sql re-prove that the quiz item is theirs.
 *
 * FAILS OPEN, like recordStudyEvent: it never throws and returns nothing a caller
 * must handle, so a lost bookkeeping row can never change the grade or the
 * response.
 */
import type { createClient } from '@/lib/supabase/server';
import { localDay, nextState } from '@/lib/mistakes/schedule';

type ServerSupabaseClient = Awaited<ReturnType<typeof createClient>>;

export async function recordQuizMistakes(
  supabase: ServerSupabaseClient,
  userId: string,
  wrongItemIds: string[],
  now: Date,
  timeZone: string | undefined
): Promise<void> {
  if (wrongItemIds.length === 0) return;
  try {
    const today = localDay(now, timeZone);
    const step = nextState(null, 'wrong', 'quiz', today);
    if (step.action !== 'upsert') return;
    const at = now.toISOString();
    const rows = wrongItemIds.map((quiz_item_id) => ({
      user_id: userId,
      quiz_item_id,
      stage: step.stage,
      due_on: step.due_on,
      last_wrong_at: at,
      updated_at: at,
    }));
    const { error } = await supabase
      .from('quiz_mistakes')
      .upsert(rows, { onConflict: 'user_id,quiz_item_id' });
    if (error) console.error('quiz_mistakes upsert failed; grade unaffected', { count: rows.length, error });
  } catch (e) {
    console.error('quiz_mistakes upsert threw; grade unaffected', { error: e });
  }
}
