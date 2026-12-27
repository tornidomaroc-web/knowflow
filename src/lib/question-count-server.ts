/**
 * A QUESTION THAT FAILED ON OUR SIDE DOES NOT USE ONE OF THE DAY'S QUESTIONS.
 *
 * The count is taken BEFORE the answer, by the atomic `increment_usage`
 * (src/lib/rate-limit.ts), and it stays there: the count is the student's place
 * for the day, reserved while the answer is on its way, so questions fired
 * together can never pass the day's limit. What is new is that a place is given
 * back when its question ends with no answer.
 *
 * WHY NOT COUNT ON SUCCESS (the rule of summaries and uploads,
 * src/lib/summary-allowance.ts): it reads how many succeeded and then lets the
 * question through, two steps, so parallel questions can all read 9 and all
 * pass. Those two hold the overshoot to 5; the questions a day are the number
 * /pricing states, and here there is no overshoot at all.
 *
 * WHY THIS NEEDS NO MIGRATION. `increment_usage` only adds, and a student holds
 * SELECT alone on `usage_counters`. The server's own role may UPDATE it. The
 * write is a compare-and-swap: "set n - 1 where the count is still n". Postgres
 * re-checks that `where` under the row's lock, so a count that moved in between
 * is not written over, it is read again.
 *
 * THE RULE THAT MAKES IT SAFE: one count is given back at most once, by the
 * request that took it, after that request can no longer answer. So the counter
 * is never below the answers given plus the answers on their way.
 *
 * EVERY DOUBT LEAVES THE QUESTION COUNTED, never the other way: no service
 * role, a day that turned while counting, a write whose result is unknown (it
 * may have landed; a second one could give back two). Each is logged with
 * `kf-question-not-returned`. A function the host kills runs none of this, and
 * its question stays counted.
 *
 * A REFUSED QUIZ is given back the same way (`quiz_count`): `increment_usage`
 * counts it before the limiter can say no. Left there, a Free student who
 * pressed six more times after the 5th quiz, then bought Pro the same day,
 * would find 11 of the 20 already used.
 */
import { createClient } from '@supabase/supabase-js';

/** The day `increment_usage` counts in: `current_date`, UTC on Supabase. */
export function usageDay(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** Each lost swap means another request's write landed, so the row is moving. */
const MAX_TRIES = 40;

/**
 * Take one question off `day`'s count. `day` is the one the count was taken on
 * (`LimitResult.day`), null when that is not known. Never throws. True when the
 * count went down by exactly one. `column`: a question's count, or a quiz's.
 */
export async function giveBackQuestion(
  userId: string,
  day: string | null | undefined,
  column: 'query_count' | 'quiz_count' = 'query_count'
): Promise<boolean> {
  const lost = (reason: string): false => {
    console.error(JSON.stringify({ tag: 'kf-question-not-returned', reason, user_id: userId, day: day ?? null, ...(column === 'query_count' ? {} : { column }) }));
    return false;
  };
  try {
    if (!day) return lost('the day is not known');
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) return lost('no service role');
    const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

    for (let i = 0; i < MAX_TRIES; i++) {
      const { data: row, error: readError } = await admin
        .from('usage_counters')
        .select(column)
        .eq('user_id', userId)
        .eq('day', day)
        .maybeSingle<Record<string, number>>();
      if (readError) return lost(readError.message);
      const n = row?.[column];
      if (typeof n !== 'number' || n < 1) return lost('nothing is counted');

      const { data: written, error } = await admin
        .from('usage_counters')
        .update({ [column]: n - 1 })
        .eq('user_id', userId)
        .eq('day', day)
        .eq(column, n)
        .select(column);
      if (error) return lost(error.message);
      if (written?.length === 1) return true;
      await new Promise((r) => setTimeout(r, Math.random() * 25));
    }
    return lost('the count kept moving');
  } catch (e) {
    return lost(String(e));
  }
}
