'use client';

import { useEffect, useRef, useState } from 'react';
import { Button, Card } from '@/components/ui';
import { ClaySectionTitle } from '@/components/clay/ClaySectionTitle';
import { ClayClock } from '@/components/clay/ClayIcons';
import { useRedraw } from '@/lib/use-redraw';
import { useSingleFlight } from '@/lib/use-single-flight';
import { usePlatform } from '@/components/platform/PlatformProvider';
import { ResumeSubscription, type ResumeOffer } from './ResumeSubscription';

export interface CancelSubscriptionLabels {
  heading: string;
  description: string;
  keepsAccess: string;
  noRefund: string;
  canResubscribe: string;
  openButton: string;
  confirmPrompt: string;
  confirmButton: string;
  keepButton: string;
  working: string;
  done: string;
  errorFailed: string;
  /** Shown when SOME subscriptions were scheduled and some were not. Carries
   *  {scheduled}, {failed} and {total} placeholders. Never say "nothing was
   *  changed" when something was. */
  errorPartial: string;
  /** Label before the support reference on a failure. */
  reference: string;
  /**
   * Shown when a subscription exists that this app cannot cancel, because it was
   * bought through another billing source. Never tell the customer it is
   * cancelled: it is not, and only they can end it, where they bought it.
   */
  errorElsewhere: string;
  /** Paddle could not be asked: true whether the subscription renews or ends. */
  unknownState: string;
  /** Of two subscriptions, one is set to end. Carries {date}. */
  oneEnding: string;
  /** The cancellation may or may not have been taken. Never "nothing was changed". */
  errorUnconfirmed: string;
}

export interface CancelSubscriptionCardProps {
  labels: CancelSubscriptionLabels;
  /** Formatted date the subscription runs until, or null if unknown. */
  accessUntil: string | null;
  /** True when a cancellation is already scheduled; the card then explains
   *  rather than offers, so a second click cannot read as a second cancellation. */
  alreadyScheduled: boolean;
  /** Paddle could not say whether it renews or ends. The button stays: a failed
   *  read must never take the exit away. */
  unknown?: boolean;
  /** Formatted: the other of two subscriptions ends on this day, and the button is for the one that renews. */
  oneEndsOn?: string | null;
  /** The web, and only where the cancellation may be taken back (src/lib/subscription/state.ts, resumeTarget). */
  resume?: ResumeOffer | null;
  /** Design previews only: the way back drawn at its second step. */
  previewOpen?: boolean;
}

/**
 * The gentler exit. Register #70, issue #96: before this existed, a paying
 * customer who wanted to stop being billed had to delete every byte of their
 * data.
 *
 * IT IS DELIBERATELY LIGHTER THAN <DeleteAccountCard/>, AND THE ASYMMETRY IS THE
 * POINT. That card hides behind a first click AND demands the account's own
 * email typed back, because deletion is unrecoverable: no soft delete, no grace
 * period, nothing restorable. Cancelling destroys nothing and is undone by
 * resubscribing, so giving it the same ceremony would MISLABEL A REVERSIBLE ACT
 * AS AN IRREVERSIBLE ONE — and weight that is spent everywhere stops meaning
 * anything where it matters. One click to open, one to confirm, no typing.
 *
 * It is also rendered ABOVE the delete card by the settings page, so the gentler
 * exit is seen first. A customer who only wants to stop paying should never
 * reach the destructive control looking for it, which is precisely how register
 * #70 describes the product today.
 *
 * THE THREE FACTS ARE SHOWN BEFORE THE DECISION, NOT AFTER IT: access continues
 * until the paid-for period ends, the current period is not refunded, and
 * resubscribing is possible. The no-refund line is not fine print — it follows
 * from this product having no refund code at all, and the defect would not be
 * the policy but shipping the button without saying so.
 */
export function CancelSubscriptionCard({
  labels,
  accessUntil,
  alreadyScheduled,
  unknown = false,
  oneEndsOn = null,
  resume = null,
  previewOpen = false,
}: CancelSubscriptionCardProps) {
  const native = usePlatform() === 'native';
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  /** What it renews with again, from the moment the route has said so. */
  const [resumed, setResumed] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reference, setReference] = useState<string | null>(null);
  const redraw = useRedraw();

  // Item 4j: one press, one request (src/lib/single-flight.ts); `busy` is
  // React state and cannot stop a second press that lands before it commits.
  const once = useSingleFlight();
  const onConfirm = once(confirmUnguarded);
  async function confirmUnguarded() {
    setBusy(true);
    setError(null);

    let response: Response;
    try {
      response = await fetch('/api/account/subscription/cancel', { method: 'POST' });
    } catch {
      // The answer was lost, not the request: it may have been taken.
      setReference(null);
      setError(labels.errorUnconfirmed);
      setBusy(false);
      return;
    }

    setReference(null);

    if (response.ok) {
      // No navigation and no reload: unlike deletion, the session is still
      // valid and the page is still theirs. The card states what now happens
      // at once, and the page is asked for again so that the plan card above
      // it stops saying "Renews". Only here: after a PARTIAL cancellation the
      // page would read "scheduled" from Paddle and take away this card's
      // error and its way to try the rest again.
      setDone(true);
      setResumed(null);
      setOpen(false);
      setBusy(false);
      redraw();
      return;
    }

    // A PARTIAL CANCELLATION MUST NOT BE REPORTED AS A FAILED ONE. The route
    // now sends the counts (#106 fix): `CancelPartial` means some of the
    // customer's subscriptions ARE scheduled to end, and telling them nothing
    // changed would be false — they would also not know that the rest are still
    // billing, which is the thing they need to act on.
    let body: { error?: string; scheduled?: number; failed?: number; total?: number; reference?: string } = {};
    try {
      body = await response.json();
    } catch {
      // Fall through: a body that is not the route's own (a gateway's page, a
      // cut connection) says nothing about what Paddle did.
    }

    if (body.error === 'CancelElsewhere') {
      // Checked FIRST. This is the only one the customer has to act
      // on somewhere else, and it must not be flattened into "try again".
      setError(labels.errorElsewhere);
    } else if (body.error === 'CancelPartial') {
      setError(
        labels.errorPartial
          .replace('{scheduled}', String(body.scheduled ?? 0))
          .replace('{failed}', String(body.failed ?? 0))
          .replace('{total}', String(body.total ?? 0))
      );
    } else if (body.error === 'CancelFailed' || body.error === 'Unauthorized') {
      // The only two that prove nothing was changed.
      setError(labels.errorFailed);
    } else {
      setError(labels.errorUnconfirmed);
    }
    setReference(body.reference ?? null);
    setBusy(false);
  }

  // The card says so at once and has its cancel button again; the page is asked
  // for again so that the plan card above stops saying "Ends on".
  function onResumed() {
    setResumed(resume?.labels.done ?? null);
    setDone(false);
    redraw();
  }

  // Set to end again since (another tab, another device): the page's word counts.
  const wasScheduled = useRef(alreadyScheduled);
  useEffect(() => {
    if (alreadyScheduled && !wasScheduled.current) setResumed(null);
    wasScheduled.current = alreadyScheduled;
  }, [alreadyScheduled]);
  // The button that was pressed is gone: a screen reader is taken to what it did.
  const back = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (resumed) back.current?.focus({ preventScroll: true }); }, [resumed]);

  const scheduled = done || (alreadyScheduled && !resumed);

  return (
    <Card data-kf-cancel-card={scheduled ? 'scheduled' : 'open'} className="p-5">
      <ClaySectionTitle icon={<ClayClock width={36} height={36} />} className="mb-3">{labels.heading}</ClaySectionTitle>

      {scheduled ? (
        <>
          <p className="text-sm text-foreground">
            {labels.done}
            {accessUntil ? ` ${accessUntil}` : ''}
          </p>
          {/* Apple 3.1.1: never in the app, whatever the page handed over. */}
          {resume && !native && <ResumeSubscription offer={resume} messages={labels} onResumed={onResumed} previewOpen={previewOpen} />}
        </>
      ) : (
        <>
          {/* Not once a new cancellation is under way: its answer may be lost. */}
          {resumed && !open && !error && <p ref={back} tabIndex={-1} data-kf-sub-note="resumed" className="mb-2 text-sm font-medium text-foreground focus:outline-none">{resumed}</p>}
          {/* Not beside the line above: the route has just read the subscription, and it renews. */}
          {unknown && !resumed && <p data-kf-sub-note="unknown" className="mb-2 text-sm font-medium text-foreground">{labels.unknownState}</p>}
          {oneEndsOn && (
            <p data-kf-sub-note="one-ending" className="mb-2 text-sm font-medium text-foreground">
              {labels.oneEnding.split('{date}')[0]}
              <bdi className="whitespace-nowrap">{oneEndsOn}</bdi>
              {labels.oneEnding.split('{date}')[1]}
            </p>
          )}
          <p className="mb-2 text-sm text-foreground">{labels.description}</p>
          <p className="mb-1 text-xs text-muted-foreground">
            {labels.keepsAccess}
            {accessUntil ? ` ${accessUntil}` : ''}
          </p>
          <p className="mb-1 text-xs text-muted-foreground">{labels.noRefund}</p>
          {/* Step Store-Shots-1: "you can subscribe again" invites a purchase the
              app cannot sell (Apple 3.1.1 / 3.1.3(f)), so the app leaves it out;
              the web keeps it. The spacing it carried moves to the line above. */}
          {native ? <div className="mb-3" /> : <p className="mb-4 text-xs text-muted-foreground">{labels.canResubscribe}</p>}

          {error && (
            <p role="alert" className="mb-4 text-sm font-medium text-danger">
              {error}
              {/* The reference is what makes "contact support" actionable: it is
                  the only handle a customer has on the log line that explains
                  what actually failed. Same pattern as the checkout route
                  (#109). Not a security boundary — it identifies a log entry,
                  never a subscription. */}
              {reference && (
                <span className="mt-1 block font-normal text-muted-foreground">
                  {labels.reference} {reference}
                </span>
              )}
            </p>
          )}

          {!open ? (
            <Button variant="secondary" onClick={() => setOpen(true)}>
              {labels.openButton}
            </Button>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-foreground">{labels.confirmPrompt}</p>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" onClick={onConfirm} disabled={busy}>
                  {busy ? labels.working : labels.confirmButton}
                </Button>
                <Button variant="ghost" onClick={() => setOpen(false)} disabled={busy}>
                  {labels.keepButton}
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </Card>
  );
}
