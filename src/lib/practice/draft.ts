/**
 * A TEST LEFT OPEN, kept on the device so that it opens again where it was.
 *
 * It holds ids and choices ONLY: never a question, an option or an answer. One
 * per account and subject; the account is in the key, a note of any other
 * account is thrown away when seen, and signing out or deleting the account
 * removes them all. Storage can be refused (a private window): the test then
 * lasts as long as its page.
 */
const PREFIX = 'kf-practice:';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface PracticeDraft {
  /** The files chosen, and the length asked for. */
  files: string[];
  count: number;
  /** Questions already used by earlier tests of this sitting. */
  used: string[];
  /** This test's questions in order, and the option chosen for each answered one. */
  ids: string[];
  picks: Record<string, number>;
  /** When the server handed the test out (its clock). */
  started: string;
}

const keyOf = (userId: string, subjectId: string) => `${PREFIX}${userId}:${subjectId}`;
const ids = (v: unknown, max: number): v is string[] => Array.isArray(v) && v.length <= max && v.every((x) => typeof x === 'string' && UUID.test(x));

function removeWhere(gone: (key: string) => boolean) {
  try {
    for (const key of Object.keys(localStorage)) if (key.startsWith(PREFIX) && gone(key)) localStorage.removeItem(key);
  } catch { /* no storage, nothing kept */ }
}

/** This account's unfinished test of this subject. Any other account's is removed first. */
export function readDraft(userId: string, subjectId: string): PracticeDraft | null {
  removeWhere((key) => !key.startsWith(`${PREFIX}${userId}:`));
  try {
    const d = JSON.parse(localStorage.getItem(keyOf(userId, subjectId)) ?? 'null') as Partial<PracticeDraft> | null;
    if (!d || !ids(d.ids, 20) || d.ids.length === 0 || !ids(d.files, 500) || !ids(d.used, 5000)) return null;
    if (typeof d.count !== 'number' || typeof d.started !== 'string' || !d.picks || typeof d.picks !== 'object') return null;
    const picks: Record<string, number> = {};
    for (const id of d.ids) if (Number.isInteger(d.picks[id]) && d.picks[id] >= 0) picks[id] = d.picks[id];
    return { files: d.files, count: d.count, used: d.used, ids: d.ids, picks, started: d.started };
  } catch {
    return null;
  }
}

export function writeDraft(userId: string, subjectId: string, draft: PracticeDraft): void {
  try { localStorage.setItem(keyOf(userId, subjectId), JSON.stringify(draft)); } catch { /* see above */ }
}

export function clearDraft(userId: string, subjectId: string): void {
  try { localStorage.removeItem(keyOf(userId, subjectId)); } catch { /* see above */ }
}

/** Signing out, or deleting the account: no test stays on the device. */
export function clearAllDrafts(): void {
  removeWhere(() => true);
}
