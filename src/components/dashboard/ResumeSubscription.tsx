'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui';
import { useSingleFlight } from '@/lib/use-single-flight';
import type { CancelSubscriptionLabels } from './CancelSubscriptionCard';

export interface ResumeSubscriptionLabels {
  openButton: string;
  /** Carries {date} and {price}: pressing the button after it agrees to be charged. */
  confirmPrompt: string;
  confirmButton: string;
  keepButton: string;
  working: string;
  done: string;
}

/** What the page hands over where a cancellation may be taken back; null everywhere else, and always in the app. */
export interface ResumeOffer {
  labels: ResumeSubscriptionLabels;
  /** Formatted: the day it would renew. */
  renewsOn: string;
  /** The pricing page's own string. */
  price: string;
}

/**
 * THE WAY BACK FROM A CANCELLATION, under the card's "Your subscription is
 * cancelled". Two steps, like cancelling; the second names the day and the
 * price, because it starts the charges again.
 *
 * The web only (Apple 3.1.1): the page does not send the offer to a shell, the
 * card does not draw it there, and the route refuses it.
 */
export function ResumeSubscription({ offer, messages, onResumed, previewOpen = false }: {
  offer: ResumeOffer;
  messages: Pick<CancelSubscriptionLabels, 'errorFailed' | 'errorUnconfirmed' | 'unknownState' | 'canResubscribe' | 'reference'>;
  onResumed: () => void;
  previewOpen?: boolean;
}) {
  const { labels } = offer;
  const [open, setOpen] = useState(previewOpen);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reference, setReference] = useState<string | null>(null);

  /** One try's answer was lost: Paddle may have taken it, whatever a later try is told. */
  const unsure = useRef(false);
  // The first button is gone: focus goes to what pressing the next one agrees to.
  const prompt = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (open && !previewOpen) prompt.current?.focus({ preventScroll: true }); }, [open, previewOpen]);

  const once = useSingleFlight();
  const onConfirm = once(confirmUnguarded);
  async function confirmUnguarded() {
    setBusy(true);
    setError(null);
    setReference(null);
    // Anything lost or unreadable stays "could not confirm": Paddle may have taken it.
    let said = messages.errorUnconfirmed;
    try {
      const response = await fetch('/api/account/subscription/resume', { method: 'POST' });
      const body: { resumed?: boolean; error?: string; reference?: string } = await response.json();
      if (response.ok && body.resumed) {
        onResumed();
        return;
      }
      // These say that nothing was sent, or that a read showed nothing changed.
      if (body.error === 'ResumeRefused' || body.error === 'ResumeNotHere' || body.error === 'Unauthorized') said = messages.errorFailed;
      else if (body.error === 'ResumeUnread') said = messages.unknownState;
      else if (body.error === 'ResumeEnded') said = messages.canResubscribe;
      setReference(body.reference ?? null);
    } catch {
      // `said` as it stands.
    }
    // "Nothing was changed" and "it stays cancelled" are about this try alone. That it has ended is Paddle's own word.
    if (said === messages.errorUnconfirmed) unsure.current = true;
    else if (unsure.current && said !== messages.canResubscribe) said = messages.errorUnconfirmed;
    setError(said);
    setBusy(false);
  }

  const filled: Record<string, string> = { '{date}': offer.renewsOn, '{price}': offer.price };

  return (
    <div data-kf-resume={open ? 'confirm' : 'offer'} className="mt-4 space-y-3">
      {error && (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
          {reference && (
            <span className="mt-1 block font-normal text-muted-foreground">
              {messages.reference} {reference}
            </span>
          )}
        </p>
      )}
      {!open ? (
        <Button variant="secondary" onClick={() => setOpen(true)}>{labels.openButton}</Button>
      ) : (
        <>
          <p ref={prompt} tabIndex={-1} data-kf-resume-prompt="" className="text-sm text-foreground focus:outline-none">
            {labels.confirmPrompt.split(/(\{date\}|\{price\})/).map((part, i) =>
              filled[part] ? <bdi key={i} dir={part === '{price}' ? 'ltr' : undefined} className="whitespace-nowrap">{filled[part]}</bdi> : part
            )}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={onConfirm} disabled={busy}>
              {busy ? labels.working : labels.confirmButton}
            </Button>
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={busy}>
              {labels.keepButton}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
