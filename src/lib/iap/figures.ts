import { PRO_LIMITS } from '@/lib/limits';
import { DAILY_CAPS, proFullFilesADay } from '@/lib/daily-caps';
import { useTranslation as dictionaryFor, type Locale } from '@/lib/i18n';
import type { PaywallFigures, PaywallLabels } from '@/components/iap/Paywall';

/**
 * WHAT THE PAYWALL SAYS PRO GIVES, READ FROM THE CODE THAT ENFORCES IT, so the
 * screen cannot promise a number the server does not grant: subjects and files
 * per subject (src/lib/limits.ts, PRO_LIMITS), questions, uploads, summaries
 * and quizzes a day (src/lib/daily-caps.ts, DAILY_CAPS.pro). Each is more than
 * Free gets; scripts/verify-iap-app.mjs refuses a row that is not.
 *
 * "Up to": the AI allowance (src/lib/ai-allowance.ts, 5.00 USD per 30 days
 * for Pro) can refuse before a daily figure is reached when a month is spent
 * on long summaries and large files; every figure is a ceiling, never a
 * promise of that many every day.
 */
export function proFigures(): PaywallFigures {
  return {
    subjects: PRO_LIMITS.knowledge_bases,
    materials: PRO_LIMITS.documents,
    questions: DAILY_CAPS.pro.query,
    uploads: DAILY_CAPS.pro.upload,
    summaries: DAILY_CAPS.pro.summary,
    quizzes: DAILY_CAPS.pro.quiz,
    fullFiles: proFullFilesADay(),
  };
}

/** The paywall's words with the pricing page's two row names, put together on the server. */
export function paywallLabels(locale: Locale): PaywallLabels {
  const t = dictionaryFor(locale);
  return { ...t.dashboard.iap, rowSummaries: t.pricing.rowSummaries, rowQuizzes: t.pricing.rowQuizzes };
}
