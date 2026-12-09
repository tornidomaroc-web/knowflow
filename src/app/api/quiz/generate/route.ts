import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import Anthropic from '@anthropic-ai/sdk';
import { enforceLimit } from '@/lib/rate-limit';
import { resolveLocale } from '@/lib/i18n';
import { platformFromRequest } from '@/lib/platform';
import { AI_CONSENT_REFUSAL, aiConsentRefusalMessage, hasAiConsent } from '@/lib/ai-consent';
import { usageTokens } from '@/lib/usage-cost';
import { modelUsd } from '@/lib/ai-allowance';
import { responseBilled } from '@/lib/page-reader';
import { checkAiAllowance, recordAiSpend } from '@/lib/ai-allowance-server';
import type { ClientQuizItem, Quiz } from '@/types';
import { withServerTiming } from '@/lib/server-timing';

// A quiz is a single, bounded Haiku call. THIS CONSTANT IS THIS ROUTE'S OWN and
// is deliberately NOT tied to another route's: /api/summarize moved to
// claude-haiku-5-5 on its own measurement (big item 7, PR 3) while answers and
// quizzes stayed on Haiku 4.5, so "the same string as summarize's SUMMARY_MODEL"
// is no longer true and was never a rule — each route is measured and moved by
// itself. Whatever id stands here must have a price card
// (KNOWN_PRICED_MODELS, src/lib/ai-allowance.ts), which
// scripts/verify-model-price.mjs fails the build over.
const QUIZ_MODEL = 'claude-haiku-4-5-20251001';

// Input cap: identical to /api/summarize (~48K tokens ≈ ~120K chars,
// cross-language-safe). A longer document is quizzed from its first
// INPUT_CHAR_CAP chars and the model is told so — NEVER a silent truncation.
const INPUT_CHAR_CAP = 120_000;

// Thin-content guard (fabrication safeguard, code layer): identical threshold to
// /api/summarize. Below this many non-whitespace chars there isn't enough real
// source to quiz on; we refuse in code BEFORE enforceLimit so a no-op request
// doesn't burn a counter or risk a padded/fabricated model call.
const MIN_CONTENT_CHARS = 200;

// Fixed question count. Five is the deliberate default: enough questions for
// meaningful retrieval practice over one document, short enough to keep the JSON
// small (lower truncation risk) and generation cheap. See PR notes for the
// argument. The model is told this count; we do NOT hard-reject a slightly
// different count (a valid 4- or 6-item array is still usable) — we only reject
// malformed items (see validateItems).
const QUIZ_QUESTION_COUNT = 5;

// Answer-option bounds enforced both here (defense in depth) and by the DB
// `quiz_item_valid` CHECK (register #28).
const MIN_OPTIONS = 2;
const MAX_OPTIONS = 5;

// Token headroom on purpose: quiz output is structured JSON, and a truncated
// response is UNPARSEABLE (→ 502, nothing persisted), so headroom against
// truncation keeps a student from paying for a quiz that cannot be saved. 4096
// comfortably covers ~5 MCQs in either language while still bounding cost:
// MEASURED 2026-09-24, five Arabic questions used 916 output tokens. That a cut
// reply is never saved is not left to this argument: scripts/verify-quiz-cutoff.mjs
// cuts a valid reply at every character and drives this handler with each
// (register #114). Keep the parse strict; a "lenient" salvage would break that.
const MAX_QUIZ_TOKENS = 4096;

// Strict-JSON quiz-writer instructions (prompt layer). Kept as a constant so the
// cached system block never forks — the per-request language directive lives in
// the dynamic user turn, exactly as /api/summarize does.
const SYSTEM_INSTRUCTIONS = `You are KnowFlow's quiz writer. You create a multiple-choice quiz that tests a student's understanding of ONE study document.

Rules:
- Base every question ONLY on what is inside the <document> block in the user message. It is your sole source of truth. Never test facts, names, or numbers that are not in the document.
- Create exactly ${QUIZ_QUESTION_COUNT} questions.
- Each question must have between ${MIN_OPTIONS} and ${MAX_OPTIONS} answer options, with EXACTLY ONE correct option.
- Write every question and every option in the language specified in the user message, regardless of the document's own language.
- Output STRICT JSON ONLY: a single JSON array and nothing else. No prose, no explanation, no markdown, no code fences.
- Each array element must be an object with EXACTLY these three keys:
    "question": a string,
    "options": an array of ${MIN_OPTIONS} to ${MAX_OPTIONS} strings,
    "correct_index": an integer, the 0-based index into "options" of the correct answer (0 to options.length - 1).
- Do not add any other keys. Do not number the questions inside the text. Do not mark which option is correct anywhere except via correct_index.`;

// Defensive fence-stripper + array extractor. With the assistant prefill of "["
// the model output is already a bare array continuation, but we still strip any
// stray ```json / ``` fences and clip to the outermost [...] so a trailing stray
// token can't defeat JSON.parse. If the shape is hopeless we return it as-is and
// let JSON.parse throw (→ 502).
function extractJsonArrayText(s: string): string {
  const t = s.replace(/```(?:json)?/gi, '').trim();
  const start = t.indexOf('[');
  const end = t.lastIndexOf(']');
  if (start === -1 || end === -1 || end < start) return t;
  return t.slice(start, end + 1);
}

interface ValidItem {
  question: string;
  options: string[];
  correct_index: number;
}

// All-or-nothing validation. Returns null on ANY violation so the caller can 502
// without persisting a partial quiz. Mirrors (and layers on top of) the DB
// `quiz_item_valid` CHECK: non-empty array, each item has a non-empty question,
// an options array of 2-5 non-empty strings, and an integer correct_index that
// is a valid 0-based index into THAT item's options.
function validateItems(parsed: unknown): ValidItem[] | null {
  if (!Array.isArray(parsed) || parsed.length === 0) return null;
  const out: ValidItem[] = [];
  for (const raw of parsed) {
    if (!raw || typeof raw !== 'object') return null;
    const item = raw as Record<string, unknown>;
    const question = item.question;
    const options = item.options;
    const correctIndex = item.correct_index;

    if (typeof question !== 'string' || question.trim().length === 0) return null;
    if (!Array.isArray(options)) return null;
    if (options.length < MIN_OPTIONS || options.length > MAX_OPTIONS) return null;
    if (!options.every((o) => typeof o === 'string' && o.trim().length > 0)) return null;
    if (
      typeof correctIndex !== 'number' ||
      !Number.isInteger(correctIndex) ||
      correctIndex < 0 ||
      correctIndex >= options.length
    ) {
      return null;
    }

    out.push({
      question: question.trim(),
      options: (options as string[]).map((o) => o.trim()),
      correct_index: correctIndex,
    });
  }
  return out;
}

// Single flat shape (not a discriminated union): the project compiles with
// strict:false, where union narrowing on a boolean discriminant does NOT kick in
// (see LimitResult in rate-limit.ts). On error, `error` is true; otherwise `quiz`
// is the row (or null when none exists) and `items` are its client-safe items.
interface QuizFetchResult {
  error: boolean;
  quiz?: Quiz | null;
  items?: ClientQuizItem[];
}

// Client-safe fetch of an existing quiz + its items. CRITICAL (register #29):
// the item select lists explicit columns and OMITS `correct_index` — the answer
// key never leaves the server. `quiz` is null when none exists.
async function fetchClientQuiz(
  supabase: Awaited<ReturnType<typeof createClient>>,
  documentId: string,
  lang: string
): Promise<QuizFetchResult> {
  const { data: quiz, error: quizErr } = await supabase
    .from('quizzes')
    // `lang` is fetched (not just filtered on) so the returned row satisfies the
    // Quiz type, which now carries the DB-enforced `lang` column. Without it the
    // object would be missing a required field, or a cast would leave `quiz.lang`
    // undefined at runtime.
    .select('id, document_id, generated_at, model, created_at, is_partial, lang')
    .eq('document_id', documentId)
    .eq('lang', lang) // register #31: cache is per (document, language)
    .maybeSingle();

  if (quizErr) {
    console.error('quiz/generate: quiz fetch failed', quizErr);
    return { error: true };
  }
  if (!quiz) return { error: false, quiz: null };

  const { data: items, error: itemsErr } = await supabase
    .from('quiz_items')
    .select('id, quiz_id, question, options, position') // NO correct_index — register #29
    .eq('quiz_id', quiz.id)
    .order('position', { ascending: true });

  if (itemsErr) {
    console.error('quiz/generate: quiz_items fetch failed', itemsErr);
    return { error: true };
  }

  // `lang` comes back as `string` from <Database>; Quiz narrows it to 'ar' | 'en'.
  // Unlike the knowledge_bases/documents casts, this narrowing IS database-backed
  // — the `quizzes_lang_valid` check guarantees the domain — so it is sound, not
  // just an app convention. Type-only: every other field already conforms.
  return { error: false, quiz: quiz as Quiz, items: (items ?? []) as ClientQuizItem[] };
}

async function handlePOST(request: Request) {
  try {
    // 1. Body.
    const { document_id, locale } = await request.json();
    if (!document_id || typeof document_id !== 'string') {
      return NextResponse.json({ error: 'Missing document_id' }, { status: 400 });
    }

    // 2. Fail-closed language whitelist. Questions follow the APP UI language
    //    (register #27), never the document's. Any value that is not a locale
    //    this app has collapses to the default, Arabic (register #83 (c));
    //    only the derived directive is interpolated.
    const lang = resolveLocale(locale);

    // 3. Auth.
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    // 4. RLS-scoped document fetch. Ownership is enforced by the "manage own
    //    documents" policy: a missing OR not-owned row both come back null → 404
    //    (never leak that a document exists).
    const { data: doc, error: docErr } = await supabase
      .from('documents')
      .select('id, status, markdown_content')
      .eq('id', document_id)
      .maybeSingle();

    if (docErr) {
      console.error('quiz/generate: document fetch failed', docErr);
      return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
    if (!doc) return NextResponse.json({ error: 'Document not found' }, { status: 404 });

    // 5. Cache check by EXISTENCE of a quizzes row for this (document, language)
    //    (generate-once per language; register #28's unique(document_id, lang)).
    //    Runs BEFORE enforceLimit so a re-read never charges a quiz credit. The
    //    returned payload is client-safe (no correct_index).
    const cached = await fetchClientQuiz(supabase, document_id, lang);
    if (cached.error) {
      return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
    if (cached.quiz) {
      return NextResponse.json({
        quiz: cached.quiz,
        items: cached.items,
        // Real persisted value (register #29 sibling honesty fix): a cached quiz
        // now reports whether it was generated from only the first part.
        is_partial: cached.quiz.is_partial,
        generated_at: cached.quiz.generated_at,
        model: cached.quiz.model,
        cached: true,
      });
    }

    // 6. Only a fully-processed document has usable text.
    if (doc.status !== 'ready') {
      return NextResponse.json(
        { error: 'This material is still processing. Try again once it is ready.' },
        { status: 409 }
      );
    }

    // 7. Content guard — BEFORE enforceLimit, so a no-op doesn't burn a counter.
    const content = (doc.markdown_content ?? '').trim();
    if (content.replace(/\s/g, '').length < MIN_CONTENT_CHARS) {
      return NextResponse.json(
        { error: 'There is not enough text in this material to make a quiz.' },
        { status: 422 }
      );
    }

    // 7b. Apple 5.1.2(i) (src/lib/ai-consent.ts): the material's text goes to
    //     Anthropic only with the student's permission. After the cached branch
    //     (a stored quiz sends nothing) and before the counter.
    if (!hasAiConsent(user)) {
      return NextResponse.json(
        { error: aiConsentRefusalMessage(lang), code: AI_CONSENT_REFUSAL },
        { status: 403 }
      );
    }

    // 8. B7 cost guard: dedicated daily quiz cap, IN FRONT of the paid Claude
    //    call. The 'quiz' kind is its own counter, so quiz generation never
    //    drains the query or summary caps. The atomic increment happens before
    //    the paid work — the fail-closed cost ceiling is preferred pre-revenue
    //    over a decrement race (register #24).
    // The AI allowance (src/lib/ai-allowance.ts), before the daily counter:
    // at the ceiling nothing is counted, sent or recorded.
    const allowance = await checkAiAllowance(user.id, lang);
    if (!allowance.allowed) {
      return NextResponse.json({ error: allowance.error, code: allowance.code }, { status: allowance.status });
    }

    const limit = await enforceLimit(user.id, 'quiz', lang, platformFromRequest(request));
    if (!limit.allowed) {
      return NextResponse.json({ error: limit.error, code: limit.code }, { status: limit.status });
    }

    // 9. Long-document handling: single pass within the input cap; the model is
    //    told explicitly it is seeing only the first part — never a silent cut.
    const isPartial = content.length > INPUT_CHAR_CAP;
    const sourceText = isPartial ? content.slice(0, INPUT_CHAR_CAP) : content;
    const partialNote = isPartial
      ? '\n\nNote: this is only the FIRST PART of a longer document. Write questions ONLY about the part provided below; do not ask about content that is not shown.'
      : '';

    // Concrete language directive (dynamic, per request) — kept in the user turn
    // so the cached system block does not fork per locale, exactly as summarize.
    const langDirective =
      lang === 'ar'
        ? 'Write every question and every answer option in Arabic (العربية), even if the document itself is written in another language such as English. Translate the meaning faithfully into Arabic; do not leave text in the source language.'
        : 'Write every question and every answer option in English, even if the document itself is written in another language such as Arabic. Translate the meaning faithfully into English; do not leave text in the source language.';

    const userTurn = `${langDirective}\n\nCreate a ${QUIZ_QUESTION_COUNT}-question multiple-choice quiz that tests understanding of the following study document. Output the strict JSON array described in your instructions and nothing else.${partialNote}\n\n<document>\n${sourceText}\n</document>`;

    // 10. Paid Haiku call. Assistant prefill "[" forces a bare JSON array and
    //     suppresses any preamble/fence (the strongest prompt-level reliability
    //     lever short of tool-use — see PR notes). The prefilled "[" is NOT
    //     echoed in the response, so we re-attach it before parsing.
    const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY || '' });

    let completion = '';
    let refused = false;
    try {
      const resp = await anthropic.messages.create({
        model: QUIZ_MODEL,
        max_tokens: MAX_QUIZ_TOKENS,
        system: [
          {
            type: 'text',
            text: SYSTEM_INSTRUCTIONS,
            cache_control: { type: 'ephemeral' },
          },
        ],
        messages: [
          { role: 'user', content: userTurn },
          { role: 'assistant', content: '[' },
        ],
      });
      completion = resp.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
      // SDK 0.39 types neither the `refusal` stop reason nor `stop_details`.
      const answer = resp as unknown as Parameters<typeof responseBilled>[0];
      refused = answer.stop_reason === 'refusal';

      // ONE `kf-usage` LINE PER CALL, the same tag and token fields `/api/agent`
      // writes, so a quiz's real cost is MEASURED rather than derived (register
      // #80). Logged HERE, before the parse, because a quiz that fails
      // validation and is never stored was still billed. Counts and ids only.
      const tokens = usageTokens(resp.usage);
      // Priced on the card of the model this route sent (modelUsd).
      const usd = modelUsd(QUIZ_MODEL, tokens);
      // The AI allowance: billed, so recorded, before any check on the text.
      // A refusal before any output is billed only in some categories
      // (responseBilled, src/lib/page-reader.ts); an unbilled one records 0.
      await recordAiSpend(user.id, 'quiz', responseBilled(answer) ? usd : 0);
      console.log(
        JSON.stringify({
          tag: 'kf-usage',
          route: 'quiz',
          model: QUIZ_MODEL,
          user_id: user.id,
          document_id,
          locale: lang,
          ...tokens,
          stop_reason: resp.stop_reason,
          // Whether MAX_QUIZ_TOKENS cut the JSON off, which would fail the parse.
          truncated: resp.stop_reason === 'max_tokens',
          source_chars: sourceText.length,
          is_partial: isPartial,
          output_chars: completion.length,
          usd,
        })
      );
    } catch (e) {
      console.error('quiz/generate: Claude call failed', e);
      return NextResponse.json(
        { error: 'Could not generate a quiz right now. Please try again shortly.' },
        { status: 502 }
      );
    }

    // 10b. A REFUSAL IS NOT A QUIZ (big item 7, PR 2). The model declined,
    //     before any text or part way through: nothing is parsed or stored,
    //     and the student gets the same retryable 502 as any failed
    //     generation (the client shows quiz.errors.temporary). The daily quiz
    //     credit stays used, as after every failure past enforceLimit
    //     (register #24); the spend was recorded above for what was billed.
    //     Before this the refusal still reached the parse, and failed there.
    if (refused) {
      console.error(`[quiz-refused] not saved: document_id=${document_id} locale=${lang}`);
      return NextResponse.json(
        { error: 'Could not generate a quiz right now. Please try again shortly.' },
        { status: 502 }
      );
    }

    // 11. Defensive parse + validate. Any failure → 502, nothing persisted (never
    //     store a partial/invalid quiz). correct_index is validated in-range here
    //     as defense in depth alongside the DB CHECK.
    let items: ValidItem[] | null = null;
    try {
      const parsed = JSON.parse(extractJsonArrayText('[' + completion));
      items = validateItems(parsed);
    } catch (e) {
      console.error('quiz/generate: JSON parse failed', e);
      items = null;
    }
    if (!items) {
      return NextResponse.json(
        { error: 'Could not generate a valid quiz right now. Please try again shortly.' },
        { status: 502 }
      );
    }

    // 12. Persist. Two inserts (supabase-js has no client-side transaction across
    //     statements; a true fix is a SECURITY DEFINER RPC — deferred, needs a
    //     migration → out of P4.1 scope, see PR notes).
    //     - quizzes first (FK parent). A unique(document_id, lang) violation (23505)
    //       means a concurrent request already generated one for this (document,
    //       language) → treat as cache hit.
    //     - quiz_items next. If they fail, DELETE the just-inserted quiz row so we
    //       never leave an orphan empty quiz (which the step-5 cache check would
    //       then return forever, with no retry possible under the unique index).
    const generatedAt = new Date().toISOString();
    const { data: quizRow, error: quizErr } = await supabase
      .from('quizzes')
      .insert({ document_id, lang, generated_at: generatedAt, model: QUIZ_MODEL, is_partial: isPartial })
      .select('id, document_id, generated_at, model, created_at, is_partial')
      .single();

    if (quizErr) {
      if (quizErr.code === '23505') {
        const raced = await fetchClientQuiz(supabase, document_id, lang);
        if (!raced.error && raced.quiz) {
          return NextResponse.json({
            quiz: raced.quiz,
            items: raced.items,
            is_partial: raced.quiz.is_partial,
            generated_at: raced.quiz.generated_at,
            model: raced.quiz.model,
            cached: true,
          });
        }
      }
      console.error('quiz/generate: quiz insert failed', quizErr);
      return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }

    const itemsToInsert = items.map((it, idx) => ({
      quiz_id: quizRow.id,
      question: it.question,
      options: it.options,
      correct_index: it.correct_index,
      position: idx,
    }));

    const { data: insertedItems, error: itemsErr } = await supabase
      .from('quiz_items')
      .insert(itemsToInsert)
      .select('id, quiz_id, question, options, position'); // NO correct_index — register #29

    if (itemsErr) {
      // Compensating delete — do not leave an orphan empty quiz.
      await supabase.from('quizzes').delete().eq('id', quizRow.id);
      console.error('quiz/generate: quiz_items insert failed', itemsErr);
      return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }

    // 13. Return the fresh quiz WITHOUT correct_index.
    const clientItems = ((insertedItems ?? []) as ClientQuizItem[])
      .slice()
      .sort((a, b) => a.position - b.position);

    return NextResponse.json({
      quiz: quizRow,
      items: clientItems,
      is_partial: isPartial,
      generated_at: generatedAt,
      model: QUIZ_MODEL,
      cached: false,
    });
  } catch (error) {
    console.error('Quiz generate API error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

// Server-Timing: db and total ms on every answer (src/lib/server-timing.ts).
export const POST = withServerTiming(handlePOST);
