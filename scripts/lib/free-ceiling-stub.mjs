/**
 * The Free daily ceiling, open, for the proofs of other rules: their stubs
 * answer no `free_ai_reserve_for_account`, and without an answer a Free call is refused.
 * The ceiling itself is proved by scripts/verify-free-ceiling.mjs (the routes)
 * and scripts/verify-free-ceiling-db.mjs (the SQL), which never load this.
 */
export const FREE_CEILING_OPEN = `
export const NO_HOLD = { add() {}, maybe() {}, keep() {}, paid: async (call) => call, close: async () => {} };
export async function openFreeHold() { return { allowed: true, hold: NO_HOLD }; }`;
export const FREE_CEILING_OPEN_URL = 'data:text/javascript,' + encodeURIComponent(FREE_CEILING_OPEN);
