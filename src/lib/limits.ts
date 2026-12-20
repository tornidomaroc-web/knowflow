export const FREE_LIMITS = {
  // Phase 1 (student reframe): a subject = a course. Students carry 5-8 courses,
  // so the old HR-era cap of 2 was too low. 5 covers a light semester load while
  // leaving headroom to upsell heavier students to Pro.
  // NOTE: this number is also surfaced in copy (pricing features, the
  // limit-reached message). Later copy sub-steps must keep those in sync with 5.
  knowledge_bases: 5,
  documents: 10,
  conversations_per_month: 100,
}

/**
 * The stable code of the files-in-a-subject refusal (403 from /api/ingest and
 * /api/page-read, beside the sentence `subjectMaterialsMessage`). The app's
 * upload tile and camera screen read it to put what Pro holds under the
 * sentence (src/components/iap/ProOffer.tsx, `ProLimitOffer`); the sentence
 * itself is unchanged.
 */
export const SUBJECT_FILES_REFUSAL = 'subject-files-limit'

// Pro tier (B1): Pro users were silently capped at FREE_LIMITS — limits-server
// never read entitlement, so Pro bought nothing. These are the unlocked caps.
// Shape is pinned to FREE_LIMITS via `satisfies` so the two can't drift apart.
// NOTE (values are a product/pricing call): generous finite caps, not unlimited,
// to keep one abuse ceiling. Tune freely — changing a number here is the only edit.
export const PRO_LIMITS = {
  knowledge_bases: 50,
  documents: 200,
  conversations_per_month: 2000,
} satisfies typeof FREE_LIMITS
