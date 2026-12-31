import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import Anthropic from '@anthropic-ai/sdk';
import { enforceLimit } from '@/lib/rate-limit';
import { resolveLocale } from '@/lib/i18n';
import { platformFromRequest } from '@/lib/platform';
import { AI_CONSENT_REFUSAL, aiConsentRefusalMessage, hasAiConsent } from '@/lib/ai-consent';
import { recordStudyEvent } from '@/lib/study-events';
import { usageTokens } from '@/lib/usage-cost';
import { modelUsd } from '@/lib/ai-allowance';
import { responseBilled } from '@/lib/page-reader';
import { checkAiAllowance, recordAiSpend } from '@/lib/ai-allowance-server';
import { documentHoldUsd } from '@/lib/free-ceiling';
import { NO_HOLD, openFreeHold } from '@/lib/free-ceiling-server';
import { withServerTiming } from '@/lib/server-timing';
import { keptSummariesToday, SUMMARY_NOT_COUNTED } from '@/lib/summary-allowance';
import { utcDayStart } from '@/lib/upload-allowance';
import { summaryToSave, unreadNoteForSummary } from '@/lib/unread-mark';

// Claude Haiku 5.5, MEASURED against Haiku 4.5 before it was chosen (big item 7
// run 2, 2026-12-07, arm S55c: 24 of 24 summaries passed, 0 truncated, 0 errors;
// Arabic p50 4.2 s against 8.7 s, English 2.6 s against 3.4 s; about an eighth of
// the price). THIS ROUTE ONLY: /api/agent (answers) and /api/quiz/generate stay
// on Haiku 4.5, each with its own model constant, so one revert of this file
// moves summaries back and touches nothing else. The call below sends the same
// system prompt and user turn as before, byte for byte, with thinking disabled
// (the form /api/page-read already uses, src/lib/page-reader-server.ts) and a
// ceiling raised for this model's tokenizer; everything downstream prices and
// logs by this constant, never by a hard-coded card.
const SUMMARY_MODEL = 'claude-haiku-5-5';

// Input cap, in CHARACTERS, so it does not move when the model's tokenizer does.
// 120,000 Arabic characters is about 84,000 Haiku 4.5 tokens (0.70 tokens a
// character, measured: 9,581 input tokens for the 13,421-character #94 document,
// system prompt included) and about 110,000 Haiku 5.5 tokens at the 1.3x factor
// below — far inside either model's context window, but over the 100,000-token
// line where Haiku 5.5's price card changes (see the worst case below). A
// document longer than this is summarized from its first INPUT_CHAR_CAP chars and
// the result is honestly flagged partial — NEVER a silent truncation.
const INPUT_CHAR_CAP = 120_000;

// Thin-content guard (fabrication safeguard, code layer): below this many
// non-whitespace chars there isn't enough real source to summarize. We refuse in
// code rather than pay for — and risk a padded/fabricated — model call. A model
// asked to "summarize almost nothing" is exactly where invention happens.
const MIN_CONTENT_CHARS = 200;

// THE PROMPT SETS THE LENGTH; THE CEILING IS A SAFETY CEILING, NOT A BUDGET
// (register #114; 2026-12-16). The old ceiling was a bare 1024 with no length in
// the prompt, and on 2026-09-24 an Arabic summary of a 13,421-char document hit
// it mid-word and was saved that way. So the prompt states a word budget
// (SUMMARY_WORD_BUDGET: a summary read in three or four minutes).
// The model is the only thing holding that budget, and on a long document it
// does not: on 2026-12-16 one student's Arabic summary reached the old ceiling
// of 4,329 tokens twice (about 1,000 Arabic words at the rate below, 1.7x the
// budget). That ceiling had been derived from the budget (600 x 3.7 x 1.3 x 1.5)
// and validated only on documents of at most 1,738 input tokens.
//   - 4.27 Arabic tokens a word: MEASURED on claude-haiku-5-5, the median of
//     12 Arabic summaries in big item 7's study run 2, arm S55c (max 4.47).
//     The old derivation used 3.7 (Haiku 4.5, one production summary) x 1.3
//     (a tokenizer factor that holds for English; measured about 1.05 for
//     Arabic), so 4.81: the two errors largely cancelled.
//   - MAX_SUMMARY_TOKENS = 8,192: about 1,918 Arabic words at 4.27, 3.2x the
//     budget. It is there so a runaway summary cannot run up the bill; it is
//     not expected to bind. A summary that still hits it is refused below,
//     never saved, and that try does not use one of the day's summaries
//     (src/lib/summary-allowance.ts). The overshoot is random, not a property
//     of the document: the same 24,912-character document ran away twice and
//     finished on the third try (about 1,840 output tokens), so the student is
//     told to try again now, never to split the file.
// WORST CASE PER SUMMARY at the 120,000-character input cap, on Haiku 5.5's card
// (src/lib/ai-allowance.ts): the prompt is about 110,000 tokens, which is OVER
// that card's 100,000-token line, so the LONG card prices it — about $0.055 in
// (110,000 at $0.50/MTok) + $0.020 out (8,192 at $2.50/MTok), about $0.076. A
// typical one is far smaller: the #94 document (13,421 characters) measured
// $0.015891 on Haiku 4.5 and prices at about $0.0021 here, on the short card;
// the ceiling changes only what a summary that runs long can cost. Nothing in
// the code needs to know which card applies — modelUsd picks it from the
// response's own token counts — but the long card IS reachable from this route,
// which is why it is written down.
// scripts/verify-summary-not-counted.mjs holds this ceiling, the refusal and
// the day's count; scripts/verify-summary-cutoff.mjs holds the ceiling to the
// budget and scripts/verify-summary-model.mjs the model and both cards.
const SUMMARY_WORD_BUDGET = 600;
const MAX_SUMMARY_TOKENS = 8192;

// Belt-and-suspenders plain-text safety net. The summary is rendered as literal
// text (whitespace-pre-wrap, no Markdown renderer) and is permanent once stored
// (generate-once, no regenerate; register #26), so a single stray marker would
// stick forever. We therefore strip only UNAMBIGUOUS Markdown before persisting
// and deliberately leave real content untouched:
//   - **bold**/__bold__ -> inner text (paired markers only; a lone `*` is kept,
//     and `__` is word-boundary guarded so snake_case like my__var__x survives)
//   - a leading "# ".."###### " heading marker at the start of a line -> removed
//     (requires whitespace after the hashes, so "C#" and "#1" are NOT touched)
function stripStrayMarkdown(text: string): string {
  return text
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/(?<!\w)__(.+?)__(?!\w)/g, '$1')
    .replace(/^[ \t]*#{1,6}[ \t]+/gm, '')
    .trim();
}

// Fabrication safeguard (prompt layer): a strict, source-tying instruction. The
// user turn wraps the source in a <document> block and this system prompt binds
// the model to it, prefers brevity over padding, and gives an explicit
// thin-content escape so the honest move is never to invent.
const SYSTEM_INSTRUCTIONS = `You are KnowFlow's study-summary writer. You write a faithful summary of ONE study document for a student.

Rules:
- Summarize ONLY what is inside the <document> block in the user message. It is your sole source of truth.
- Never add facts, examples, numbers, or conclusions that are not in the document. If it is not in the document, it does not go in the summary.
- Write your summary in the language specified in the user message below, regardless of the document's own language.
- Output PLAIN TEXT only. Do NOT use any Markdown formatting: no ** for bold, no * for italics, no # headings, no backticks, and no bullet characters. Write in plain sentences and paragraphs.
- Prefer brevity. Cover the document's actual key points and then stop — do NOT pad to a target length. A short document gets a short summary.
- Keep the whole summary to at most ${SUMMARY_WORD_BUDGET} words. For a long document, cover every major part briefly within that limit rather than covering the first parts in detail and running out. End on a complete sentence.
- If the document is too thin or has no real content to summarize, say that plainly in one sentence instead of inventing material.
- Output the summary text only — no preamble such as "Here is a summary".`;

async function handlePOST(request: Request) {
  // The Free daily ceiling: what this request set aside, settled in `finally`.
  let hold = NO_HOLD;
  try {
    const { document_id, locale } = await request.json();
    if (!document_id || typeof document_id !== 'string') {
      return NextResponse.json({ error: 'Missing document_id' }, { status: 400 });
    }
    // Fail-closed whitelist: the summary follows the APP UI language, never the
    // document's language. Any value that is not a locale this app has collapses
    // to the default, Arabic (register #83 (c)), so a raw
    // client string can never reach the prompt. (Only the concrete directive
    // built from `lang` is interpolated, never `locale` itself.)
    const lang = resolveLocale(locale);

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    // Ownership is enforced by RLS: this select returns the row only if the
    // document belongs to a knowledge base the caller owns (the "manage own
    // documents" policy). A missing OR not-owned row both come back null → 404,
    // which is also the right behavior (never leak that a doc exists).
    const { data: doc, error: docErr } = await supabase
      .from('documents')
      .select(
        'id, status, markdown_content, summary, summary_generated_at, summary_model, summary_is_partial'
      )
      .eq('id', document_id)
      .maybeSingle();

    if (docErr) {
      console.error('summarize: document fetch failed', docErr);
      return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
    if (!doc) return NextResponse.json({ error: 'Document not found' }, { status: 404 });

    // Generate-once, read-many — the primary cost control. If a summary already
    // exists, return it WITHOUT another Claude call or counter increment.
    if (doc.summary) {
      return NextResponse.json({
        summary: doc.summary,
        is_partial: doc.summary_is_partial ?? false,
        generated_at: doc.summary_generated_at,
        model: doc.summary_model,
        cached: true,
      });
    }

    // Only a fully-processed document has usable text.
    if (doc.status !== 'ready') {
      return NextResponse.json(
        { error: 'This material is still processing. Try again once it is ready.' },
        { status: 409 }
      );
    }

    // Code-layer fabrication guard: never call the model on empty/near-empty
    // content. Runs BEFORE enforceLimit so a no-op request doesn't burn a counter.
    const content = (doc.markdown_content ?? '').trim();
    if (content.replace(/\s/g, '').length < MIN_CONTENT_CHARS) {
      return NextResponse.json(
        { error: 'There is not enough text in this material to summarize.' },
        { status: 422 }
      );
    }

    // Apple 5.1.2(i) (src/lib/ai-consent.ts): the material's text goes to
    // Anthropic only with the student's permission. After the cached branch
    // above (re-reading a summary sends nothing) and before the counter.
    if (!hasAiConsent(user)) {
      return NextResponse.json(
        { error: aiConsentRefusalMessage(lang), code: AI_CONSENT_REFUSAL },
        { status: 403 }
      );
    }

    // B7 cost guard: dedicated daily summary cap, placed IN FRONT of the paid
    // Claude call so a denial short-circuits before any cost. The 'summary' kind
    // is its own counter, so a whole-document summary never drains the query cap.
    // (The atomic increment happens before the paid work, as in /api/agent and
    // /api/ingest. The day's cap counts SAVED summaries, so a failed try does
    // not use one of them; the counter bounds every try: summary-allowance.ts.)
    // The AI allowance (src/lib/ai-allowance.ts), before the daily counter:
    // at the ceiling nothing is counted, sent or recorded.
    const allowance = await checkAiAllowance(user.id, lang);
    if (!allowance.allowed) {
      return NextResponse.json({ error: allowance.error, code: allowance.code }, { status: allowance.status });
    }

    // Long-document handling: single pass within the input cap. If the source is
    // larger we summarize its first INPUT_CHAR_CAP chars and mark the result
    // partial — an explicit, surfaced label (see summary_is_partial), never a
    // silent cut. The model is also told it is seeing only the first part.
    const isPartial = content.length > INPUT_CHAR_CAP;
    const sourceText = isPartial ? content.slice(0, INPUT_CHAR_CAP) : content;

    // The daily ceilings of the Free accounts, all together and this one (src/lib/free-ceiling.ts),
    // before the counter too: a refused summary is not one of the day's tries.
    const ceiling = await openFreeHold(user.id, allowance.tier, lang, platformFromRequest(request), documentHoldUsd(SUMMARY_MODEL, sourceText, MAX_SUMMARY_TOKENS), 'summary');
    if (!ceiling.allowed) {
      return NextResponse.json({ error: ceiling.error, code: ceiling.code }, { status: ceiling.status });
    }
    hold = ceiling.hold;

    // Today's SAVED summaries are the day's count; a try that was not saved
    // (the ceiling, a refusal, a failed call) is not one of them. The atomic
    // counter still takes every try, held to the attempt ceiling
    // (src/lib/summary-allowance.ts). RLS limits the read to the caller's own.
    const keptSummaries = async () => {
      const { data, error } = await supabase
        .from('documents')
        .select('summary_generated_at')
        .gte('summary_generated_at', utcDayStart().toISOString());
      return error ? null : keptSummariesToday(data);
    };
    const limit = await enforceLimit(user.id, 'summary', lang, platformFromRequest(request), keptSummaries);
    if (!limit.allowed) {
      return NextResponse.json({ error: limit.error, code: limit.code }, { status: limit.status });
    }

    // Every 502 below is a try that was not saved. It carries
    // SUMMARY_NOT_COUNTED only when the server knows the try did not use one
    // of the day's summaries and the next one is allowed (enforceLimit read
    // today's saved summaries); otherwise no code, and the section keeps the
    // old "try again shortly" line, as before this change.
    const unsavedTry = () =>
      NextResponse.json(
        {
          error: 'Could not generate a summary right now. Please try again shortly.',
          ...(limit.unsavedNotCounted ? { code: SUMMARY_NOT_COUNTED } : {}),
        },
        { status: 502 }
      );

    const partialNote = isPartial
      ? '\n\nNote: this is only the FIRST PART of a longer document. Summarize just the part provided below; do not guess at the rest.'
      : '';

    // Concrete language directive (dynamic, per request) so the cached system
    // block stays constant and does not fork per locale. Placed BEFORE the
    // <document> block as a standalone instruction sentence, so the model never
    // mistakes it for content to summarize. It also explicitly covers the
    // cross-language case (e.g. Arabic UI over an English document).
    const langDirective =
      lang === 'ar'
        ? 'Write the summary in Arabic (العربية), even if the document itself is written in another language such as English. Translate the meaning faithfully into Arabic; do not leave sentences in the source language.'
        : 'Write the summary in English, even if the document itself is written in another language such as Arabic. Translate the meaning faithfully into English; do not leave sentences in the source language.';

    const userTurn = `${langDirective}\n\nSummarize the following study document.${partialNote}${unreadNoteForSummary(sourceText)}\n\n<document>\n${sourceText}\n</document>`;

    const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY || '' });

    let summaryText = '';
    let stopReason: string | null = null;
    try {
      const resp = await hold.paid(anthropic.messages.create({
        model: SUMMARY_MODEL,
        max_tokens: MAX_SUMMARY_TOKENS,
        // Extended thinking off, as the measured arm sent it and as
        // /api/page-read already does: a summary needs no reasoning budget, and
        // thinking tokens are billed as output.
        thinking: { type: 'disabled' },
        system: [
          {
            type: 'text',
            text: SYSTEM_INSTRUCTIONS,
            cache_control: { type: 'ephemeral' },
          },
        ],
        messages: [{ role: 'user', content: userTurn }],
      }));
      summaryText = resp.content
        .map((b) => (b.type === 'text' ? b.text : ''))
        .join('')
        .trim();
      stopReason = resp.stop_reason;

      // ONE `kf-usage` LINE PER CALL, the same tag and token fields `/api/agent`
      // writes, so a summary's real cost is MEASURED rather than derived (register
      // #80's unit costs never were). Logged HERE, right after the call returns
      // and before any check on the text, because an empty or rejected summary
      // was still billed. Counts and ids only: no document text, no summary text.
      const tokens = usageTokens(resp.usage);
      // Priced on the card of the model this route sent (modelUsd).
      const usd = modelUsd(SUMMARY_MODEL, tokens);
      // The AI allowance: billed, so recorded, before any check on the text.
      // A refusal before any output is billed only in some categories
      // (responseBilled, src/lib/page-reader.ts); an unbilled one records 0.
      // SDK 0.39 types neither the `refusal` stop reason nor `stop_details`.
      const billed = responseBilled(resp as unknown as Parameters<typeof responseBilled>[0]);
      hold.add(billed ? usd : 0);
      await recordAiSpend(user.id, 'summary', billed ? usd : 0);
      console.log(
        JSON.stringify({
          tag: 'kf-usage',
          route: 'summarize',
          model: SUMMARY_MODEL,
          user_id: user.id,
          document_id,
          locale: lang,
          ...tokens,
          stop_reason: resp.stop_reason,
          // Whether MAX_SUMMARY_TOKENS cut the summary off.
          truncated: resp.stop_reason === 'max_tokens',
          source_chars: sourceText.length,
          is_partial: isPartial,
          output_chars: summaryText.length,
          usd,
        })
      );
    } catch (e) {
      console.error('summarize: Claude call failed', e);
      return unsavedTry();
    }

    // ONLY A SUMMARY THE MODEL FINISHED IS EVER SAVED (register #114). A stored
    // summary is final (register #26: generate-once, no regenerate path), so
    // saving an unfinished one locks the student out of a whole summary for good.
    // `end_turn` is the only stop that means "done": `max_tokens` is the ceiling
    // cutting it off, and any other reason (a refusal, a pause) is not a finished
    // summary either. A try that is not saved does not use one of the day's
    // summaries (the day's count is today's SAVED summaries, see enforceLimit
    // above), and the 502 says so when the server knows it (unsavedTry). A
    // `max_tokens` stop is the model overshooting its word budget at random,
    // not a document too long for one summary: a retry can finish. The
    // `kf-usage` line above has already recorded the spend and
    // `truncated`; this tagged line makes the refusal findable without matching
    // prose. The spend row stays: the call was billed, and the 30-day allowance
    // is what bounds a document that fails every time.
    if (stopReason !== 'end_turn') {
      console.error(
        `[summary-incomplete] not saved: stop_reason=${stopReason} document_id=${document_id} locale=${lang}`
      );
      return unsavedTry();
    }

    // Runs once, on the value that gets stored (permanent). If stripping leaves
    // nothing, the empty-response guard below fires the same 502 as an empty
    // model reply, which is the correct fail-safe (never persist a blank).
    // A sentence that carries the page reader's "[?]" goes too (src/lib/unread-mark.ts).
    summaryText = summaryToSave(stripStrayMarkdown(summaryText), sourceText);

    if (!summaryText) {
      // Empty model output — do not persist an empty summary (that would poison
      // the generate-once cache with a blank).
      return unsavedTry();
    }

    const generatedAt = new Date().toISOString();
    const { error: updErr } = await supabase
      .from('documents')
      .update({
        summary: summaryText,
        summary_generated_at: generatedAt,
        summary_model: SUMMARY_MODEL,
        summary_is_partial: isPartial,
      })
      .eq('id', document_id);

    if (updErr) {
      console.error('summarize: persist failed', updErr);
      return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }

    // P5.2 study event. This is the LAST statement before the success response, and
    // every failure mode is already behind us: the 400, the 401, the 404, the
    // still-processing 409, the thin-content 422, the rate-limit denial, the two
    // 502s (Claude threw / returned empty), and the persist 500. A summary that
    // 502s did not generate a summary and must not feed a streak.
    //
    // NOT on the cached branch above (`if (doc.summary)`, which returns
    // `cached: true` without a Claude call). Re-reading a summary you generated last
    // week is `summary_read`, and that kind was deliberately excluded from the union
    // — admitting it would make the streak farmable by opening a page. This emit
    // fires once, on the request that actually generated the text.
    //
    // Fails open: a lost event never costs the student their summary.
    await recordStudyEvent(supabase, 'summary_generated');

    return NextResponse.json({
      summary: summaryText,
      is_partial: isPartial,
      generated_at: generatedAt,
      model: SUMMARY_MODEL,
      cached: false,
    });
  } catch (error) {
    console.error('Summarize API error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  } finally {
    await hold.close();
  }
}

// Server-Timing: db and total ms on every answer (src/lib/server-timing.ts).
export const POST = withServerTiming(handlePOST);
