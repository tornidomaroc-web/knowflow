'use client'
import { useState, useEffect, useRef } from 'react';
import { createClient } from '@/lib/supabase/client';
import { initializePaddle, Paddle, Environments } from '@paddle/paddle-js';
import { useRouter } from 'next/navigation';
import type { Locale } from '@/lib/i18n';
import { withNext } from '@/lib/auth/next-path';
import { keepTogetherPricing } from '@/lib/keep-together';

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

/** Whether the signed-in account is Pro. Any failure is "no": the button stays, and the checkout API asks again. */
async function readsPro(): Promise<boolean> {
  try {
    const res = await fetch('/api/entitlement', { cache: 'no-store' });
    return res.ok && (await res.json())?.tier === 'pro';
  } catch {
    return false;
  }
}

/** After a payment the plan is asked for every 3 s for a minute (the webhook usually takes seconds), then every 15 s. */
const PAID_POLL_MS = 3000;
const PAID_POLLS = 20;
const PAID_SLOW_MS = 15000;

/**
 * This browser's note that THIS account has just paid, so a reload or a second
 * tab does not sell again while Paddle's webhook is on its way. It only ever
 * keeps the button off, for ten minutes at most; it never says anyone is Pro.
 * Storage can be refused (a private window): the note is then simply absent.
 */
const PAID_NOTE = 'kf-paid';
const PAID_NOTE_MS = 10 * 60 * 1000;
function notePaid(userId: string) {
  try { localStorage.setItem(PAID_NOTE, `${userId} ${Date.now()}`); } catch { /* see above */ }
}
function paidLately(userId: string): boolean {
  try {
    const [who, at] = (localStorage.getItem(PAID_NOTE) ?? '').split(' ');
    const age = Date.now() - Number(at);
    return who === userId && age >= 0 && age < PAID_NOTE_MS;
  } catch {
    return false;
  }
}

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
  // A ref: the press reads it after a request, when the script may have arrived since the last draw.
  const paddle = useRef<Paddle | undefined>(undefined);
  const payer = useRef<string | null>(null);
  const preview = initial !== undefined;
  const router = useRouter();

  useEffect(() => {
    if (preview) return;
    let live = true;
    (async () => {
      // The local session, so a visitor who is signed out costs no request.
      const { data } = await createClient().auth.getSession();
      if (!data.session) return;
      const pro = await readsPro();
      if (!live) return;
      if (pro) setStatus('pro');
      else if (paidLately(data.session.user.id)) setStatus('paid');
    })().catch(() => {});
    return () => { live = false; };
  }, [preview]);

  useEffect(() => {
    if (status !== 'paid') return;
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const ask = async (left: number) => {
      const pro = await readsPro();
      if (!live) return;
      if (pro) {
        setStatus('pro');
        // The dashboard the student came from is kept by the router as it was drawn for a Free student.
        router.refresh();
      } else timer = setTimeout(() => ask(left - 1), left > 1 ? PAID_POLL_MS : PAID_SLOW_MS);
    };
    timer = setTimeout(() => ask(PAID_POLLS), PAID_POLL_MS);
    return () => { live = false; clearTimeout(timer); };
  }, [status, router]);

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
        <p data-kf-plan-button="pro" data-kf-already-pro="" role="status" className="flex min-h-[3.375rem] w-full items-center justify-center text-center text-base font-extrabold text-foreground">
          {labels.active}
        </p>
      ) : (
      <button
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
