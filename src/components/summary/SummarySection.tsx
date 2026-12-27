'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import { buttonVariants } from '@/components/ui';
import { cn } from '@/lib/utils';
import { Locale, useTranslation, resolveLocale } from '@/lib/i18n';
import { readRefusalCode, readServerLimitMessage } from '@/lib/limit-messages';
import { StudyLimitOffer } from '@/components/iap/ProOffer';
import { useAiConsent } from '@/components/ai-consent/AiConsentProvider';
import { noteSetback } from '@/lib/review/store';
import { ClaySummary } from '@/components/clay/ClayIcons';
import { useSingleFlight } from '@/lib/use-single-flight';
import { SUMMARY_NOT_COUNTED } from '@/lib/summary-allowance';

// Only the fields this section needs from a document. The subject page already
// fetches these via `select('*')`, so a cached summary renders with NO API call
// and NO cost — generation is user-initiated only.
interface SummaryDoc {
  id: string;
  status: string;
  summary: string | null;
  summary_is_partial: boolean;
}

export function SummarySection({ doc }: { doc: SummaryDoc }) {
  const params = useParams<{ locale: Locale }>();
  const safeLocale: Locale = resolveLocale(params.locale);
  const t = useTranslation(safeLocale);
  const s = t.dashboard.summary;
  const { ensure: ensureAiConsent } = useAiConsent();

  // Seed from the row we already have. `summary` truthy = a real generated
  // summary (the route never persists an empty one), so this cleanly separates
  // "has a summary" from "none yet".
  const [summary, setSummary] = useState<string | null>(doc.summary);
  const [isPartial, setIsPartial] = useState<boolean>(doc.summary_is_partial ?? false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The code of the last refusal (src/lib/limit-messages.ts, readRefusalCode), for the way to Pro under it.
  const [refusal, setRefusal] = useState<string | null>(null);

  // Item 4j: one press, one paid request (src/lib/single-flight.ts). The state
  // below sets the loading text only after the consent await, so it cannot
  // stop a second press that lands first.
  const once = useSingleFlight();
  const generate = once(async () => {
    if (isLoading) return;
    // Apple 5.1.2(i): the material's text goes to Anthropic only with the
    // student's permission; declined, nothing is sent.
    if (!(await ensureAiConsent(null, { trigger: 'summary' }))) {
      setError(t.dashboard.aiConsent.declined);
      setRefusal(null);
      return;
    }
    setIsLoading(true);
    setError(null);
    setRefusal(null);
    try {
      const res = await fetch('/api/summarize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ document_id: doc.id, locale: safeLocale }),
      });

      if (!res.ok) {
        // Map each contract status to calm, honest Arabic/English copy. 429 stays
        // number-free (tier-agnostic; never implies unlimited). 5xx/502 are
        // temporary and the button re-enables so the student can retry. A try
        // that was not saved does not use one of the day's summaries
        // (src/lib/summary-allowance.ts).
        // The server says so on its 502 (SUMMARY_NOT_COUNTED) only when it
        // knows: then the line says this try was not counted and a retry can
        // go now. Without the code, the old temporary line. A 429's code is
        // read here too, before anything is said, as the quiz does: the line
        // and the offer under it come in one frame.
        const code = res.status === 502 || res.status === 429 ? await readRefusalCode(res) : null;
        const msg =
          code === SUMMARY_NOT_COUNTED ? s.errors.notCounted :
          res.status === 401 ? s.errors.session :
          res.status === 404 ? s.errors.notFound :
          res.status === 409 ? s.errors.processing :
          res.status === 422 ? s.errors.notEnoughText :
          res.status === 429 ? s.errors.limit :
          s.errors.temporary; // 500 / 502 / 503 / anything else — retryable
        // On a 429 the route returns enforceLimit's own message, already in this
        // student's locale AND carrying how long until the cap resets — which the
        // dictionary line cannot say, having no clock. Prefer it; s.errors.limit
        // stays the fallback for an unreadable body.
        // A 403 is the route's own consent refusal (src/lib/ai-consent.ts), in
        // this student's language.
        const fromServer = res.status === 429 || res.status === 403 ? await readServerLimitMessage(res) : null;
        setError(fromServer ?? msg);
        noteSetback();
        // The way to Pro under a limit it lifts: the day's summaries, or the
        // 30-day AI allowance (StudyLimitOffer).
        setRefusal(res.status === 429 ? code : null);
        setIsLoading(false);
        return;
      }

      const data = await res.json();
      setSummary(data.summary);
      setIsPartial(Boolean(data.is_partial));
    } catch {
      setError(s.errors.connection);
      noteSetback();
    }
    setIsLoading(false);
  });

  // A generated/cached summary is shown as-is. There is deliberately NO
  // regenerate/refresh action (register #26) — an existing summary is final.
  if (summary) {
    return (
      // col-span-full: the material card lays its actions out as a grid that
      // widens only a child holding an open panel ([&>*:has(>div)]); this block
      // holds none, so on a phone it sat at half width beside an empty cell
      // (seen in the store screenshots, 2026-10-09).
      // Design "C", PR 4: the clay summary page beside the title, as the
      // subject header draws it; the title's text stays its own element (the
      // device run finds the heading by a leaf whose text is exactly it).
      <div className="kf-well col-span-full rounded-[1.5rem] p-4" data-kf-summary="">
        <h3 className="mb-3 flex items-center gap-2 text-[0.9375rem] font-extrabold text-foreground">
          <ClaySummary width={22} height={22} className="shrink-0" />
          <span>{s.heading}</span>
        </h3>
        {isPartial && (
          <p data-kf-partial="" className="mb-3 rounded-xl bg-primary-subtle px-3 py-2 text-xs font-medium text-primary">
            {s.partialNotice}
          </p>
        )}
        {/* dir="auto": the summary is in the material's language, not the
            page's; an English summary on the Arabic page took the page's
            right-to-left and moved its full stops to the line starts. */}
        <p dir="auto" className="whitespace-pre-wrap text-start text-sm leading-relaxed text-foreground">{summary}</p>
      </div>
    );
  }

  // Only a fully-processed material has usable text; for anything else the route
  // returns 409, so we don't offer generation until it's ready.
  if (doc.status !== 'ready') return null;

  // No summary yet → explicit, user-initiated generation only (protects the daily
  // cap; never auto-generates on page open).
  // Design "C", PR 3: `data-kf-study` gives this button a row of its own on a
  // phone (MaterialCard's action group), and it never wraps.
  return (
    <div data-kf-study="summary">
      <button
        onClick={generate}
        disabled={isLoading}
        className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }), 'w-full whitespace-nowrap')}
      >
        {isLoading ? s.generating : s.generate}
      </button>
      {error && <p className="mt-2 text-xs text-danger">{error}</p>}
      {error && <StudyLimitOffer kind="summary" refusal={refusal} />}
    </div>
  );
}
