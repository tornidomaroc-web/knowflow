/**
 * THE SUBJECT A SCAN MAKES FOR ITSELF (camera first on the empty home).
 * Server only: POST /api/page-read is its one caller.
 *
 * In the iOS app a student with no subject can photograph pages before any
 * subject exists. The phone mints the subject's id once per screen and sends
 * it as `kb_id` with `new_subject: true`; the route makes the subject under
 * that id ONLY when it holds text to save, right before the shared ingestion.
 * So a cancelled camera, "Not now", photos that did not arrive, a refused
 * allowance or upload and pages nobody could read all leave NO subject behind,
 * and none of the student's places is used.
 *
 * ONE ID, ONE SUBJECT. Every try of the same screen names the same id, so a
 * second try after a lost answer, with the same pages or others, goes into the
 * subject the first one made, never into a second one. Whatever an insert
 * answers (a twin was first, 23505 or, at the last free place, KF001; or its
 * own answer was lost), the row is read back under the student's session, and
 * the request goes on if it is there.
 *
 * THE LIMIT. The route asks `checkKBLimit` before anything is spent, and the
 * insert is written with the student's session, so the database's trigger
 * (KF001, 20261221_subject_limit.sql) has the last word, as on the new-subject
 * form and in /api/sample. Both refusals are the approved in-app sentence
 * (`dashboard.newKb.errorLimitApp`, no plan named), never a database message.
 */
import type { createClient } from '@/lib/supabase/server';
import { FREE_LIMITS, subjectLimitRefusal } from '@/lib/limits';
import { deleteOwnNewSubject } from '@/lib/document-storage-server';
import { useTranslation as dictionaryFor, type Locale } from '@/lib/i18n';

type SessionClient = Awaited<ReturnType<typeof createClient>>;

/** `code` of the 403 when the account holds its limit of subjects, as POST /api/sample answers it. */
export { SAMPLE_SUBJECT_LIMIT as SUBJECT_LIMIT_REFUSAL } from '@/lib/sample-file';

/** The approved sentence for that refusal inside the app, for every tier. */
export function cameraSubjectLimitMessage(locale: Locale, limit: number): string {
  return dictionaryFor(locale).dashboard.newKb.errorLimitApp.replace('{limit}', String(limit));
}

export type CameraSubject =
  /** The subject is there. `created`: this request made it (and may undo it). */
  | { kind: 'ready'; created: boolean }
  /** The database's own limit refused it, at `limit`. */
  | { kind: 'limit'; limit: number }
  | { kind: 'failed' };

/** Make the subject `id` for this student, or find the one an earlier try made under the same id. */
export async function createCameraSubject(supabase: SessionClient, userId: string, id: string, locale: Locale): Promise<CameraSubject> {
  const { error } = await supabase.from('knowledge_bases').insert({
    id,
    user_id: userId,
    name: dictionaryFor(locale).dashboard.upload.camera.subjectName,
    description: null,
    // Not known: the pages can be in either language, whatever the app's is.
    language: 'both',
  });
  if (!error) return { kind: 'ready', created: true };
  const limit = subjectLimitRefusal(error, FREE_LIMITS.knowledge_bases);
  // RLS answers only the student's own row.
  const { data, error: unread } = await supabase.from('knowledge_bases').select('id').eq('id', id).maybeSingle();
  // A coded refusal means another request made it; no such code, this one did and lost the answer.
  if (data) return { kind: 'ready', created: limit === null && error.code !== '23505' };
  if (limit !== null) return { kind: 'limit', limit };
  console.error('Camera subject not created:', error.message);
  // It may be there and nobody could say: an empty one is not left behind.
  if (unread && error.code !== '23505') await undoCameraSubject(supabase, userId, id);
  return { kind: 'failed' };
}

/**
 * Nothing was saved into the subject this request made: take it away again.
 * Not when it holds any material (another try of the same screen may have put
 * one there meanwhile) or when that cannot be read: an empty subject is a
 * smaller harm than a deleted material. Never throws.
 */
export async function undoCameraSubject(supabase: SessionClient, userId: string, id: string): Promise<void> {
  try {
    const { count, error } = await supabase.from('documents').select('*', { count: 'exact', head: true }).eq('kb_id', id);
    if (error || count !== 0) return;
    await deleteOwnNewSubject(userId, id);
  } catch (e) {
    console.error('Camera subject not undone:', e instanceof Error ? e.message : String(e));
  }
}
