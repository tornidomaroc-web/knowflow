import { NextResponse, type NextRequest } from 'next/server';
import { createClient as createServerClient } from '@/lib/supabase/server';
import { createClient } from '@supabase/supabase-js';
import { deleteSubject, subjectDeletionFailed } from '@/lib/subject-deletion';

// Big item 6b, PR 1: a Pro subject holds up to 200 materials, so the two
// storage sweeps list and remove in pages of 100; 60 s leaves room for them.
export const maxDuration = 60;

/**
 * DELETE /api/subjects/[id]: delete one of the student's subjects, with its
 * materials, their files, summaries and quizzes, its conversations, and the
 * mistakes from its quizzes. The order and why: `src/lib/subject-deletion.ts`.
 *
 * Answers (Cache-Control: no-store):
 *   200 { deleted: true }                 done
 *   400 { error: 'BadRequest' }           the id is not a UUID; nothing ran
 *   401 { error: 'Unauthorized' }         no session
 *   404 { error: 'NotFound' }             not one of this student's subjects
 *                                         (missing or someone else's); nothing ran
 *   500 { error: 'DeletionFailed', stage } `lookup` or `storage`: nothing was
 *                                         deleted; `row`: the files are gone and
 *                                         the rows stand. A retry is safe in every case.
 */
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id } = await params;

  const admin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );

  const result = await deleteSubject(supabase, admin, user.id, id);

  // ONE STRUCTURED LINE PER ATTEMPT, like `kf-material-delete`. Ids and counts
  // only: no subject name, no file name (the student's own words).
  console.log(
    JSON.stringify({
      tag: 'kf-subject-delete',
      user_id: user.id,
      subject_id: subjectDeletionFailed(result) ? id : result.kbId,
      ok: result.ok,
      ...(subjectDeletionFailed(result)
        ? { stage: result.stage, reason: result.reason }
        : { evidence: result.evidence }),
    })
  );

  const headers = { 'Cache-Control': 'no-store' };

  if (!subjectDeletionFailed(result)) {
    return NextResponse.json({ deleted: true }, { headers });
  }
  if (result.stage === 'malformed') {
    return NextResponse.json({ error: 'BadRequest' }, { status: 400, headers });
  }
  if (result.stage === 'not-found') {
    return NextResponse.json({ error: 'NotFound' }, { status: 404, headers });
  }
  return NextResponse.json({ error: 'DeletionFailed', stage: result.stage }, { status: 500, headers });
}
