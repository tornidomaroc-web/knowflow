import type { SupabaseClient } from '@supabase/supabase-js';
import { sweepPrefix, type SweepResult } from './account-deletion/storage';
import { DOCUMENTS_BUCKET } from './storage-key';

/**
 * Delete ONE subject: its stored files, then its row and everything beneath
 * it. Big item 6b, PR 1 (server only).
 *
 * THE ORDER IS THE DESIGN, as in `material-deletion.ts` and
 * `account-deletion/orchestrate.ts`.
 *
 *   1. ownership      -- read under the student's own session (RLS) AND
 *                        filtered on user_id. No row: 404, nothing else runs.
 *                        The subject id used from here on is the ROW's, never
 *                        the URL's.
 *   2. the files      -- every folder of the student's whose name is this
 *                        subject's id in any letter case (R9, below), swept
 *                        with the service role: list, remove, list again. Any
 *                        error or any survivor aborts with every row intact
 *                        and nothing counted. A retry is safe.
 *   3. the rows       -- `delete_subject(p_user, p_kb)` with the service role
 *                        (20261205_subject_delete_ledger.sql): in ONE
 *                        transaction it locks the row, records today's kept
 *                        uploads and this month's conversations it removes in
 *                        usage_counters (so no used allowance comes back),
 *                        deletes the row filtered on id AND owner, and counts
 *                        the tree beneath it before and after (it raises, and
 *                        undoes everything, if one row is left).
 *   4. late files     -- the same sweep again. A file uploaded between steps
 *                        2 and 3 (an upload whose subject check passed before
 *                        the delete) is removed here; a survivor is logged
 *                        (`kf-storage-left`) and never fails the request, which
 *                        already did what the student asked.
 *
 * WHY THE FILES GO FIRST. The row is the only thing that tells the student the
 * folder exists. Rows first and a failed sweep leaves files nothing shows,
 * until account deletion sweeps the whole user. Files first and a failed row
 * delete leaves a subject whose files are gone: no code reads a stored file
 * back after the upload, and a retry finishes the job.
 *
 * R9, THE KEY'S LETTER CASE. Until the 6b follow-up, /api/ingest and
 * /api/page-read took `kb_id` as the client sent it, and `ownDocumentKey`
 * accepts a subject id in any case, so a file can sit under
 * `{uid}/{KB-ID-IN-CAPITALS}/...` while the row holds the lower-case id
 * (Postgres compares uuids without regard to case). Storage keys are
 * case-sensitive. Both routes now lower-case the id first, but the folders
 * made before stay where they are. So the student's own top folder is listed,
 * one level, and every folder whose name lower-cases to this subject's id is
 * swept: both casings and any mixture, files without a row included.
 *
 * NOT TOUCHED: the camera's `{uid}/page-photos/` (not bound to a subject; the
 * page reader and its stale sweep remove them), `study_events` (the streak),
 * `ai_spend` (the 30-day AI allowance) and every daily counter.
 *
 * Self-contained like `material-deletion.ts`: it imports types, the sweep and
 * a constant, so a scripted client can exercise it with no database.
 */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LOWER_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Supabase `list()` caps a page; page explicitly rather than trusting a default. */
const LIST_PAGE = 100;

/** Rows beneath the subject, as `delete_subject` counted them. */
export interface SubjectTreeCounts {
  documents: number;
  chunks: number;
  quizzes: number;
  quiz_items: number;
  quiz_mistakes: number;
  conversations: number;
  messages: number;
}

export interface SubjectDeletionEvidence {
  /** The folders swept: the subject's id as each was found in storage. */
  folders: string[];
  /** Files removed before the rows went. */
  filesRemoved: number;
  /** Files removed by the sweep after the rows went (uploaded in between). */
  lateFilesRemoved: number;
  /** Files still there after the late sweep; null when it could not tell. */
  survivors: number | null;
  removedUploads: number;
  removedConversations: number;
  before: SubjectTreeCounts | null;
  after: SubjectTreeCounts | null;
}

export type SubjectDeletionResult =
  | { ok: true; kbId: string; evidence: SubjectDeletionEvidence }
  /** The id in the URL is not a UUID. Nothing was attempted. */
  | { ok: false; stage: 'malformed'; reason: string }
  /** No subject of this student's has this id. Nothing was attempted. */
  | { ok: false; stage: 'not-found'; reason: string }
  /** A read failed before anything was removed. Nothing was attempted. */
  | { ok: false; stage: 'lookup'; reason: string }
  /** The files could not be removed, or could not be proven gone. Every row stands; nothing was counted. */
  | { ok: false; stage: 'storage'; reason: string; remaining: number | null }
  /** The files are gone and the rows stand (the function raised and rolled back). A retry finishes it. */
  | { ok: false; stage: 'row'; reason: string };

/** `strict: false` (register #41): a predicate narrows where `!r.ok` does not. */
export function subjectDeletionFailed(
  r: SubjectDeletionResult
): r is Extract<SubjectDeletionResult, { ok: false }> {
  return !r.ok;
}

function sweepFailed(r: SweepResult): r is Extract<SweepResult, { ok: false }> {
  return !r.ok;
}

/**
 * The subject's folders under `{userId}/`: every folder entry whose name is
 * the subject's id in any letter case. An error message on failure.
 */
export async function subjectFolders(admin: SupabaseClient, userId: string, kbId: string): Promise<string[] | string> {
  const bucket = admin.storage.from(DOCUMENTS_BUCKET);
  const want = kbId.toLowerCase();
  const found: string[] = [];
  let offset = 0;
  for (;;) {
    const { data, error } = await bucket.list(userId, { limit: LIST_PAGE, offset });
    if (error) return error.message;
    if (!data || data.length === 0) break;
    for (const entry of data) {
      if (entry.id === null && entry.name.toLowerCase() === want && UUID_RE.test(entry.name)) found.push(entry.name);
    }
    if (data.length < LIST_PAGE) break;
    offset += data.length;
  }
  return found;
}

/** One shape, not a union: `strict: false` would not narrow one (register #41). */
interface FoldersSwept {
  ok: boolean;
  /** Files removed (before a failure, the ones removed so far). */
  deleted: number;
  reason: string;
  remaining: number | null;
}

/** Sweep each folder; the first failure stops it. */
async function sweepFolders(
  admin: SupabaseClient,
  userId: string,
  folders: string[]
): Promise<FoldersSwept> {
  let deleted = 0;
  for (const folder of folders) {
    const r = await sweepPrefix(admin, `${userId}/${folder}`);
    if (sweepFailed(r)) return { ok: false, deleted, reason: `${folder}: ${r.reason}`, remaining: r.remaining };
    deleted += r.deleted;
  }
  return { ok: true, deleted, reason: '', remaining: 0 };
}

interface DeleteSubjectAnswer {
  deleted?: number;
  removed_uploads?: number;
  removed_conversations?: number;
  before?: SubjectTreeCounts;
  after?: SubjectTreeCounts;
}

export async function deleteSubject(
  session: SupabaseClient,
  admin: SupabaseClient,
  userId: string,
  subjectId: string
): Promise<SubjectDeletionResult> {
  // The user id comes from the session; storage keys hold it in lower case.
  if (!LOWER_UUID_RE.test(userId)) {
    return { ok: false, stage: 'lookup', reason: 'userId is not a lower-case UUID' };
  }
  if (typeof subjectId !== 'string' || !UUID_RE.test(subjectId)) {
    return { ok: false, stage: 'malformed', reason: 'the subject id is not a UUID' };
  }

  // ---- 1. Ownership: RLS and the owner filter both. ----
  const { data: row, error: readError } = await session
    .from('knowledge_bases')
    .select('id')
    .eq('id', subjectId)
    .eq('user_id', userId)
    .maybeSingle();
  if (readError) return { ok: false, stage: 'lookup', reason: readError.message };
  if (!row) return { ok: false, stage: 'not-found', reason: 'no such subject for this user' };
  const kbId = String(row.id).toLowerCase();
  if (!UUID_RE.test(kbId)) return { ok: false, stage: 'lookup', reason: 'the row id is not a UUID' };

  // ---- 2. The files, in every casing of the subject's folder. ----
  const folders = await subjectFolders(admin, userId, kbId);
  if (typeof folders === 'string') {
    return { ok: false, stage: 'storage', reason: `listing the folders failed: ${folders}`, remaining: null };
  }
  const swept = await sweepFolders(admin, userId, folders);
  if (!swept.ok) {
    console.error(JSON.stringify({ tag: 'kf-storage-left', reason: `subject delete: ${swept.reason}`, folder: `${userId}/${kbId}`, count: swept.remaining }));
    return { ok: false, stage: 'storage', reason: swept.reason, remaining: swept.remaining };
  }

  // ---- 3. The rows, the ledger and the witness counts: one transaction. ----
  const { data, error } = await admin.rpc('delete_subject', { p_user: userId, p_kb: kbId });
  if (error) return { ok: false, stage: 'row', reason: `${error.code ?? ''} ${error.message}`.trim() };
  const answer = (data ?? {}) as DeleteSubjectAnswer;
  if (answer.deleted !== 1) {
    return { ok: false, stage: 'row', reason: `delete_subject answered ${JSON.stringify(data)}` };
  }

  // ---- 4. Late files: never fails the request. ----
  let lateFilesRemoved = 0;
  let survivors: number | null = 0;
  const lateFolders = await subjectFolders(admin, userId, kbId);
  if (typeof lateFolders === 'string') {
    survivors = null;
    console.error(JSON.stringify({ tag: 'kf-storage-left', reason: `subject delete, late sweep: ${lateFolders}`, folder: `${userId}/${kbId}`, count: null }));
  } else if (lateFolders.length > 0) {
    const late = await sweepFolders(admin, userId, lateFolders);
    if (late.ok) {
      lateFilesRemoved = late.deleted;
    } else {
      survivors = late.remaining;
      console.error(JSON.stringify({ tag: 'kf-storage-left', reason: `subject delete, late sweep: ${late.reason}`, folder: `${userId}/${kbId}`, count: late.remaining }));
    }
  }

  return {
    ok: true,
    kbId,
    evidence: {
      folders,
      filesRemoved: swept.deleted,
      lateFilesRemoved,
      survivors,
      removedUploads: answer.removed_uploads ?? 0,
      removedConversations: answer.removed_conversations ?? 0,
      before: answer.before ?? null,
      after: answer.after ?? null,
    },
  };
}
