import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { recordStudyEvent } from '@/lib/study-events';
import { withServerTiming } from '@/lib/server-timing';
import { isAttempted } from '@/lib/quiz-grading';
import { localDay, nextState, type MistakeOutcome } from '@/lib/mistakes/schedule';
import { TIME_ZONE_COOKIE } from '@/lib/streak';

/**
 * G3 PR 2: grade one review session of quiz mistakes and move each item along
 * the schedule (src/lib/mistakes/schedule.ts: 1/3/7/14 days, a wrong answer
 * back to stage 0 due tomorrow, the 4th right answer deletes the row).
 *
 * POST { answers: [{ item_id, selected_index }] } -> { score, total, results }.
 *
 * COSTS NOTHING, SO IT CHECKS NOTHING THAT GUARDS A COST. No model call, no AI
 * allowance, no enforceLimit, no AI consent: nothing leaves the server, and the
 * daily quiz limit caps GENERATION (what costs money), exactly as
 * /api/quiz/submit refuses to charge it for grading. No dedicated throttle
 * either (register #32, deferred), the same posture as quiz submit.
 *
 * ONLY DUE ITEMS. The student's own rows for the submitted ids with
 * due_on <= today are read first; an item that is not due (answered already
 * today, in another tab, or never a mistake) is ignored, so a replay or a
 * double submit changes nothing and grades nothing.
 *
 * ONE WRITE PER ITEM, CONDITIONAL ON WHAT WAS READ. Each update or delete
 * matches the row only while it still has the stage that was read AND is still
 * due. Two tabs that read the same row: the first moves due_on past today, the
 * second's write then matches nothing, so no item can advance twice.
 *
 * FAILS OPEN on the writes, like recordQuizMistakes: a lost write leaves the
 * item due (it simply comes back), never costs the student the grade.
 *
 * Register #29: correct_index is returned ONLY for attempted items, as in
 * /api/quiz/submit; isAttempted is the one shared definition.
 */

// The same caps as /api/quiz/submit.
const MAX_ANSWERS = 200;
// Here an item_id DOES reach a query (`.in(...)`), so its shape is checked:
// a malformed uuid would be a 22P02 -> 500 for a client mistake.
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

async function handlePOST(request: Request) {
  try {
    // 1. Body, fully validated before any auth or DB work.
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }
    const { answers } = (body ?? {}) as { answers?: unknown };
    if (!Array.isArray(answers)) {
      return NextResponse.json({ error: 'Missing answers' }, { status: 400 });
    }
    if (answers.length > MAX_ANSWERS) {
      return NextResponse.json({ error: 'Too many answers' }, { status: 400 });
    }
    // First occurrence wins (as quiz submit); a non-uuid id can match no item.
    const submitted = new Map<string, number | null>();
    for (const raw of answers) {
      if (!raw || typeof raw !== 'object') continue;
      const { item_id, selected_index } = raw as { item_id?: unknown; selected_index?: unknown };
      if (typeof item_id !== 'string' || !UUID_RE.test(item_id)) continue;
      if (submitted.has(item_id)) continue;
      submitted.set(item_id, readSelectedIndex(selected_index));
    }

    // 2. Auth.
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    if (submitted.size === 0) return NextResponse.json({ score: 0, total: 0, results: [] });

    // 3. Today, in the student's zone (the cookie the home and the streak read).
    let timeZone: string | undefined;
    try {
      timeZone = (await cookies()).get(TIME_ZONE_COOKIE)?.value;
    } catch {
      timeZone = undefined;
    }
    const now = new Date();
    const today = localDay(now, timeZone);

    // 4. The student's DUE rows for these ids. RLS scopes them to the student;
    //    the user_id filter is the index prefix.
    const { data: rows, error: rowsErr } = await supabase
      .from('quiz_mistakes')
      .select('quiz_item_id, stage')
      .eq('user_id', user.id)
      .in('quiz_item_id', [...submitted.keys()])
      .lte('due_on', today);
    if (rowsErr) {
      console.error('mistakes/submit: due rows read failed', rowsErr);
      return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
    const due = new Map<string, number>();
    for (const r of rows ?? []) due.set(r.quiz_item_id, r.stage);
    if (due.size === 0) return NextResponse.json({ score: 0, total: 0, results: [] });

    // 5. The grading read: the one place this route reads the answer key,
    //    for due items only. quiz_items RLS re-proves they are the student's.
    const { data: items, error: itemsErr } = await supabase
      .from('quiz_items')
      .select('id, correct_index, options')
      .in('id', [...due.keys()]);
    if (itemsErr) {
      console.error('mistakes/submit: quiz_items read failed', itemsErr);
      return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }

    // 6. Grade with the shared isAttempted, in the order the student submitted.
    const byId = new Map((items ?? []).map((it) => [it.id, it]));
    const results: GradedResult[] = [];
    const writes: Promise<void>[] = [];
    let attemptedCount = 0;
    const at = now.toISOString();
    for (const [itemId, selected] of submitted) {
      const stage = due.get(itemId);
      const item = byId.get(itemId);
      if (stage === undefined || !item) continue;
      const optionCount = Array.isArray(item.options) ? item.options.length : 0;
      const attempted = isAttempted(selected, optionCount);
      if (attempted) attemptedCount++;
      const result: GradedResult = {
        item_id: itemId,
        selected_index: selected,
        is_correct: attempted && selected === item.correct_index,
      };
      if (attempted) result.correct_index = item.correct_index;
      results.push(result);

      const outcome: MistakeOutcome = !attempted ? 'unattempted' : result.is_correct ? 'right' : 'wrong';
      const step = nextState({ stage }, outcome, 'review', today);
      if (step.action === 'none') continue;
      writes.push(writeStep(supabase, user.id, itemId, stage, today, step, outcome === 'wrong' ? at : null, at));
    }

    // 7. The writes and the study event start together; neither can cost the grade.
    await Promise.all([...writes, ...(attemptedCount > 0 ? [recordStudyEvent(supabase, 'quiz_submitted')] : [])]);

    const score = results.filter((r) => r.is_correct).length;
    return NextResponse.json({ score, total: results.length, results });
  } catch (error) {
    console.error('Mistakes submit API error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

type ServerSupabaseClient = Awaited<ReturnType<typeof createClient>>;

/** One item's move, matched on the stage that was read and on still being due. Fails open. */
async function writeStep(
  supabase: ServerSupabaseClient,
  userId: string,
  itemId: string,
  readStage: number,
  today: string,
  step: Exclude<ReturnType<typeof nextState>, { action: 'none' }>,
  lastWrongAt: string | null,
  at: string
): Promise<void> {
  try {
    const { error } =
      step.action === 'delete'
        ? await supabase
            .from('quiz_mistakes')
            .delete()
            .eq('user_id', userId)
            .eq('quiz_item_id', itemId)
            .eq('stage', readStage)
            .lte('due_on', today)
        : await supabase
            .from('quiz_mistakes')
            .update({ stage: step.stage, due_on: step.due_on, updated_at: at, ...(lastWrongAt ? { last_wrong_at: lastWrongAt } : {}) })
            .eq('user_id', userId)
            .eq('quiz_item_id', itemId)
            .eq('stage', readStage)
            .lte('due_on', today);
    if (error) console.error('mistakes/submit: write failed; the item stays due', { action: step.action, error });
  } catch (e) {
    console.error('mistakes/submit: write threw; the item stays due', { action: step.action, error: e });
  }
}

// Server-Timing: db and total ms on every answer (src/lib/server-timing.ts).
export const POST = withServerTiming(handlePOST);
