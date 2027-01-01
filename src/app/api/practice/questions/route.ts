import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { resolveLocale } from '@/lib/i18n';
import { withServerTiming } from '@/lib/server-timing';
import { PRACTICE_MAX, quizOf, takeInTurn, type PracticeItem } from '@/lib/practice/plan';

/**
 * POST /api/practice/questions: the questions of a practice test, all of them
 * already saved. No AI, no consent, no limit: nothing is made here and nothing
 * leaves the server but the student's own questions.
 *
 *   { document_ids, count, skip?, locale }  a new test from these files; `skip`
 *       names questions this sitting has already used.
 *   { item_ids }                            the same questions again, in their
 *       order, for a test that was left open. One whose file was deleted is
 *       simply absent.
 *
 * REGISTER #29: neither read selects `correct_index`. The key leaves the server
 * from /api/practice/submit alone, for questions the student attempted.
 *
 * Ownership is RLS: another student's file or question reads as absent. Every
 * id that reaches a query is shape-checked first (a malformed one would be a
 * 22P02 -> 500 for a client mistake).
 */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Over the most files a subject can hold (200, src/lib/limits.ts) and the questions they give.
const MAX_FILES = 250;
const MAX_SKIP = 5000;

/** The ids, once each, or null when the list is not one. */
function readIds(raw: unknown, max: number): string[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > max) return null;
  if (!raw.every((x) => typeof x === 'string' && UUID_RE.test(x))) return null;
  return [...new Set((raw as string[]).map((x) => x.toLowerCase()))];
}

async function handlePOST(request: Request) {
  try {
    let body: Record<string, unknown>;
    try {
      body = ((await request.json()) ?? {}) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }
    const again = body.item_ids !== undefined;
    const ids = again ? readIds(body.item_ids, PRACTICE_MAX) : readIds(body.document_ids, MAX_FILES);
    const { count, skip = [] } = body;
    const bad =
      !ids ||
      (!again &&
        (typeof count !== 'number' || !Number.isInteger(count) || count < 1 || count > PRACTICE_MAX || !Array.isArray(skip) || skip.length > MAX_SKIP));
    if (bad) return NextResponse.json({ error: 'Invalid request' }, { status: 400 });

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    // Before the read, so that nothing recorded after it can be older than the test.
    const started_at = new Date().toISOString();

    if (again) {
      const { data, error } = await supabase
        .from('quiz_items')
        .select('id, question, options, quizzes(lang, document_id, documents(filename))') // NO correct_index
        .in('id', ids);
      if (error) {
        console.error('practice/questions: items read failed', error);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
      }
      const byId = new Map((data ?? []).map((it) => [it.id, it]));
      const items: PracticeItem[] = [];
      for (const id of ids) {
        const it = byId.get(id);
        if (!it?.quizzes?.documents) continue;
        items.push({ id: it.id, question: it.question, options: it.options as string[], lang: it.quizzes.lang, document_id: it.quizzes.document_id, filename: it.quizzes.documents.filename });
      }
      return NextResponse.json({ items, started_at });
    }

    const [documents, quizzes] = await Promise.all([
      supabase.from('documents').select('id, filename').in('id', ids),
      supabase.from('quizzes').select('document_id, lang, quiz_items(id, question, options, position)').in('document_id', ids), // NO correct_index
    ]);
    if (documents.error || quizzes.error) {
      console.error('practice/questions: files read failed', documents.error ?? quizzes.error);
      return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
    const lang = resolveLocale(body.locale);
    const names = new Map((documents.data ?? []).map((d) => [d.id, d.filename]));
    const used = new Set(skip as unknown[]);
    const perFile: { asked: number; items: PracticeItem[] }[] = [];
    for (const id of ids) {
      const quiz = names.has(id) ? quizOf(quizzes.data ?? [], id, lang) : null;
      if (!quiz) continue;
      const left = quiz.quiz_items.filter((it) => !used.has(it.id)).sort((a, b) => a.position - b.position);
      perFile.push({
        asked: quiz.quiz_items.length - left.length,
        items: left.map((it) => ({ id: it.id, question: it.question, options: it.options as string[], lang: quiz.lang, document_id: id, filename: names.get(id)! })),
      });
    }
    // Another test starts with the files the last one asked least.
    perFile.sort((a, b) => a.asked - b.asked);
    // `files`: the chosen files that are still there, so a deleted one leaves the list.
    return NextResponse.json({ items: takeInTurn(perFile.map((f) => f.items), count as number), files: [...names.keys()], started_at });
  } catch (error) {
    console.error('Practice questions API error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

// Server-Timing: db and total ms on every answer (src/lib/server-timing.ts).
export const POST = withServerTiming(handlePOST);
