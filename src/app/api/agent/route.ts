import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import Anthropic from '@anthropic-ai/sdk';
import { enforceLimit } from '@/lib/rate-limit';
import { giveBackQuestion } from '@/lib/question-count-server';
import { resolveLocale, useTranslation as dictionaryFor, type Locale } from '@/lib/i18n';
import { NO_MATERIAL_REFUSAL, hasAnswerableMaterial } from '@/lib/ask-material';
import { questionTooLongMessage } from '@/lib/limit-messages';
import { MAX_QUESTION_CHARS, QUESTION_TOO_LONG, questionChars } from '@/lib/question-cap';
import { platformFromRequest } from '@/lib/platform';
import { AI_CONSENT_REFUSAL, aiConsentRefusalMessage, hasAiConsent } from '@/lib/ai-consent';
import { embedQuery } from '@/lib/ingestion';
import { modelUsd, queryEmbedSpend } from '@/lib/ai-allowance';
import { checkAiAllowance, recordAiSpend } from '@/lib/ai-allowance-server';
import { PASSAGE_BYTES, PASSAGE_NAME_BYTES, cutBytes, questionHoldUsd } from '@/lib/free-ceiling';
import { NO_HOLD, openFreeHold } from '@/lib/free-ceiling-server';
import { recordStudyEvent } from '@/lib/study-events';
import { SYSTEM_INSTRUCTIONS, buildContextBlock, buildUserTurn } from '@/lib/answer-prompt';
import { knownPages, type KnownPages, type PageKind } from '@/lib/citation-pages';
import { responseBilled } from '@/lib/page-reader';
import { withServerTiming } from '@/lib/server-timing';
import { markRefusal } from '@/lib/ask-failure';

interface MatchedChunk {
  id: string;
  document_id: string;
  chunk_index: number;
  content: string;
  filename: string;
  similarity: number;
}

interface Citation {
  index: number;
  document_id: string;
  chunk_id: string;
  filename: string;
  similarity: number;
  // G2: the chunk's page or slide, null when not known (src/lib/citation-pages.ts).
  page_start: number | null;
  page_end: number | null;
  page_kind: PageKind | null;
}

/**
 * G2: the page columns of the retrieved chunks, by id. match_chunks is not
 * redefined (supabase/migrations/20261106_chunks_pages.sql says why); this
 * second select runs under the same "Users can read own chunks" policy.
 * BEST EFFORT: before the columns exist, or on any error, it returns an empty
 * map and every citation and passage simply has no page, as before G2.
 */
async function chunkPages(
  supabase: Awaited<ReturnType<typeof createClient>>,
  ids: string[]
): Promise<Map<string, KnownPages>> {
  const out = new Map<string, KnownPages>();
  if (!ids.length) return out;
  try {
    const { data, error } = await supabase.from('chunks').select('id, page_start, page_end, page_kind').in('id', ids);
    if (error) {
      console.warn(`[chunk-pages] page columns not read (${error.code ?? 'error'}); answering without pages`);
      return out;
    }
    for (const row of data ?? []) {
      const p = knownPages(row);
      if (p) out.set(row.id, p);
    }
  } catch (e) {
    console.warn('[chunk-pages] page columns not read; answering without pages:', e);
  }
  return out;
}

const MATCH_COUNT = 8;

// The answering model, named once. The rates that price its usage log line moved
// to `@/lib/usage-cost` (#110's PR) so this route, `/api/summarize` and
// `/api/quiz/generate` cannot price the same token differently; the values are
// unchanged. They annotate the log only and never gate behaviour.
const ANSWER_MODEL = 'claude-haiku-4-5-20251001';

/**
 * LEVER 1 - the answer cap, cut 2048 -> 600.
 *
 * Output is priced at 5x input ($5 vs $1 per MTok), so the answer cap is the tail
 * of the cost distribution, not the body of it. Measured against the source
 * before this change: a question whose answer ran to the old 2048 cap cost
 * $0.01449, against $0.00575 for the same question with a ~300-token answer -
 * the cap alone was 2.5x the whole cost of a normal question. SYSTEM_INSTRUCTIONS
 * already ends with "Be concise. Prefer short, direct answers over long ones", so
 * this makes the prompt's own instruction enforceable rather than advisory.
 *
 * 600 IS AN ASSUMPTION AND THIS PR EXISTS TO TEST IT. Every truncation is logged
 * with `truncated: true` below. If the truncation rate is material - and it will
 * be higher in Arabic, which tokenizes to roughly twice as many tokens per
 * character as English - then 600 was the wrong number and the log will say so.
 * Tune it on that evidence, not on this comment.
 */
const MAX_ANSWER_TOKENS = 600;

/**
 * LEVER 2 - a token budget on replayed history.
 *
 * `.limit(10)` bounds the number of messages and says nothing about their size.
 * Ten messages at the old 2048 cap carry 10,440 input tokens - more than twice
 * the 4,096-token retrieved context, and the single largest term in the worst
 * case ($0.02493/question, of which history was $0.01044).
 *
 * WHY THE ESTIMATOR IS SCRIPT-AWARE. There is no tokenizer in the Next runtime,
 * so this counts characters and converts. A single ratio would be wrong for this
 * product: Arabic runs to roughly 2 characters per token where English runs to
 * about 4.4, so a chars/4 rule would under-count Arabic by more than half and
 * quietly blow the budget for the audience the budget exists to protect. Arabic
 * codepoints are therefore charged at 2 chars/token and everything else at 4 -
 * deliberately conservative in both directions, since over-counting only trims
 * history further and costs nothing but context.
 *
 * The true figure is unknowable from here; `input_tokens` in the usage log is the
 * measurement that will correct this estimator.
 */
const HISTORY_TOKEN_BUDGET = 1200;

function estimateTokens(text: string): number {
  let arabic = 0;
  for (const ch of text) {
    const c = ch.codePointAt(0) ?? 0;
    // Arabic + Arabic Supplement + Extended-A cover what this product actually sees.
    if ((c >= 0x0600 && c <= 0x06ff) || (c >= 0x0750 && c <= 0x077f) || (c >= 0x08a0 && c <= 0x08ff)) arabic++;
  }
  return Math.ceil(arabic / 2 + (text.length - arabic) / 4);
}

/**
 * What the student reads when the model declines a question (big item 7,
 * PR 2b): the answer's own line, dashboard.agent.refused, approved by the
 * owner 2026-12-08 (docs/copy/ARABIC_STRINGS_app_v19.md). It replaces the
 * interim generic dashboard.quiz.errors.temporary, which said the wrong
 * thing here. scripts/verify-model-price.mjs asserts it in both locales.
 */
function refusalLine(locale: Locale): string {
  return dictionaryFor(locale).dashboard.agent.refused;
}

/**
 * What the student reads when the answer dies on its way (the AI service
 * failed mid-stream, or sent no text at all): the generic approved line. The
 * chat reads the same key.
 */
function failedLine(locale: Locale): string {
  return dictionaryFor(locale).dashboard.quiz.errors.temporary;
}

async function answer(request: Request) {
  // Set once the question is counted: gives its place back, at most once, when
  // it ends with no answer for a reason of ours (question-count-server.ts).
  let notAnswered = async () => {};
  // The Free daily ceiling: what this question set aside. Settled when the
  // stream ends, or here when no stream was handed over.
  let hold = NO_HOLD;
  let streaming = false;
  try {
    const { message, kb_id, conversation_id, locale } = await request.json();
    // Whitelisted server-side, exactly as /api/summarize does (register #27):
    // the value is never interpolated, only used to pick a locale key.
    const safeLocale: Locale = resolveLocale(locale);
    // A message that is not a string is a malformed request, not a question:
    // before this it reached embedQuery and the model as whatever it was.
    if (!message || typeof message !== 'string' || !kb_id) {
      return NextResponse.json({ error: 'Missing message or kb_id' }, { status: 400 });
    }

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    // fix/ai-cost-caps: the question length cap (src/lib/question-cap.ts).
    // After auth, so only a signed-in student learns the cap; before the
    // consent check and the usage counter, so an over-long question is never
    // counted and nothing is embedded, stored or sent to the model. 413, not
    // 400: the request is well formed and only too large, which is what 413
    // says, and it keeps this apart from the 400 above. text/plain like every
    // refusal here (the chat renders the body as the reply); the header lets
    // the chat put the question back in the box.
    if (questionChars(message) > MAX_QUESTION_CHARS) {
      return new Response(questionTooLongMessage(safeLocale), {
        status: 413,
        headers: { 'Content-Type': 'text/plain', 'X-KF-Refusal': QUESTION_TOO_LONG },
      });
    }

    // Apple 5.1.2(i) (src/lib/ai-consent.ts): the question goes to Voyage AI and
    // Anthropic only with the student's permission. Before the usage counter, so
    // a refused question is not counted. text/plain like the 429 below, because
    // the chat renders a refusal's body as the reply; the code rides in a header.
    if (!hasAiConsent(user)) {
      return new Response(aiConsentRefusalMessage(safeLocale), {
        status: 403,
        headers: { 'Content-Type': 'text/plain', 'X-KF-Refusal': AI_CONSENT_REFUSAL },
      });
    }

    // Activation 5 (cause #6): a subject with no file Ask can answer from is
    // refused HERE, before the daily question counter, the new
    // conversation, the embedding and the model (src/lib/ask-material.ts).
    // "Answerable" is #129's rule (`isAnswerable`). RLS scopes the read, so a
    // subject that is not the caller's reads as empty and is refused the same
    // way. If the read itself fails, the question goes on as before rather
    // than refusing a student who may well have material.
    //
    // Perf: the ready read and the AI allowance read (below) are both reads
    // and neither needs the other, so they start together; their verdicts are
    // still applied in the order they always were.
    const [{ data: readyRows, error: readyError }, allowance] = await Promise.all([
      supabase.from('documents').select('status, chunk_count, embedding_status').eq('kb_id', kb_id).eq('status', 'ready'),
      checkAiAllowance(user.id, safeLocale),
    ]);
    if (readyError) {
      console.error('[ask-material] ready files not read; asking as before:', readyError.message);
    } else if (!hasAnswerableMaterial(readyRows)) {
      // text/plain like every refusal here: a chat from before this change
      // renders the body as the reply. The current chat reads the header and
      // shows the way to the subject's upload tile instead.
      return new Response(dictionaryFor(safeLocale).dashboard.home.step2Title, {
        status: 409,
        headers: { 'Content-Type': 'text/plain', 'X-KF-Refusal': NO_MATERIAL_REFUSAL },
      });
    }

    // The AI allowance (src/lib/ai-allowance.ts): the account's spend at
    // Anthropic and Voyage AI in the last 30 days, against its ceiling. Before
    // the daily counter, so a refused question is not counted, embedded, sent
    // or recorded. text/plain with the code in a header, like every refusal here.
    // (Read above, together with the ready files; applied here, after them.)
    if (!allowance.allowed) {
      const headers: Record<string, string> = { 'Content-Type': 'text/plain' };
      if (allowance.code) headers['X-KF-Refusal'] = allowance.code;
      return new Response(allowance.error, { status: allowance.status, headers });
    }

    // The daily ceilings of the Free accounts, all together and this one (src/lib/free-ceiling.ts),
    // before the counter too: a refused question is not one of the day's questions.
    const ceiling = await openFreeHold(user.id, allowance.tier, safeLocale, platformFromRequest(request), questionHoldUsd(ANSWER_MODEL, message, !!conversation_id, MAX_ANSWER_TOKENS), 'question');
    if (!ceiling.allowed) {
      return new Response(ceiling.error, {
        status: ceiling.status,
        headers: { 'Content-Type': 'text/plain', ...(ceiling.code ? { 'X-KF-Refusal': ceiling.code } : {}) },
      });
    }
    hold = ceiling.hold;

    // B7 cost guard: burst + daily query cap, in front of the expensive
    // embed/retrieve/Claude work. Returned as text/plain (not JSON) so the
    // streaming client renders the message cleanly while the status is a real 429.
    //
    // It is the only count on Ask: a conversation, new or old, costs nothing of
    // its own. Counted BEFORE the answer, which is what holds the limit when
    // questions are sent together; given back below if no answer comes.
    const limit = await enforceLimit(user.id, 'query', safeLocale, platformFromRequest(request));
    if (!limit.allowed) {
      return new Response(limit.error, {
        status: limit.status,
        headers: { 'Content-Type': 'text/plain', ...(limit.code ? { 'X-KF-Refusal': limit.code } : {}) },
      });
    }

    let counted = true;
    notAnswered = async () => {
      if (!counted) return;
      counted = false;
      await giveBackQuestion(user.id, limit.day);
    };

    // 1. Embed the query and retrieve relevant chunks (RLS still applies because
    //    the RPC is SECURITY INVOKER).
    //    Perf: this chain (the embedding, then the spend record and the match
    //    together, then the page columns) runs alongside the history read of
    //    step 2, which needs none of it. Both start only after every check
    //    above has passed.
    const retrieve = async () => {
      let chunks: MatchedChunk[] = [];
      try {
        let voyageTokens: unknown;
        const queryEmbedding = await embedQuery(message, (t) => { voyageTokens = t; });
        // Voyage was paid: record it now, whatever retrieval does next.
        const embedSpend = queryEmbedSpend(voyageTokens, message);
        if (embedSpend.estimated) hold.maybe(embedSpend.usd); else hold.add(embedSpend.usd);
        // The record and the match need nothing from each other: started together.
        const [, { data, error }] = await Promise.all([
          recordAiSpend(user.id, 'query_embed', embedSpend.usd, embedSpend.estimated),
          supabase.rpc('match_chunks', {
            // pgvector's `vector` argument is generated as `string`, but the RPC
            // accepts a JSON number[] on the wire and postgREST coerces it to a
            // vector — which is how this has always run. Type-only assertion; the
            // value passed is unchanged (still the number[] from embedQuery), so
            // there is no runtime behaviour change.
            query_embedding: queryEmbedding as unknown as string,
            match_kb_id: kb_id,
            match_count: MATCH_COUNT,
            match_threshold: 0.3,
          }),
        ]);
        if (error) {
          console.error('match_chunks error:', error.message);
        } else {
          chunks = (data ?? []) as MatchedChunk[];
        }
      } catch (e) {
        // RETRIEVAL INFRASTRUCTURE FAILURE — this is NOT "the knowledge base had
        // no matching chunks". Control only reaches here when embedQuery threw:
        // the ingestion service was unreachable, returned a non-2xx (a
        // desynchronized INGESTION_TOKEN reads exactly like this), or
        // INGESTION_SERVICE_URL was unset. A genuine no-match returns normally
        // with an empty `data` and never enters this catch.
        //
        // We still fall through with zero chunks, so the user sees the ordinary
        // "I can't find that in your materials" answer — indistinguishable from an
        // empty knowledge base. THAT AMBIGUITY IS THE BUG: it is why a nine-day
        // ingestion outage produced no Ask complaints (register #54). Changing
        // what the user sees is deliberately NOT in this PR; what changes here is
        // that the log line names the cause and carries a tag that can be alerted
        // on without matching prose.
        console.error(
          `[retrieval-infra-failure] embedQuery threw for kb_id=${kb_id}; answering with zero chunks:`,
          e
        );
      }

      const pages = await chunkPages(supabase, chunks.map((c) => c.id));
      const paged = chunks.map((c) => {
        const p = pages.get(c.id);
        return { ...c, page_start: p?.start ?? null, page_end: p?.end ?? null, page_kind: p?.kind ?? null };
      });
      return paged;
    };

    // 2. Conversation bookkeeping.
    let convoId = conversation_id;
    let history: { role: 'user' | 'assistant'; content: string }[] = [];
    // Recorded for the usage log so the budget's effect is measurable, not assumed.
    let historyDropped = 0;
    let historyTokensEst = 0;

    // The history read (an existing conversation only) and the retrieval of
    // step 1 run together: neither needs the other's answer.
    const historyRead = convoId
      ? supabase
          .from('messages')
          .select('role, content, created_at')
          .eq('conversation_id', convoId)
          .order('created_at', { ascending: false })
          .limit(10)
      : null;
    const [paged, historyResult] = await Promise.all([retrieve(), historyRead]);

    const citations: Citation[] = paged.map((c, i) => ({
      index: i + 1,
      document_id: c.document_id,
      chunk_id: c.id,
      filename: c.filename,
      similarity: c.similarity,
      page_start: c.page_start,
      page_end: c.page_end,
      page_kind: c.page_kind,
    }));

    // G2: "[1] (file, p. 12)" when the page is known, "[1] (file)" as before when not.
    // Cut to what the Free ceiling's hold allows; no passage the service made is that long.
    const contextBlock = buildContextBlock(paged.map((c) => ({ ...c, content: cutBytes(c.content, PASSAGE_BYTES), filename: cutBytes(c.filename, PASSAGE_NAME_BYTES) })));

    if (convoId) {
      const msgs = historyResult?.data;
      if (msgs) {
        // LEVER 2. `msgs` arrives NEWEST-FIRST, which is what makes the walk
        // correct: spend the budget on the most recent turns and drop the oldest,
        // because recency is what a follow-up question depends on.
        //
        // The budget is respected STRICTLY - if even the newest message exceeds
        // it, history is empty. That is deliberate: the alternative is truncating
        // a stored message mid-sentence and replaying a mutilated turn as if the
        // student had said it. The case is also self-liquidating, because with
        // MAX_ANSWER_TOKENS at 600 no answer written from now on can approach
        // HISTORY_TOKEN_BUDGET; only answers stored under the old 2048 cap can.
        const kept: typeof msgs = [];
        let remaining = HISTORY_TOKEN_BUDGET;
        for (const m of msgs) {
          // An empty answer stored before big item 10: the API refuses an
          // empty message, so it would fail every later question here.
          if (!m.content.trim()) continue;
          const cost = estimateTokens(m.content);
          if (cost > remaining) break;
          remaining -= cost;
          kept.push(m);
        }
        historyDropped = msgs.length - kept.length;
        historyTokensEst = HISTORY_TOKEN_BUDGET - remaining;
        history = kept
          .reverse()
          .map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content }));
      }
    } else {
      const { data: newConvo } = await supabase
        .from('conversations')
        .insert({ kb_id, user_id: user.id, platform: 'web' })
        .select()
        .single();
      if (newConvo) convoId = newConvo.id;
    }

    if (!convoId) {
      await notAnswered();
      return NextResponse.json({ error: 'Failed to create conversation' }, { status: 500 });
    }

    await supabase.from('messages').insert({ conversation_id: convoId, role: 'user', content: message });

    // 3. Compose the user turn so retrieved context is fresh per query.
    //
    // THE `cache_control` MARKER THAT USED TO SIT ON SYSTEM_INSTRUCTIONS IS GONE,
    // AND IT IS NOT COMING BACK ON THIS MODEL. It read
    // `cache_control: { type: 'ephemeral' }` and cached NOTHING: Haiku 4.5's
    // minimum cacheable prefix is 4,096 tokens and SYSTEM_INSTRUCTIONS was 482
    // characters, roughly 110 tokens (1,137 characters, roughly 280 tokens,
    // since G2 and G4 added three rules: still far below the minimum). Below the minimum the API does not error -
    // it returns `cache_creation_input_tokens: 0` and moves on, so the marker
    // bought nothing while reading as though caching were handled.
    //
    // It cannot be "made real" here either, and the reason is worth writing down
    // so nobody re-adds it. Caching needs a STABLE prefix over the minimum. The
    // retrieved context changes on every query by construction. The only
    // growing-stable prefix is the history - and LEVER 2 above caps that at 1,200
    // tokens, so after this change history can never reach 4,096. The two are in
    // direct tension and the budget wins by a wide margin: it is worth 37% of the
    // worst-case question, where caching 1,200 tokens of history would save about
    // a tenth of a cent. Padding the system prompt to 4,096 tokens to qualify
    // would mean paying a 1.25x cache WRITE to store filler.
    const userTurn = buildUserTurn(contextBlock, message);

    const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY || '' });

    const stream = await hold.paid(anthropic.messages.create({
      model: ANSWER_MODEL,
      max_tokens: MAX_ANSWER_TOKENS,
      system: SYSTEM_INSTRUCTIONS,
      messages: [...history, { role: 'user', content: userTurn }],
      stream: true,
    }));

    const encoder = new TextEncoder();
    const citationsHeader = Buffer.from(JSON.stringify(citations)).toString('base64');

    streaming = true;
    const readable = new ReadableStream({
      async start(controller) {
        // A student who left is not a failed answer. Where the host passes the
        // disconnect on (Vercel does only when asked to: supportsCancellation),
        // enqueue() throws, which ended the loop and lost an answer already
        // counted and paid for. It is read to its end and stored all the same.
        const send = (text: string) => {
          try { controller.enqueue(encoder.encode(text)); } catch { /* the reader is gone */ }
        };
        let assistantMessage = '';
        // THE MEASUREMENT. Until this line existed the app read `response.usage`
        // nowhere, so every cost figure this project has ever quoted - including
        // the ones the price was set on - was derived from source constants and
        // an assumed answer length. `message_start` carries the input side,
        // `message_delta` carries the cumulative output and the stop reason.
        let inputTokens = 0;
        let outputTokens = 0;
        let cacheReadTokens = 0;
        let cacheWriteTokens = 0;
        let stopReason: string | null = null;
        // The refusal's category, when the stream names one (the SDK in use
        // types neither the `refusal` stop reason nor `stop_details`).
        let refusalCategory: string | null = null;
        // False when the student was told it failed, for a reason of ours.
        let answered = true;
        try {
          for await (const chunk of stream) {
            if (chunk.type === 'message_start') {
              const u = chunk.message.usage;
              inputTokens = u.input_tokens ?? 0;
              cacheReadTokens = u.cache_read_input_tokens ?? 0;
              cacheWriteTokens = u.cache_creation_input_tokens ?? 0;
            } else if (chunk.type === 'message_delta') {
              outputTokens = chunk.usage.output_tokens ?? outputTokens;
              stopReason = chunk.delta.stop_reason ?? stopReason;
              const details = (chunk.delta as { stop_details?: { category?: string | null } | null }).stop_details;
              if (details) refusalCategory = details.category ?? null;
            } else if (chunk.type === 'content_block_delta' && chunk.delta.type === 'text_delta') {
              const text = chunk.delta.text;
              assistantMessage += text;
              send(text);
            }
          }

          // P5.2 study event. This route's success point is NOT the `return new
          // Response(...)` below it: that hands back a ReadableStream with a 200 the
          // instant the stream OPENS, before Claude has emitted a single token. An
          // emit there would fire for a question that then died mid-stream.
          //
          // So the real success point is here: the for-await drained without
          // throwing, meaning the model produced a complete answer that the student
          // has now received. The non-empty check rejects a stream that opened and
          // closed with no text — a question with no answer is not studying. A
          // mid-stream failure jumps to the catch below and emits nothing.
          //
          // Placed BEFORE the assistant-message insert on purpose: both are
          // bookkeeping, and the student's answer does not become un-studied because
          // a `messages` row failed to persist. Fails open; never throws.
          // A REFUSAL IS NOT AN ANSWER (big item 7, PR 2). The model declined,
          // before any text or part way through. Nothing is stored: no empty
          // or half assistant message for a reopened conversation to show, and
          // no study event. The student gets the failure line in the stream,
          // after whatever text already arrived (it cannot be taken back: the
          // 200 and the text are sent). The question stays counted: the model
          // read it and declined it, which is no fault of ours, and a refusal
          // can be asked for at will. The spend is recorded in `finally` below
          // for what Anthropic billed.
          if (stopReason === 'refusal') {
            const line = refusalLine(safeLocale);
            send(assistantMessage ? `

${line}` : line);
            console.error(
              JSON.stringify({
                tag: 'kf-answer-refused',
                user_id: user.id,
                conversation_id: convoId,
                category: refusalCategory,
                partial_chars: assistantMessage.length,
              })
            );
          } else if (!assistantMessage.trim()) {
            // No text at all: nothing to store (an empty message draws an
            // empty card and breaks the conversation's next question).
            answered = false;
            send(failedLine(safeLocale));
          } else {
            await recordStudyEvent(supabase, 'question_asked');

            await supabase.from('messages').insert({
              conversation_id: convoId,
              role: 'assistant',
              content: assistantMessage,
            });
          }

          // ONE STRUCTURED LINE PER ANSWERED QUESTION. JSON so it can be parsed
          // out of the log sink without matching prose, and tagged so it can be
          // filtered without matching the route name.
          //
          // NO QUESTION TEXT AND NO ANSWER TEXT IS LOGGED - only counts. The
          // user id IS logged, because the decision this data exists to inform is
          // the Pro daily cap, and a per-question distribution cannot answer
          // "what does the heaviest user cost" without it. Vercel is already a
          // disclosed sub-processor on the privacy page ("hosts the website and
          // handles every request made to it"), so this adds no recipient.
          //
          // RETENTION IS THE OPEN RISK, NOT THE CODE: how long these lines
          // survive depends on the log retention of the Vercel plan in use, which
          // was not readable this session. If a week of history does not survive,
          // this line is correct and still useless, and the durable table
          // (register #94) is the fix rather than a different log line.
          const usd = modelUsd(ANSWER_MODEL, {
            input_tokens: inputTokens,
            output_tokens: outputTokens,
            cache_read_tokens: cacheReadTokens,
            cache_write_tokens: cacheWriteTokens,
          });
          console.log(
            JSON.stringify({
              tag: 'kf-usage',
              route: 'agent',
              model: ANSWER_MODEL,
              user_id: user.id,
              conversation_id: convoId,
              locale: safeLocale,
              input_tokens: inputTokens,
              output_tokens: outputTokens,
              cache_read_tokens: cacheReadTokens,
              cache_write_tokens: cacheWriteTokens,
              stop_reason: stopReason,
              // The single number that says whether MAX_ANSWER_TOKENS is too low.
              truncated: stopReason === 'max_tokens',
              context_chunks: paged.length,
              history_msgs: history.length,
              history_dropped: historyDropped,
              history_tokens_est: historyTokensEst,
              answer_chars: assistantMessage.length,
              usd,
            })
          );
        } catch (error) {
          console.error('Stream error:', error);
          answered = false;
          // Said in the stream, after whatever text arrived: the 200 is sent.
          // Not stored, like a refusal; a reopened conversation says it again
          // (src/lib/ask-failure.ts).
          send(assistantMessage ? `\n\n${failedLine(safeLocale)}` : failedLine(safeLocale));
        } finally {
          // The AI allowance: what Anthropic billed for this answer, from the
          // stream's own usage. In `finally` so an answer that died mid-stream,
          // and was still billed for what it read and wrote, is recorded too.
          // Priced on the card of the model this route sent (modelUsd). A
          // refusal before any output is billed only in some categories
          // (responseBilled, src/lib/page-reader.ts); an unbilled one records 0.
          const billed = responseBilled({
            stop_reason: stopReason,
            stop_details: { category: refusalCategory },
            usage: { output_tokens: outputTokens },
          });
          const answerUsd = billed ? modelUsd(ANSWER_MODEL, {
            input_tokens: inputTokens,
            output_tokens: outputTokens,
            cache_read_tokens: cacheReadTokens,
            cache_write_tokens: cacheWriteTokens,
          }) : 0;
          hold.add(answerUsd);
          // It broke before its end: what it had written is billed but not
          // reported, so the ceiling keeps the hold. The ledger is unchanged.
          if (stopReason === null) hold.keep();
          await Promise.all([recordAiSpend(user.id, 'answer', answerUsd), hold.close()]);
          // Before the close: after it the host may freeze the function.
          if (!answered) await notAnswered();
          try { controller.close(); } catch { /* the reader is gone */ }
        }
      },
    });

    return new Response(readable, {
      headers: {
        'Content-Type': 'text/plain',
        'X-Conversation-Id': convoId,
        'X-Citations': citationsHeader,
      },
    });
  } catch (error) {
    console.error('Agent API error:', error);
    await notAnswered();
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  } finally {
    if (!streaming) await hold.close();
  }
}

// A refusal is marked as ours, so the chat never draws the host's own fault page (src/lib/ask-failure.ts).
async function handlePOST(request: Request) {
  return markRefusal(await answer(request));
}

// Server-Timing: db and total ms on every answer (src/lib/server-timing.ts).
export const POST = withServerTiming(handlePOST);
