import { FREE_LIMITS, PRO_LIMITS } from '@/lib/limits';
import { DAILY_CAPS } from '@/lib/rate-limit';
import type { Tier } from '@/types';

/**
 * WHAT /pricing SAYS EACH PLAN GIVES, READ FROM THE CODE THAT ENFORCES IT (big
 * item 8), as src/lib/iap/figures.ts does for the app's paywall: a figure on
 * the page cannot drift from the figure the server grants.
 *
 *   subjects            src/lib/limits.ts       knowledge_bases (checkKBLimit)
 *   files per subject   src/lib/limits.ts       documents (checkDocumentLimit)
 *   questions a day     src/lib/rate-limit.ts   DAILY_CAPS[tier].query
 *   uploads a day       src/lib/rate-limit.ts   DAILY_CAPS[tier].upload
 *   summaries a day     src/lib/rate-limit.ts   DAILY_CAPS[tier].summary
 *   quizzes a day       src/lib/rate-limit.ts   DAILY_CAPS[tier].quiz
 *
 * The SAME six rows, in the same order, for both plans: the two cards share
 * one structure (design-c check 40 reads it). Summaries and quizzes are 5 a
 * day on both plans today, and the page says so rather than hiding a row
 * where Pro gives nothing more.
 *
 * NOT ROWS, AND WHY. The file size (4 MB, one ceiling for both plans) goes in
 * the line under the cards, from `uploadLimitLabel`. The rolling 30-day AI
 * allowance (src/lib/ai-allowance.ts) is a spend ceiling, not a count, so it
 * is named in that line as the reason every figure is "up to". The monthly
 * cap on new Ask conversations (limits.ts, conversations_per_month) is not
 * shown: see the report for big item 8, objection 2.
 */
export type PlanRow = 'subjects' | 'materials' | 'questions' | 'uploads' | 'summaries' | 'quizzes';
export const PLAN_ROWS: readonly PlanRow[] = ['subjects', 'materials', 'questions', 'uploads', 'summaries', 'quizzes'];

export function planFigures(tier: Tier): Record<PlanRow, number> {
  const limits = tier === 'pro' ? PRO_LIMITS : FREE_LIMITS;
  const caps = DAILY_CAPS[tier];
  return {
    subjects: limits.knowledge_bases,
    materials: limits.documents,
    questions: caps.query,
    uploads: caps.upload,
    summaries: caps.summary,
    quizzes: caps.quiz,
  };
}
