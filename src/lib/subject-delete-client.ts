/**
 * THE BROWSER'S HALF OF "DELETE SUBJECT" (big item 6b, PR 2): the one request
 * the subject settings sheet's confirm view sends, and what each answer means.
 * The server half is DELETE /api/subjects/[id] (PR 1, live).
 *
 * - ONE request: DELETE /api/subjects/{id}, same origin, nothing in the body;
 *   the student comes from the session cookie, never from the browser.
 * - 200 (deleted now) and 404 (already gone, or never this student's): the
 *   subject is not there any more, so the student goes home:
 *   router.replace('/{locale}/dashboard') (the subject page leaves the
 *   history, so Back does not open a page that no longer exists), then
 *   router.refresh() so the server pages read again. No toast: the home
 *   without the subject is the confirmation.
 * - 401 (the session ended): `signin`. A retry can never succeed, so no
 *   retry is offered: router.replace('/{locale}/login'). No new string (the
 *   owner's decision on PR #370's objection 2, 2026-12-05).
 * - Anything else (400, 500, a network error): `failed`. The confirm view
 *   shows the failed line and both buttons work again. The route's 500 says a
 *   retry is safe in every stage.
 * - THE FALLBACK (objection 1, decided the same day): after `gone` or
 *   `signin`, if the page is still where it was 3 s later (the soft
 *   navigation failed or hangs: an offline moment, a chunk-load error), the
 *   browser is sent there for real: window.location.assign(the same href).
 *   The sheet stays shut to closing until the page leaves, as before, so it
 *   can no longer be stuck on "Deleting...". The fallback also covers
 *   `signin`, whose sheet is shut to closing the same way.
 *
 * scripts/verify-subject-delete-ui.mjs holds this file to that.
 */

export type SubjectDeleteOutcome = 'gone' | 'signin' | 'failed';

type Send = (url: string, init: RequestInit) => Promise<{ status: number }>;

export interface SubjectDeleteRouter {
  replace: (href: string) => void;
  refresh: () => void;
}

/** The home a deleted subject's page goes to. */
export function subjectDeleteHome(locale: string): string {
  return `/${locale}/dashboard`;
}

/** Where an ended session goes. */
export function subjectDeleteLogin(locale: string): string {
  return `/${locale}/login`;
}

/** How long the soft navigation has before the hard one. */
export const SUBJECT_DELETE_FALLBACK_MS = 3000;

/** The page the sheet sits on: where it is, a hard navigation, a timer. Injected by the node proof. */
export interface SubjectDeletePage {
  here: () => string;
  assign: (href: string) => void;
  later: (fn: () => void, ms: number) => void;
}

const browserPage: SubjectDeletePage = {
  here: () => window.location.pathname,
  assign: (href) => window.location.assign(href),
  later: (fn, ms) => {
    setTimeout(fn, ms);
  },
};

/** The one URL the request goes to. */
export function subjectDeleteUrl(subjectId: string): string {
  return `/api/subjects/${encodeURIComponent(subjectId)}`;
}

/** Sends the one request and reads its answer; never throws. */
export async function requestSubjectDelete(
  subjectId: string,
  send: Send = (url, init) => fetch(url, init),
): Promise<SubjectDeleteOutcome> {
  try {
    const res = await send(subjectDeleteUrl(subjectId), { method: 'DELETE' });
    if (res.status === 200 || res.status === 404) return 'gone';
    return res.status === 401 ? 'signin' : 'failed';
  } catch {
    return 'failed';
  }
}

/**
 * The request, then home on `gone` (login on `signin`), with the hard
 * navigation if the page has not left 3 s later. Returns the outcome for the view.
 */
export async function deleteSubjectAndGoHome(
  subjectId: string,
  locale: string,
  router: SubjectDeleteRouter,
  send?: Send,
  page: SubjectDeletePage = browserPage,
): Promise<SubjectDeleteOutcome> {
  const outcome = await requestSubjectDelete(subjectId, send);
  if (outcome === 'failed') return outcome;
  const from = page.here();
  const href = outcome === 'gone' ? subjectDeleteHome(locale) : subjectDeleteLogin(locale);
  router.replace(href);
  if (outcome === 'gone') router.refresh();
  page.later(() => {
    if (page.here() === from) page.assign(href);
  }, SUBJECT_DELETE_FALLBACK_MS);
  return outcome;
}
