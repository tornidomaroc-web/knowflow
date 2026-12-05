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
 * - Anything else (400, 401, 500, a network error): `failed`. The confirm view
 *   shows the failed line and both buttons work again. The route's 500 says a
 *   retry is safe in every stage.
 *
 * scripts/verify-subject-delete-ui.mjs holds this file to that.
 */

export type SubjectDeleteOutcome = 'gone' | 'failed';

type Send = (url: string, init: RequestInit) => Promise<{ status: number }>;

export interface SubjectDeleteRouter {
  replace: (href: string) => void;
  refresh: () => void;
}

/** The home a deleted subject's page goes to. */
export function subjectDeleteHome(locale: string): string {
  return `/${locale}/dashboard`;
}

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
    return res.status === 200 || res.status === 404 ? 'gone' : 'failed';
  } catch {
    return 'failed';
  }
}

/** The request, then home on `gone`. Returns the outcome for the view. */
export async function deleteSubjectAndGoHome(
  subjectId: string,
  locale: string,
  router: SubjectDeleteRouter,
  send?: Send,
): Promise<SubjectDeleteOutcome> {
  const outcome = await requestSubjectDelete(subjectId, send);
  if (outcome === 'gone') {
    router.replace(subjectDeleteHome(locale));
    router.refresh();
  }
  return outcome;
}
