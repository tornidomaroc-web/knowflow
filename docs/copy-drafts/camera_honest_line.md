# The photographed material's line (PENDING OWNER APPROVAL)

**Status: DRAFT, wired for review, not approved.** One new string,
`dashboard.subjectDetail.photographedLine`. No approved string changes.

Where: on the card of a material read from photos, on the subject page, directly
above "Summarize this material" and "Quiz me on this material". In the app and on
the web, for every scan, the ones already made included (`src/lib/photographed.ts`).

| Language | Line |
|---|---|
| en | Read from your photos. Check formulas and numbers against the original pages. |
| ar | قرأنا هذا الملف من صورك. قارن المعادلات والأرقام بالصفحات الأصلية. |

`scripts/verify-photographed.mjs` holds the two dictionaries to this table. Once
approved, the row moves to a batch file in `docs/copy/` and this status changes.
