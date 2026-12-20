'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Button, buttonVariants, Sheet } from '@/components/ui';
import { ClaySectionTitle } from '@/components/clay/ClaySectionTitle';
import { ClaySpark } from '@/components/clay/ClayIcons';
import { keepTogether } from '@/lib/keep-together';
import { FileName } from '@/components/ui/FileName';
import { LatinText } from '@/components/ui/LatinText';
import { ClayUploadFile } from '@/components/clay/ClayIcons';
import { createClient } from '@/lib/supabase/client';
import { saveConsent } from '@/lib/ai-consent-save';
import { isSessionGone, type ConsentTrigger, type SaveResult } from '@/lib/consent-events';
import { flushConsentEvents, holdConsentEvent, reportConsentEvent } from '@/lib/consent-events-report';
import { noteFirstUse } from '@/lib/review/store';
import { AI_CONSENT_VERSION, AI_CONSENT_WITHDRAWN, aiConsentGrant, PAGE_READ_CONSENT_VERSION } from '@/lib/ai-consent';
import type { useTranslation } from '@/lib/i18n';
import { useSingleFlight } from '@/lib/use-single-flight';

export type AiConsentLabels = ReturnType<typeof useTranslation>['dashboard']['aiConsent'];

/** The drop zone's controls that start a file on its way (their `data-kf-upload` names). */
export type FileTileControl = 'tile' | 'add' | 'sheet-file' | 'sheet-camera';

interface AiConsentValue {
  consented: boolean;
  /**
   * Resolves true when the student has given the permission, asking first
   * with the sheet if they have not. Every client call to a route that sends
   * content to Anthropic or Voyage AI awaits this before the request leaves.
   * `held` (activation 5, cause #7): the picked file waiting on the answer,
   * named on the sheet so the student sees it is kept.
   * `photos` (the camera screen): the permission must be the one whose sheet
   * named photos (PAGE_READ_CONSENT_VERSION); a student who gave only the
   * text permission is asked once more, with the photos sentence added.
   * `trigger` (commercial gap, step 3): what the student pressed, kept with
   * the sheet's events (src/lib/consent-events.ts). Required, so a new caller
   * cannot forget to say what it is.
   */
  ensure: (held: { name: string } | null, opts: { photos?: boolean; trigger: ConsentTrigger }) => Promise<boolean>;
  /** Removes the permission from the account; resolves whether it was saved. */
  withdraw: () => Promise<boolean>;
  /**
   * The drop zone's file tile was pressed (commercial gap, step 3): one
   * `file_tile_pressed` event, only while the account has no permission and
   * never in a preview. `control` names the button by its `data-kf-upload`.
   */
  noteFileTile: (control: FileTileControl) => void;
  labels: AiConsentLabels | null;
}

// Outside the dashboard (the design previews render the same components with
// fixtures) there is no account to ask for: the gate lets the click through
// and the route, which checks the account itself, is the one that refuses.
const NO_PROVIDER: AiConsentValue = {
  consented: true,
  ensure: async () => true,
  withdraw: async () => false,
  noteFileTile: () => {},
  labels: null,
};

const AiConsentContext = createContext<AiConsentValue>(NO_PROVIDER);

export function useAiConsent(): AiConsentValue {
  return useContext(AiConsentContext);
}

// Not `auth.updateUser`: it rewrites the session cookies just as the request
// waiting on this answer leaves (src/lib/ai-consent-save.ts).
async function saveToAccount(data: Record<string, unknown>): Promise<SaveResult> {
  try {
    return await saveConsent(createClient(), data);
  } catch {
    return 'network';
  }
}

/** Where "Sign in" goes when the session is gone, and the line above it. */
export interface AiConsentSignIn {
  href: string;
  /** The button: the approved `nav.signIn`. */
  button: string;
  /** DRAFT line (src/lib/consent-events.ts, SIGNED_OUT_LINE). */
  line: string;
}

/**
 * THE ONE-TIME SHEET OF APPLE 5.1.2(i) (src/lib/ai-consent.ts).
 *
 * Mounted once, by the dashboard layout, with the permission read from the
 * account on the server. The first upload, question, summary or quiz opens
 * the sheet instead of sending anything; it names both companies and what
 * each receives, and only "I agree" writes the permission to the account and
 * lets that request leave. "Not now" and Escape leave the account as it was,
 * and the caller shows the `declined` sentence: nothing was sent. The routes
 * refuse on their own as well, so a request that skips this sheet is still
 * refused.
 *
 * COMMERCIAL GAP, STEP 3 (docs/copy-drafts/ai_consent_events.md):
 *   - A tap on the scrim no longer answers (`scrimCloses={false}`): it used
 *     to count as "Not now", invisibly, and released the picked file. Only the
 *     two buttons answer; Escape stays "Not now".
 *   - Each step is one event, written by the server with the account
 *     (src/lib/consent-events.ts): shown (and what opened it), agreed, not
 *     now (button or Escape), superseded, save failed (and why).
 *   - When "I agree" fails because the session is gone, the sheet says so and
 *     its first button becomes "Sign in", instead of "please try again",
 *     which failed the same way every time. Nothing changes on the account.
 *
 * `preview` (the design preview only) opens the sheet at once unless the
 * permission is already given, and saves
 * nowhere, so it can be looked at with no session.
 */
export function AiConsentProvider({
  initialConsented,
  labels,
  privacyHref,
  signIn,
  userId = null,
  preview = false,
  previewHeld,
  initialPhotosConsented = false,
  previewPhotos = false,
  previewSignedOut = false,
  children,
}: {
  initialConsented: boolean;
  labels: AiConsentLabels;
  privacyHref: string;
  signIn: AiConsentSignIn;
  /** The account the page was drawn for: a "save failed, signed out" event is sent once that account is signed in again. */
  userId?: string | null;
  preview?: boolean;
  /** PREVIEW ONLY: the sheet opens holding a picked file of this name. */
  previewHeld?: string;
  /** The account already holds the permission that named photos (version 2). */
  initialPhotosConsented?: boolean;
  /** PREVIEW ONLY: the sheet opens as the camera screen asks, with the photos sentence. */
  previewPhotos?: boolean;
  /** PREVIEW ONLY: the sheet opens as after "I agree" with the session gone. */
  previewSignedOut?: boolean;
  children: ReactNode;
}) {
  const [consented, setConsented] = useState(initialConsented);
  const consentedRef = useRef(initialConsented);
  const [open, setOpen] = useState(preview && (!initialConsented || (previewPhotos && !initialPhotosConsented)));
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  // Activation 5 (cause #7): the file the open sheet is holding, if any.
  const [held, setHeld] = useState<string | null>(preview && previewHeld ? previewHeld : null);
  const pending = useRef<((ok: boolean) => void) | null>(null);
  // The camera screen's ask: the sheet adds the photos sentence and "I agree"
  // writes PAGE_READ_CONSENT_VERSION.
  const photosRef = useRef(initialPhotosConsented);
  const [askPhotos, setAskPhotos] = useState(preview && previewPhotos);
  // The session is gone (`isSessionGone`): the sheet says to sign in again.
  const [signedOut, setSignedOut] = useState(preview && previewSignedOut);
  // What opened the open sheet, for its events.
  const triggerRef = useRef<ConsentTrigger>('settings');

  // One event, from the dashboard only: a preview has no account to write to.
  // A 401 (the session is gone) holds the event in this tab for the same
  // account (src/lib/consent-events-report.ts).
  const send = useCallback(
    (event: Parameters<typeof reportConsentEvent>[0], trigger: ConsentTrigger, detail: string | null) => {
      if (preview) return;
      reportConsentEvent(event, trigger, detail, fetch, () => {
        if (userId) holdConsentEvent(userId, event, trigger, detail);
      });
    },
    [preview, userId],
  );
  const note = useCallback(
    (event: Parameters<typeof reportConsentEvent>[0], detail: string | null = null) => send(event, triggerRef.current, detail),
    [send],
  );

  // A "save failed, signed out" held by this tab is sent once the same account
  // is signed in again (src/lib/consent-events-report.ts).
  useEffect(() => {
    if (!preview && userId) flushConsentEvents(userId);
  }, [preview, userId]);

  // In-app rating (item 4h): this provider mounts once per dashboard visit,
  // so it holds the device's first-use stamp (src/lib/review/store.ts). It
  // writes only where the rating can be reached and draws nothing.
  useEffect(() => {
    if (!preview) noteFirstUse();
  }, [preview]);

  const persist = useCallback(
    (data: Record<string, unknown>): Promise<SaveResult> => (preview ? Promise.resolve('ok') : saveToAccount(data)),
    [preview],
  );

  const settle = useCallback((ok: boolean) => {
    setOpen(false);
    const resolve = pending.current;
    pending.current = null;
    resolve?.(ok);
  }, []);

  const ensure = useCallback((file: { name: string } | null, opts: { photos?: boolean; trigger: ConsentTrigger }) => {
    const photos = Boolean(opts.photos);
    if (photos ? photosRef.current : consentedRef.current) return Promise.resolve(true);
    setHeld(file?.name ?? null);
    setAskPhotos(photos);
    return new Promise<boolean>((resolve) => {
      // A second ask while the sheet is up supersedes the first, which is
      // answered "not given" so its caller does not wait forever.
      if (pending.current) note('superseded');
      pending.current?.(false);
      pending.current = resolve;
      triggerRef.current = opts.trigger;
      note('sheet_shown', consentedRef.current ? 'photos-again' : 'first');
      setFailed(false);
      setSignedOut(false);
      setOpen(true);
    });
  }, [note]);

  // Item 4j: one press, one request (src/lib/single-flight.ts); `busy` is
  // React state and cannot stop a second press that lands before it commits.
  const once = useSingleFlight();
  const accept = once(async () => {
    setBusy(true);
    setFailed(false);
    // The version of the sheet the student read; never lower than one they
    // already gave (a photos permission is not taken back by the text sheet).
    const version = askPhotos || photosRef.current ? PAGE_READ_CONSENT_VERSION : AI_CONSENT_VERSION;
    const result = await persist(aiConsentGrant(new Date(), version));
    setBusy(false);
    if (result !== 'ok') {
      if (isSessionGone(result)) {
        // No session, no row now (the route takes the account from it): the
        // event waits in this tab for the same account to sign in again.
        if (!preview && userId) holdConsentEvent(userId, 'save_failed', triggerRef.current, result);
        setSignedOut(true);
      } else {
        note('save_failed', result);
        setFailed(true);
      }
      return;
    }
    note('agreed');
    consentedRef.current = true;
    if (version >= PAGE_READ_CONSENT_VERSION) photosRef.current = true;
    setConsented(true);
    settle(true);
  });

  // "Not now" (the button) and Escape (the Sheet's onClose; the scrim no
  // longer calls it). Not while saving.
  const decline = useCallback(
    (how: 'button' | 'escape') => {
      // Once per ask: a second press (or a held Escape) before the sheet has
      // closed answers nothing more and is not counted again.
      if (!pending.current && !preview) return;
      note('not_now', how);
      settle(false);
    },
    [note, settle, preview],
  );

  const withdraw = useCallback(async () => {
    const ok = (await persist({ ...AI_CONSENT_WITHDRAWN })) === 'ok';
    if (ok) {
      consentedRef.current = false;
      photosRef.current = false;
      setConsented(false);
    }
    return ok;
  }, [persist]);

  const noteFileTile = useCallback(
    (control: FileTileControl) => {
      if (preview || consentedRef.current) return;
      send('file_tile_pressed', control === 'sheet-camera' ? 'camera' : 'upload', control);
    },
    [preview, send],
  );

  return (
    <AiConsentContext.Provider value={{ consented, ensure, withdraw, labels, noteFileTile }}>
      {children}
      <Sheet
        open={open}
        onClose={() => !busy && decline('escape')}
        // Only the two buttons answer (commercial gap, step 3); Escape is "Not now".
        scrimCloses={false}
        side="bottom"
        label={labels.title}
        initialFocus="panel"
        // Design "C", PR 4: the sheet is mounted beside the dashboard shell,
        // outside its `.kf-clay` root, so it carries the scope itself: its
        // buttons are the clay ones, its corners the clay card's.
        className="kf-clay mx-auto max-w-lg rounded-t-[1.75rem]"
      >
        {open && (
          <div
            data-kf-consent-sheet="open"
            className="max-h-[85dvh] overflow-y-auto px-6 pt-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] [text-wrap:pretty]"
          >
            <ClaySectionTitle icon={<ClaySpark />} className="[text-wrap:balance]"><LatinText text={keepTogether(labels.title)} /></ClaySectionTitle>
            {held && (
              /* Activation 5 (cause #7): the picked file, kept while the
                 student decides. Its name only: nothing of it has left. */
              <div data-kf-consent-file="" className="kf-well mt-3 flex items-center gap-3 rounded-2xl px-3.5 py-2.5">
                <ClayUploadFile width={32} height={32} className="shrink-0" />
                <FileName name={held} className="min-w-0 flex-1 text-sm font-medium text-foreground" />
              </div>
            )}
            <p className="mt-3 text-sm text-muted-foreground"><LatinText text={keepTogether(labels.intro)} /></p>
            <ul className="mt-3 space-y-2 text-sm text-foreground">
              <li className="kf-well rounded-2xl px-3.5 py-2.5"><LatinText text={keepTogether(labels.anthropic)} /></li>
              {askPhotos && (
                /* The camera screen (PAGE_READ_CONSENT_VERSION): photos of
                   pages go to Anthropic, which a text-only sentence did not say. */
                <li data-kf-consent-photos="" className="kf-well rounded-2xl px-3.5 py-2.5"><LatinText text={keepTogether(labels.photos)} /></li>
              )}
              <li className="kf-well rounded-2xl px-3.5 py-2.5"><LatinText text={keepTogether(labels.voyage)} /></li>
            </ul>
            <p className="mt-3 text-sm text-foreground"><LatinText text={keepTogether(labels.notSent)} /></p>
            <p className="mt-2 text-xs text-muted-foreground">
              <LatinText text={keepTogether(labels.withdrawHint)} />{' '}
              <Link href={privacyHref} className="whitespace-nowrap rounded underline hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {labels.privacyLink}
              </Link>
            </p>
            {failed && !signedOut && (
              <p role="alert" className="mt-3 text-sm font-medium text-danger">
                <LatinText text={labels.saveFailed} />
              </p>
            )}
            {signedOut && (
              /* The session is gone: "I agree" would fail the same way every
                 time, so the way on is to sign in again. Nothing was saved
                 and nothing was sent. */
              <p data-kf-consent-signed-out="" role="alert" className="mt-3 text-sm font-medium text-danger">
                <LatinText text={keepTogether(signIn.line)} />
              </p>
            )}
            <div className="mt-5 flex flex-col gap-2 sm:flex-row-reverse">
              {signedOut ? (
                /* A plain link, not next/link: a full page load (no prefetch,
                   no client cache), so the sign-in page starts from the
                   cookies the browser now holds. */
                <a data-kf-consent="sign-in" href={signIn.href} className={buttonVariants()}>
                  {signIn.button}
                </a>
              ) : (
                <Button data-kf-consent="accept" onClick={accept} disabled={busy}>
                  {busy ? labels.saving : labels.accept}
                </Button>
              )}
              <Button variant="secondary" data-kf-consent="not-now" onClick={() => decline('button')} disabled={busy}>
                {labels.notNow}
              </Button>
            </div>
          </div>
        )}
      </Sheet>
    </AiConsentContext.Provider>
  );
}
