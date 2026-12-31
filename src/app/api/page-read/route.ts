import { after, NextResponse } from 'next/server';
import Anthropic from '@anthropic-ai/sdk';
import { createClient } from '@/lib/supabase/server';
import { checkDocumentLimit, checkKBLimit } from '@/lib/limits-server';
import { SUBJECT_FILES_REFUSAL } from '@/lib/limits';
import { enforceUploadLimit } from '@/lib/rate-limit';
import { defaultLocale, resolveLocale, type Locale } from '@/lib/i18n';
import { platformFromRequest } from '@/lib/platform';
import { AI_CONSENT_REFUSAL, aiConsentRefusalMessage, hasAiConsent, PAGE_READ_CONSENT_VERSION } from '@/lib/ai-consent';
import { subjectMaterialsMessage, TEMPORARILY_UNAVAILABLE, uploadRefusalMessage } from '@/lib/limit-messages';
import { checkAiAllowance } from '@/lib/ai-allowance-server';
import { pagesHoldUsd } from '@/lib/free-ceiling';
import { NO_HOLD, openFreeHold } from '@/lib/free-ceiling-server';
import { ingestMaterial, todaysKeptUploads, type IngestTrace } from '@/lib/ingest-material';
import { renamedFilename, renameRefused } from '@/lib/material-name';
import { isOverUploadLimit } from '@/lib/upload-limits';
import {
  arrivalLine,
  checkPhotoKeys,
  PAGE_BATCH_CLAIM_NAME,
  PAGE_BATCH_GONE,
  PAGE_BATCH_TAKEN,
  PAGE_PHOTO_FOREIGN,
  PAGE_READ_ANSWER_MARGIN_MS,
  PAGE_READ_MAX_DURATION_S,
  PAGES_UNREAD,
  pageReadReserveUsd,
  pagesMarkdown,
  type PhotoOutcome,
} from '@/lib/page-reader';
import { claimPageBatch, readPagePhotos, releasePageBatch, removePagePhotos } from '@/lib/page-reader-server';
import { sweepStalePagePhotos } from '@/lib/page-photo-sweep';
import { withServerTiming } from '@/lib/server-timing';
import { cameraSubjectLimitMessage, createCameraSubject, SUBJECT_LIMIT_REFUSAL, undoCameraSubject } from '@/lib/camera-subject';

/**
 * POST /api/page-read: "photograph your pages" (صوّر صفحاتك), the server half.
 * The rules and the reasons are in src/lib/page-reader.ts; this file is the
 * order they run in.
 *
 * BODY (JSON): { kb_id, keys: string[] (1 to 10, in page order), name, locale, new_subject? }
 *   keys  the photos the app uploaded to `{userId}/page-photos/{batchId}/…`
 *   name  the new material's name; it is stored as `<name>.md`, under the same
 *         rules a rename follows (src/lib/material-name.ts).
 *   new_subject  true from the empty home's camera: `kb_id` was minted on the
 *         phone and its subject may not exist. It is made here, under that id,
 *         only once there is text to save (src/lib/camera-subject.ts).
 *
 * ORDER, as in every paid route: the session; the keys, all of them the
 * caller's own, before anything touches storage; the student's permission
 * (Apple 5.1.2(i)); the subject is the caller's and has room; the AI allowance
 * with every photo's worst case reserved (0.0025 USD each); the day's upload
 * counter (one batch is one upload: it becomes one material); only then the
 * photos are downloaded and read. A refusal therefore sends nothing to
 * Anthropic, records nothing in the ledger and costs no upload.
 *
 * EXACTLY ONCE PER BATCH (PAGE_BATCH_CLAIM_NAME in src/lib/page-reader.ts):
 * once the keys are known to be the caller's, the batch is CLAIMED before
 * anything else. A second request for a batch another request holds is
 * answered 409 `page-batch-taken` and touches nothing (no photo read or
 * deleted, nothing counted or spent); a batch whose photos are all gone and
 * that nobody holds is answered 410 `page-batch-gone`. The claim is let go
 * when the request ends with nothing saved.
 *
 * THE PHOTOS ARE SINGLE-USE. From the moment this request holds the batch,
 * they are deleted whatever the answer (refused, failed or read); reading
 * removes them as soon as they are in memory. Keys that are not the caller's
 * are refused before anything is deleted or read.
 *
 * ARRIVAL LOG: one `kf-page-read-arrival` line per request, the server's
 * arrival time and the app's timeline from the query (kf_t, kf_c, kf_s,
 * kf_u, kf_r: whole numbers only, nothing about the student or the pages),
 * so Vercel's log shows how long the request took to arrive.
 *
 * ANSWER: the shared ingestion's answer (src/lib/ingest-material.ts) plus
 * `photos`, one { n, read, code? } per key in order; when no photo could be
 * read, 422 with `code: 'pages-unread'` and nothing saved.
 */
export const runtime = 'nodejs';
// PAGE_READ_MAX_DURATION_S (src/lib/page-reader.ts): the reading deadline
// (120 s) plus the ingestion's share. Next.js reads this export statically, so
// it is a literal here; scripts/verify-page-reader.mjs holds the two equal.
export const maxDuration = 300;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function handlePOST(request: Request) {
  const startedAt = Date.now();
  console.log(JSON.stringify(arrivalLine(request.url, startedAt)));
  // As in /api/ingest: which 500 sentence is true depends on whether the .md
  // file was forwarded to the ingestion service.
  const trace: IngestTrace = { forwarded: false };
  let safeLocale: Locale = defaultLocale;
  // The caller's own photos once their keys are checked: removed in `finally`
  // unless reading already removed them.
  let owned: string[] = [];
  let removed = false;
  // The batch folder, once this request holds its claim.
  let claimedFolder: string | null = null;
  let photos: PhotoOutcome[] | undefined;
  // Camera first: takes away the subject this request made, if nothing was saved into it.
  let undoSubject: (() => Promise<void>) | null = null;
  // The Free daily ceiling: what these pages set aside, settled in `finally`.
  let hold = NO_HOLD;
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const b: Record<string, unknown> = body && typeof body === 'object' ? body : {};
    safeLocale = resolveLocale(b.locale);
    // R9 (big item 6b): lower-cased once, here; the subject read, the cap, the
    // stored file's key and the documents row all use only this value (as
    // /api/ingest does: an upper-case id made a second, case-different folder).
    const kbId = typeof b.kb_id === 'string' && UUID_RE.test(b.kb_id) ? b.kb_id.toLowerCase() : null;
    const named = renamedFilename('pages.md', typeof b.name === 'string' ? b.name : '');
    if (!kbId || !Array.isArray(b.keys) || renameRefused(named)) {
      return NextResponse.json(
        { success: false, error: uploadRefusalMessage(safeLocale, 'request') },
        { status: 400 }
      );
    }

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json(
        { success: false, error: uploadRefusalMessage(safeLocale, 'session') },
        { status: 401 }
      );
    }

    // Every key in the caller's own folder, one batch, at most 10. Nothing is
    // read or deleted for a request that names anyone else's key.
    const batch = checkPhotoKeys(user.id, b.keys);
    if (!batch.ok) {
      const foreign = batch.reason === 'foreign';
      return NextResponse.json(
        { success: false, error: uploadRefusalMessage(safeLocale, 'request'), ...(foreign ? { code: PAGE_PHOTO_FOREIGN } : {}) },
        { status: foreign ? 403 : 400 }
      );
    }
    const folder = batch.folder as string;
    // The claim's own name is never a page.
    if ((batch.names as string[]).includes(PAGE_BATCH_CLAIM_NAME)) {
      return NextResponse.json(
        { success: false, error: uploadRefusalMessage(safeLocale, 'request') },
        { status: 400 }
      );
    }

    // EXACTLY ONCE: the batch is this request's, or it is left alone.
    const claim = await claimPageBatch(folder, batch.names as string[], startedAt);
    if (claim.kind === 'taken') {
      // Another request has this batch (or had it, and may have made the
      // material): nothing here is read, deleted, counted or spent.
      return NextResponse.json(
        { success: false, error: uploadRefusalMessage(safeLocale, 'unconfirmed'), code: PAGE_BATCH_TAKEN },
        { status: 409 }
      );
    }
    if (claim.kind === 'gone') {
      return NextResponse.json(
        { success: false, error: uploadRefusalMessage(safeLocale, 'nothing-saved'), code: PAGE_BATCH_GONE },
        { status: 410 }
      );
    }
    if (claim.kind === 'failed') {
      // Not known to be this request's: fail closed, touch nothing.
      console.error(JSON.stringify({ tag: 'kf-page-batch-claim', note: 'not claimed', error: claim.reason }));
      return NextResponse.json({ success: false, error: TEMPORARILY_UNAVAILABLE[safeLocale] }, { status: 503 });
    }
    claimedFolder = folder;
    owned = b.keys as string[];
    // The caller's OTHER abandoned batches (src/lib/page-photo-sweep.ts), after
    // the answer: never this batch, never anyone else's folder, never a reason
    // for this request to fail or wait.
    const currentBatch = folder.slice(folder.lastIndexOf('/') + 1);
    after(() => sweepStalePagePhotos(user.id, currentBatch));

    // Apple 5.1.2(i) (src/lib/ai-consent.ts): no permission, nothing read. The
    // permission must be the one whose sheet named photos (version 2); a
    // version-1 permission covered text only.
    if (!hasAiConsent(user, PAGE_READ_CONSENT_VERSION)) {
      return NextResponse.json(
        { success: false, error: aiConsentRefusalMessage(safeLocale), code: AI_CONSENT_REFUSAL },
        { status: 403 }
      );
    }

    // The subject must be the caller's (RLS: knowledge_bases is owner-only)
    // BEFORE anything is spent; /api/ingest learns it from the insert, after
    // the upload, which here would be after the pages were paid for.
    const { data: subject, error: subjectError } = await supabase.from('knowledge_bases').select('id').eq('id', kbId).maybeSingle();
    if (subjectError) {
      // Unread is not "not yours": fail closed, as the allowance and the counter do.
      console.error('Subject not read:', subjectError.message);
      return NextResponse.json({ success: false, error: TEMPORARILY_UNAVAILABLE[safeLocale] }, { status: 503 });
    }
    if (!subject && b.new_subject !== true) {
      return NextResponse.json(
        { success: false, error: uploadRefusalMessage(safeLocale, 'request') },
        { status: 404 }
      );
    }

    const subjectLimitAnswer = (limit: number) =>
      NextResponse.json(
        { success: false, error: cameraSubjectLimitMessage(safeLocale, limit), code: SUBJECT_LIMIT_REFUSAL, ...(photos ? { photos } : {}) },
        { status: 403 }
      );
    // Camera first: a subject still to be made needs a free place, asked before anything is spent.
    if (!subject) {
      const room = await checkKBLimit(user.id);
      if (!room.allowed) return subjectLimitAnswer(room.limit);
    }

    // A subject still to be made holds no file.
    const docLimit = subject ? await checkDocumentLimit(kbId, user.id) : null;
    if (docLimit && !docLimit.allowed) {
      return NextResponse.json(
        { error: subjectMaterialsMessage(safeLocale, docLimit.limit, docLimit.tier, platformFromRequest(request)), code: SUBJECT_FILES_REFUSAL },
        { status: 403 }
      );
    }

    // The AI allowance, with every photo's worst case set aside: refused
    // unless the window's spend plus 0.0025 USD per photo stays within the
    // ceiling. Nothing has been counted, sent or recorded yet.
    const allowance = await checkAiAllowance(user.id, safeLocale, pageReadReserveUsd(owned.length));
    if (!allowance.allowed) {
      return NextResponse.json(
        { success: false, error: allowance.error, code: allowance.code },
        { status: allowance.status }
      );
    }

    // The daily ceilings of the Free accounts, all together and this one (src/lib/free-ceiling.ts):
    // the reads and the embedding of their text, before the counter too.
    const ceiling = await openFreeHold(user.id, allowance.tier, safeLocale, platformFromRequest(request), pagesHoldUsd(owned.length), 'pages');
    if (!ceiling.allowed) {
      return NextResponse.json(
        { success: false, error: ceiling.error, code: ceiling.code },
        { status: ceiling.status }
      );
    }
    hold = ceiling.hold;

    // One batch is one upload: it becomes one material.
    const limit = await enforceUploadLimit(user.id, safeLocale, platformFromRequest(request), () => todaysKeptUploads(supabase));
    if (!limit.allowed) {
      return NextResponse.json({ error: limit.error, code: limit.code }, { status: limit.status });
    }

    const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY || '' });
    const result = await readPagePhotos({
      supabase,
      anthropic,
      userId: user.id,
      folder: batch.folder as string,
      names: batch.names as string[],
      keys: owned,
      hold,
    });
    removed = result.photosRemoved;
    photos = result.outcomes;

    if (result.pages.length === 0) {
      return NextResponse.json(
        { success: false, error: uploadRefusalMessage(safeLocale, 'nothing-saved'), code: PAGES_UNREAD, photos },
        { status: 422 }
      );
    }

    // ONE .md file, a heading per photo read, each page's text exactly as the
    // model wrote it, through the one path every material takes.
    const file = new File([pagesMarkdown(result.pages, safeLocale)], (named as { filename: string }).filename, { type: 'text/markdown' });
    // The ingestion service sizes its own limit (MAX_INGEST_BYTES) on every
    // file it receives being within MAX_UPLOAD_BYTES, as /api/ingest checks.
    // Ten pages of at most 3,900 tokens are far below it; held all the same.
    if (isOverUploadLimit(file.size)) {
      console.error(JSON.stringify({ tag: 'kf-page-read-too-much-text', user_id: user.id, bytes: file.size }));
      return NextResponse.json(
        { success: false, error: uploadRefusalMessage(safeLocale, 'too-much-text'), photos },
        { status: 422 }
      );
    }
    // Camera first: the pages have text, so the subject is made now and not
    // before. One an earlier try had made is asked for again: that try may
    // have failed meanwhile and taken it away.
    let there = !!subject;
    if (subject && b.new_subject === true) {
      const { data, error } = await supabase.from('knowledge_bases').select('id').eq('id', kbId).maybeSingle();
      there = !!data || !!error;
    }
    if (!there) {
      const made = await createCameraSubject(supabase, user.id, kbId, safeLocale);
      if (made.kind === 'limit') return subjectLimitAnswer(made.limit);
      if (made.kind === 'failed') {
        return NextResponse.json(
          { success: false, error: uploadRefusalMessage(safeLocale, 'nothing-saved'), photos },
          { status: 500 }
        );
      }
      if (made.created) undoSubject = () => undoCameraSubject(supabase, user.id, kbId);
    }
    // What is left of maxDuration, less a margin to answer in: past it the
    // route stops waiting and answers `unconfirmed` (the service still
    // finishes the material) rather than leave the platform to cut it off.
    const left = PAGE_READ_MAX_DURATION_S * 1000 - PAGE_READ_ANSWER_MARGIN_MS - (Date.now() - startedAt);
    const ingested = await ingestMaterial({
      supabase,
      user,
      kbId,
      file,
      fileType: 'md',
      safeLocale,
      trace,
      signal: AbortSignal.timeout(Math.max(1000, left)),
      hold,
    });
    const answer = (await ingested.json().catch(() => ({}))) as Record<string, unknown>;
    return NextResponse.json({ ...answer, photos }, { status: ingested.status });
  } catch (error) {
    console.error('Page read API error:', error);
    return NextResponse.json(
      {
        success: false,
        error: uploadRefusalMessage(safeLocale, trace.forwarded ? 'unconfirmed' : 'nothing-saved'),
        ...(photos ? { photos } : {}),
      },
      { status: 500 }
    );
  } finally {
    await hold.close();
    if (owned.length > 0 && !removed) await removePagePhotos(owned);
    // Nothing was handed to the ingestion service, so nothing was saved: the
    // claim goes (after the photos), and asking again is answered 410.
    if (undoSubject && !trace.forwarded) await undoSubject();
    if (claimedFolder && !trace.forwarded) await releasePageBatch(claimedFolder);
  }
}

// Server-Timing: db and total ms on every answer (src/lib/server-timing.ts).
export const POST = withServerTiming(handlePOST);
