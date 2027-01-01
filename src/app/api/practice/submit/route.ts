import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { recordStudyEvent } from '@/lib/study-events';
import { withServerTiming } from '@/lib/server-timing';
import { isAttempted } from '@/lib/quiz-grading';
import { recordQuizMistakes } from '@/lib/mistakes/record';
import { localDay } from '@/lib/mistakes/schedule';
import { TIME_ZONE_COOKIE } from '@/lib/streak';
import { PRACTICE_MAX } from '@/lib/practice/plan';

/**
 * POST /api/practice/submit, body { answers: [{ item_id, selected_index }], started_at }:
 * grades a practice test. No AI, no allowance, no limit, no consent: nothing
 * leaves the server and nothing is spent.
 *
 * Built from /api/quiz/submit's rules, not beside them: `isAttempted`
 * (src/lib/quiz-grading.ts) alone decides an attempt, the key (`correct_index`)
 * is revealed for attempted questions only, and wrong attempts go through the
 * same writer (recordQuizMistakes), so they come back in tomorrow's review.
 *
 * A question that is gone (its file was deleted) or is another student's reads
 * as absent under RLS: it is not graded, not revealed and not counted, and the
 * answer does not say which of the two it was.
 *
 * SENT TWICE, COUNTED ONCE. The mistakes are upserted on their key. The study
 * event is written only if this student has none since the test was handed out
 * (`started_at`, the server's own clock, carried by the client). Today only: a
 * test finished on a later day is that day's study. A lie about `started_at`
 * can change nothing but the student's own log, which the quiz route lets them
 * add to as often as they like. Two requests at the very same moment can still
 * write one event each; the streak counts days, so nothing a student sees
 * moves.
 */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface GradedResult {
  item_id: string;
  selected_index: number | null;
  is_correct: boolean;
  correct_index?: number;
}

function readSelectedIndex(raw: unknown): number | null {
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 0) return null;
  return raw;
}

type ServerSupabaseClient = Awaited<ReturnType<typeof createClient>>;

/** The study event of this test, once. Never throws; a read that fails records it (a lost day is worse than a second row). */
async function recordOnce(supabase: ServerSupabaseClient, startedAt: unknown, now: Date, timeZone: string | undefined): Promise<void> {
  try {
    const started = typeof startedAt === 'string' ? Date.parse(startedAt) : NaN;
    if (started <= now.getTime()) {
      const { data, error } = await supabase
        .from('study_events')
        .select('occurred_at')
        .eq('kind', 'quiz_submitted')
        .gte('occurred_at', new Date(started).toISOString())
        .order('occurred_at', { ascending: false })
        .limit(1);
      if (!error && data?.[0] && localDay(new Date(data[0].occurred_at), timeZone) === localDay(now, timeZone)) return;
    }
  } catch { /* record it */ }
  await recordStudyEvent(supabase, 'quiz_submitted');
}

async function handlePOST(request: Request) {
  try {
    // 1. Body, fully validated before any auth or DB work.
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }
    const { answers, started_at } = (body ?? {}) as { answers?: unknown; started_at?: unknown };
    if (!Array.isArray(answers)) return NextResponse.json({ error: 'Missing answers' }, { status: 400 });
    if (answers.length > PRACTICE_MAX) return NextResponse.json({ error: 'Too many answers' }, { status: 400 });

    // First occurrence wins (as the quiz); a non-uuid id can match no question.
    const submitted = new Map<string, number | null>();
    for (const raw of answers) {
      if (!raw || typeof raw !== 'object') continue;
      const { item_id, selected_index } = raw as { item_id?: unknown; selected_index?: unknown };
      if (typeof item_id !== 'string' || !UUID_RE.test(item_id)) continue;
      const id = item_id.toLowerCase();
      if (!submitted.has(id)) submitted.set(id, readSelectedIndex(selected_index));
    }

    // 2. Auth.
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (submitted.size === 0) return NextResponse.json({ score: 0, total: 0, results: [] });

    // 3. The grading read, the one place this route reads the key. RLS leaves
    //    only the student's own questions.
    const { data: items, error } = await supabase.from('quiz_items').select('id, correct_index, options').in('id', [...submitted.keys()]);
    if (error) {
      console.error('practice/submit: quiz_items read failed', error);
      return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }

    // 4. Grade, in the order the student saw them.
    const byId = new Map((items ?? []).map((it) => [it.id, it]));
    const results: GradedResult[] = [];
    const wrongItemIds: string[] = [];
    let attemptedCount = 0;
    for (const [itemId, selected] of submitted) {
      const item = byId.get(itemId);
      if (!item) continue;
      const attempted = isAttempted(selected, Array.isArray(item.options) ? item.options.length : 0);
      const result: GradedResult = { item_id: itemId, selected_index: selected, is_correct: attempted && selected === item.correct_index };
      if (attempted) {
        attemptedCount++;
        result.correct_index = item.correct_index;
        if (!result.is_correct) wrongItemIds.push(itemId);
      }
      results.push(result);
    }

    // 5. The day's study and the mistakes start together; neither can cost the grade.
    if (attemptedCount > 0) {
      let timeZone: string | undefined;
      try {
        timeZone = (await cookies()).get(TIME_ZONE_COOKIE)?.value;
      } catch {
        timeZone = undefined;
      }
      const now = new Date();
      await Promise.all([
        recordOnce(supabase, started_at, now, timeZone),
        recordQuizMistakes(supabase, user.id, wrongItemIds, now, timeZone),
      ]);
    }

    return NextResponse.json({ score: results.filter((r) => r.is_correct).length, total: results.length, results });
  } catch (error) {
    console.error('Practice submit API error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

// Server-Timing: db and total ms on every answer (src/lib/server-timing.ts).
export const POST = withServerTiming(handlePOST);
