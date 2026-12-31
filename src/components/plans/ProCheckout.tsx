'use client'
import { useState, useEffect, useRef } from 'react';
import { createClient } from '@/lib/supabase/client';
import { initializePaddle, Paddle, Environments } from '@paddle/paddle-js';
import type { Locale } from '@/lib/i18n';
import { withNext } from '@/lib/auth/next-path';
import { keepTogetherPricing } from '@/lib/keep-together';
import { notePaid, notePro, paidLately, readsPro, untilPro } from '@/lib/paid-note';
import { useRedraw } from '@/lib/use-redraw';
import { useOfferSeen } from '@/components/iap/OfferLink';

export type ProCheckoutLabels = {
  button: string;
  processing: string;
  unavailable: string;
  misconfigured: string;
  failed: string;
  reference: string;
  /** Read in the button's place by an account that is already Pro. */
  active: string;
};

/**
 * The Pro card's button on /pricing: Paddle's overlay checkout. The page is a
 * server component that reads the plan figures from the limits code, and only
 * this button runs in the browser. The flow: no session -> /login, which
 * returns here; the checkout API's transaction -> Paddle's overlay; a STABLE CODE -> the
 * sentence from the reader's own locale, with the reference the API logged.
 * The labels arrive as props, so the client bundle carries no dictionary.
 *
 * AN ACCOUNT THAT IS PRO IS NOT SOLD PRO AGAIN (web limit offer). The page is prerendered and knows no
 * student, so the button asks for the plan once it is alive and gives way to
 * one line for an account that is already Pro. The API refuses such an account
 * as well (409 `already_pro`), whatever this page managed to read. After a
 * completed payment the button stays off until the plan says Pro, after a
 * reload too: Paddle's webhook takes some seconds, and until then nothing on
 * the server could tell a second press from a first.
 *
 * `initial` exists for /preview/pricing only (a 404 on production): it draws
 * the error state the API's answer would put on screen, with no request.
 *
 * The message sits ABOVE the button, so the button stays at the card's foot
 * in the error state too and the two cards' buttons stay aligned.
 */
export function ProCheckout({
  locale,
  labels,
  initial,
}: {
  locale: Locale;
  labels: ProCheckoutLabels;
  initial?: { code: string; reference: string | null };
}) {
  const messages: Record<string, string> = {
    checkout_unavailable: labels.unavailable,
    checkout_misconfigured: labels.misconfigured,
  };
  const [status, setStatus] = useState<'idle' | 'loading' | 'error' | 'paid' | 'pro'>(
    initial ? (initial.code === 'already_pro' ? 'pro' : 'error') : 'idle'
  );
  const [errorMsg, setErrorMsg] = useState(initial ? messages[initial.code] ?? labels.failed : '');
  /** The reference the checkout API logged alongside the real cause, so a user
   *  report can be joined to the exact server log line. Null when the request
   *  never reached the server. */
  const [errorRef, setErrorRef] = useState<string | null>(initial?.reference ?? null);
  /** Pro became active on this screen, after a payment: a mark for the motion in globals.css, read by nothing else. */
  const [arrived, setArrived] = useState(false);
  // A ref: the press reads it after a request, when the script may have arrived since the last draw.
  const paddle = useRef<Paddle | undefined>(undefined);
  const payer = useRef<string | null>(null);
  /** Signed in and not Pro: whose sight of this button is noted (src/lib/funnel.ts, `pricing`). A visitor who is signed out is nobody. */
  const [reader, setReader] = useState<string | undefined>(undefined);
  const button = useRef<HTMLButtonElement>(null);
  useOfferSeen(button, 'pricing', reader);
  const preview = initial !== undefined;
  const redraw = useRedraw();

  useEffect(() => {
    if (preview) return;
    let live = true;
    (async () => {
      // The local session, so a visitor who is signed out costs no request.
      const { data } = await createClient().auth.getSession();
      if (!data.session) return;
      const pro = await readsPro();
      if (!live) return;
      if (pro) {
        setStatus('pro');
        // Pro from the App Store or another device: the dashboard this tab drew earlier may still say Free.
        notePro(data.session.user.id);
      }
      else if (paidLately(data.session.user.id)) setStatus('paid');
      else setReader(data.session.user.id);
    })().catch(() => {});
    return () => { live = false; };
  }, [preview]);

  useEffect(() => {
    if (status !== 'paid') return;
    return untilPro(() => {
      setStatus('pro');
      setArrived(true);
      // The dashboard the student came from is kept by the router as it was drawn for a Free student. This lasts while
      // they stay here; for one who leaves first, the dashboard asks for itself (WebOffer.tsx, PaidSync).
      redraw();
    });
  }, [status, redraw]);

  /**
   * The BROWSER half of the Paddle environment. `src/lib/paddle.ts` made the
   * server half configuration-driven; this literal was left at 'production',
   * which meant a sandbox token asked PRODUCTION Paddle to open a checkout for
   * a transaction that only exists in sandbox. The server succeeded, the
   * overlay rendered "Something went wrong", the console said nothing, and the
   * server log knew nothing -- the failure was invisible from every side.
   *
   * PRODUCTION REMAINS THE DEFAULT, exactly as on the server: only the literal
   * string `sandbox` switches, so unset, empty, misspelled or differently-cased
   * values all resolve to production and no existing deployment moves.
   *
   * `NEXT_PUBLIC_` is required, not stylistic -- this runs in the browser, and
   * a bare `PADDLE_ENV` is not inlined into the client bundle. That is also why
   * this cannot read the server's variable: the two halves are configured
   * separately by construction, which is the whole reason this defect existed.
   */
  const paddleEnvironment: Environments =
    process.env.NEXT_PUBLIC_PADDLE_ENV === 'sandbox' ? 'sandbox' : 'production';

  useEffect(() => {
    const token = process.env.NEXT_PUBLIC_PADDLE_CLIENT_TOKEN;

    /**
     * WARNS, AND DELIBERATELY DOES NOT THROW. The server-side guard in
     * `src/lib/paddle.ts` refuses to start on a key/environment mismatch, and
     * that is right there: it fails three API routes closed. The same mechanism
     * here would be a WORSE trade, because this is a public marketing page --
     * throwing would blank /pricing for every visitor to prevent a checkout
     * error that only affects someone who clicks. So the mismatch is named
     * loudly and the page still renders.
     *
     * This exists because its absence cost a full diagnostic round: Paddle's
     * overlay reports a generic white box, our console was silent, and nothing
     * anywhere named the actual cause.
     */
    if (token) {
      const tokenIsSandbox = token.startsWith('test_');
      if (tokenIsSandbox !== (paddleEnvironment === 'sandbox')) {
        console.error(
          `[paddle] environment/token mismatch: NEXT_PUBLIC_PADDLE_ENV resolves to ` +
            `'${paddleEnvironment}' but the client token ` +
            `${tokenIsSandbox ? 'is' : 'is not'} a sandbox token ` +
            `(sandbox tokens start with 'test_'). Checkout will fail with a generic ` +
            `"Something went wrong" overlay until these agree.`
        );
      }
    }

    // No pwCustomer and no pwAuth: Paddle Retain (ProfitWell) is not set up.
    initializePaddle({
      environment: paddleEnvironment,
      token: token!,
      eventCallback: (event) => {
        if (String(event.name) === 'checkout.completed' && payer.current) notePaid(payer.current);
        if (String(event.name) === 'checkout.completed') setStatus('paid');
      },
    }).then((instance) => { paddle.current = instance; });
  }, [paddleEnvironment]);

  return (
    <div data-kf-pro-checkout="" className="flex flex-col gap-2.5">
      {status === 'error' && (
        <p role="alert" data-kf-checkout-error={initial?.code ?? ''} className="text-center text-[0.8125rem] font-medium leading-[1.5] text-danger">
          {keepTogetherPricing(errorMsg)}
          {errorRef && (
            <span className="mt-1 block" data-kf-checkout-reference="">
              {labels.reference} <bdi dir="ltr">{errorRef}</bdi>
            </span>
          )}
        </p>
      )}
      {status === 'pro' ? (
        <p data-kf-plan-button="pro" data-kf-already-pro="" data-kf-moment={arrived ? 'pro' : undefined} role="status" className="flex min-h-[3.375rem] w-full items-center justify-center text-center text-base font-extrabold text-foreground">
          {labels.active}
        </p>
      ) : (
      <button
        ref={button}
        data-kf-plan-button="pro"
        onClick={async () => {
          const supabase = createClient();
          const { data: { user } } = await supabase.auth.getUser();
          if (!user) {
            window.location.href = withNext(`/${locale}/login`, 'pricing');
            return;
          }
          payer.current = user.id;
          // Paid in another tab since this one was drawn.
          if (paidLately(user.id)) {
            setStatus('paid');
            return;
          }
          setStatus('loading');
          try {
            const res = await fetch('/api/paddle/checkout', { method: 'POST' });
            const data = await res.json();

            if (data.transactionId) {
              if (!paddle.current) {
                // Paddle's script did not load (blocked, or offline): say so, where the press used to do nothing.
                setErrorMsg(labels.unavailable);
                setErrorRef(null);
                setStatus('error');
                return;
              }
              paddle.current.Checkout.open({ transactionId: data.transactionId });
              setStatus('idle');
              return;
            }

            if (data.error === 'already_pro') {
              setStatus('pro');
              notePro(user.id);
              return;
            }

            // The session lapsed between the check above and this call.
            if (res.status === 401) {
              window.location.href = withNext(`/${locale}/login`, 'pricing');
              return;
            }

            // The API answers with a STABLE CODE, never prose. The
            // sentence the user reads is chosen here, from their own
            // locale bundle. This is what stopped an Arabic user being
            // shown the literal English string 'Internal Server Error'.
            setErrorMsg(messages[data.error] ?? labels.failed);
            setErrorRef(typeof data.reference === 'string' ? data.reference : null);
            setStatus('error');
          } catch {
            // The request never completed, so there is no code to
            // translate and no reference to quote. Retrying is the right
            // advice, which is what `unavailable` says.
            setErrorMsg(labels.unavailable);
            setErrorRef(null);
            setStatus('error');
          }
        }}
        disabled={status === 'loading' || status === 'paid'}
        className="kf-gold inline-flex min-h-[3.375rem] w-full items-center justify-center rounded-full px-6 text-base font-extrabold disabled:opacity-60"
      >
        {status === 'loading' || status === 'paid' ? labels.processing : labels.button}
      </button>
      )}
    </div>
  );
}
