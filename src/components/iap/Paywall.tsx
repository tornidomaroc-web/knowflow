'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Button, Card } from '@/components/ui';
import { LatinText } from '@/components/ui/LatinText';
import { keepTogetherPaywall } from '@/lib/keep-together';
import { useIap } from './IapProvider';
import { PriceSentence } from './PriceText';
import { ClayStar } from '@/components/clay/ClayIcons';
import { storeBridge } from '@/lib/iap/bridge';
import {
  loadProduct,
  postVerify,
  purchaseFlow,
  restoreFlow,
  shownAfter,
  type IapDeps,
  type IapReport,
  type PaywallState,
} from '@/lib/iap/flow';
import type { IapSource } from '@/lib/iap/events';
import { reportIapEvent, takeIapSource } from '@/lib/iap/report';
import type { useTranslation } from '@/lib/i18n';

type Dictionary = ReturnType<typeof useTranslation>;
/** The paywall's words, and the pricing page's two row names. Built by the server (src/lib/iap/figures.ts, paywallLabels): reading them here would put both dictionaries in this page's script. */
export type PaywallLabels = Dictionary['dashboard']['iap'] & Pick<Dictionary['pricing'], 'rowSummaries' | 'rowQuizzes'>;

/** What Pro gives, read from the limits code by the page (never typed here). */
export interface PaywallFigures {
  subjects: number;
  materials: number;
  questions: number;
  uploads: number;
  summaries: number;
  quizzes: number;
  /** Files a day Pro takes all the way, for the lead (src/lib/daily-caps.ts, proFullFilesADay). */
  fullFiles: number;
}

export interface PaywallProps {
  labels: PaywallLabels;
  figures: PaywallFigures;
  userId: string;
  /** The server's reading: Pro from Apple, Pro from elsewhere, or not Pro. */
  pro: 'apple' | 'web' | null;
  termsHref: string;
  privacyHref: string;
  /** Design previews: a fixed state and a fixed StoreKit-shaped price, no plugin. */
  preview?: { state: PaywallState; price: string | null };
}

const BUSY: PaywallState[] = ['loading', 'purchasing', 'restoring'];
/** States after which the buy button stays (a retry is possible). */
const CAN_BUY: PaywallState[] = ['ready', 'failed', 'purchase-unknown', 'restore-none', 'restore-failed'];
/** States that keep Restore Purchases on screen: at the foot of the page, and in the card itself in 'verify-failed', whose line names it. */
const CAN_RESTORE: PaywallState[] = ['ready', 'unavailable', 'failed', 'purchase-unknown', 'verify-failed', 'restore-none', 'restore-failed', 'pending', 'other-account', 'not-this-account'];

const fill = (s: string, k: string, v: string | number) => s.split(`{${k}}`).join(String(v));

/**
 * THE PAYWALL (iOS 1.1, item 4d, app half; shell 2 only, the page refuses
 * any other shell). Everything on it sits inside ONE element marked
 * `data-kf-iap`, the only place the app's wording rule lets purchase words
 * stand in shell 2 (scripts/lib/app-wording.mjs).
 *
 * The price is StoreKit's `displayPrice`, in the student's own storefront
 * and currency, never a number typed in this code: with no product (no Paid
 * Applications Agreement yet, no network, an unsupported storefront) there is
 * no price, so there is no Subscribe button either ('unavailable').
 *
 * SUBSCRIBE STANDS ALONE UNDER THE PRICE (2026-12-31). Restore Purchases stood
 * right under it at the same width, and of 45 students six pressed it, none of
 * them a subscriber, against two who pressed Subscribe. It is now a small link
 * at the foot of the page, after a question only a subscriber says yes to
 * (3.1.1 asks for a way to restore, not for its place).
 *
 * Guideline 3.1.2 (auto-renewable subscriptions): the title, the length (a
 * month), the price per month, the auto-renew terms, and links to the Terms
 * of Use and the Privacy Policy, all on the screen where the student buys.
 */
export function Paywall({ labels, figures, userId, pro, termsHref, privacyHref, preview }: PaywallProps) {
  const iap = useIap();
  const initial: PaywallState = preview?.state ?? (pro === 'apple' ? 'pro-apple' : pro === 'web' ? 'pro-web' : 'loading');
  const [state, setState] = useState<PaywallState>(initial);
  const [price, setPrice] = useState<string | null>(preview?.price ?? null);
  const [deps, setDeps] = useState<IapDeps | null>(null);
  const [manageFailed, setManageFailed] = useState(false);
  // Commercial gap, step 2: where this visit started, taken once (the link
  // that was pressed noted it), and sent with every event of the visit.
  const source = useRef<IapSource | null>(null);
  const opened = useRef(false);
  // A purchase of this visit that could not be confirmed (flow.ts, shownAfter).
  const unsure = useRef(false);
  const answer = useRef<HTMLParagraphElement>(null);
  const pressed = useRef(false);
  // Restore is pressed at the foot of the page and answered in the card above it.
  useEffect(() => {
    if (pressed.current) answer.current?.scrollIntoView({ block: 'nearest' });
  }, [state]);

  useEffect(() => {
    if (preview) return;
    // The paywall's events (src/lib/iap/events.ts): sent and forgotten, never
    // awaited. An account that is already Pro is not on the way to Pro, so
    // its visit records nothing.
    if (source.current === null) source.current = takeIapSource();
    const from = source.current;
    const report: IapReport | undefined = pro ? undefined : (event, detail) => reportIapEvent(event, from, detail);
    if (report && !opened.current) {
      opened.current = true;
      report('paywall_opened');
    }
    const call = storeBridge();
    if (!call) {
      if (!pro) {
        setState('unavailable');
        report?.('products_unavailable', 'no-plugin');
      }
      return;
    }
    const d: IapDeps = { call, verify: (jws, pressed) => postVerify(jws, pressed), report };
    setDeps(d);
    if (pro) return;
    let gone = false;
    loadProduct(call, report).then((p) => {
      if (gone) return;
      setPrice(p?.displayPrice ?? null);
      setState(p ? 'ready' : 'unavailable');
    });
    return () => {
      gone = true;
    };
  }, [preview, pro]);

  async function run(kind: 'purchase' | 'restore') {
    if (!deps) return;
    pressed.current = true;
    setState(kind === 'purchase' ? 'purchasing' : 'restoring');
    const next = shownAfter(kind === 'purchase' ? await purchaseFlow(userId, deps) : await restoreFlow(deps), unsure.current);
    if (next === 'purchase-unknown') unsure.current = true;
    // A cancelled sheet is not a message: back to the offer as it was.
    setState(next === 'ready' && !price ? 'unavailable' : next);
    // The provider, not this screen, brings the plan to the screen: the student may be gone from here.
    if (next === 'success' || next === 'pro-web') iap?.onPro();
  }

  const message: Partial<Record<PaywallState, string>> = {
    loading: labels.loading,
    unavailable: labels.unavailable,
    purchasing: labels.purchasing,
    restoring: labels.restoring,
    pending: labels.pending,
    success: labels.success,
    failed: labels.failed,
    'purchase-unknown': labels.purchaseUnknown,
    'verify-failed': labels.verifyFailed,
    'restore-none': labels.restoreNone,
    'restore-failed': labels.restoreFailed,
    'other-account': labels.otherAccount,
    'not-this-account': labels.notThisAccount,
  };
  const tone = (['failed', 'purchase-unknown', 'restore-failed', 'verify-failed', 'other-account', 'not-this-account'] as PaywallState[]).includes(state)
    ? 'text-danger'
    : state === 'success'
      ? 'text-success'
      : 'text-muted-foreground';
  const isPro = state === 'pro-apple' || state === 'pro-web' || state === 'success';
  const rows: [string, number][] = [
    [labels.rowSubjects, figures.subjects],
    [labels.rowMaterials, figures.materials],
    [labels.rowQuestions, figures.questions],
    [labels.rowUploads, figures.uploads],
    [labels.rowSummaries, figures.summaries],
    [labels.rowQuizzes, figures.quizzes],
  ];

  return (
    <div data-kf-iap="paywall" data-kf-paywall={state} className="mx-auto max-w-lg space-y-5 [text-wrap:pretty]">
      <header className="flex flex-col items-start gap-3">
        <span aria-hidden="true" className="kf-chip inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary-subtle">
          <ClayStar />
        </span>
        <div className="w-full min-w-0">
          <h1 className="kf-title text-2xl font-bold text-foreground">
            <LatinText text={labels.title} />
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            <LatinText text={fill(labels.lead, 'n', figures.fullFiles)} />
          </p>
        </div>
      </header>

      <Card className="p-5">
        <h2 className="text-[1.0625rem] font-extrabold text-foreground">
          <LatinText text={labels.givesHeading} />
        </h2>
        <ul className="mt-3 space-y-2" data-kf-paywall-rows="">
          {rows.map(([label, n]) => (
            <li key={label} className="kf-tile flex min-h-[3rem] items-center justify-between gap-3 rounded-[1.125rem] px-4 py-2">
              <span className="text-sm font-medium text-foreground">
                <LatinText text={label} />
              </span>
              <span className="shrink-0 text-sm font-bold text-foreground" data-kf-paywall-figure={n}>
                {fill(labels.upTo, 'n', n)}
              </span>
            </li>
          ))}
        </ul>
      </Card>

      {isPro ? (
        <Card className="p-5" data-kf-paywall-status="">
          <p className="text-base font-semibold text-success">
            <LatinText text={state === 'success' ? labels.success : labels.active} />
          </p>
          {state === 'pro-apple' && (
            <>
              <Button
                variant="secondary"
                data-kf-iap-manage=""
                className="mt-4 flex w-full"
                onClick={async () => {
                  setManageFailed(false);
                  try {
                    if (deps) await deps.call('manageSubscriptions');
                  } catch {
                    setManageFailed(true);
                  }
                }}
              >
                {/* One flex item: the Button's gap-2 would sit between the Arabic text and the "App Store" isolate. */}
                <span><LatinText text={labels.manage} /></span>
              </Button>
              {manageFailed && (
                <p role="alert" className="mt-2 text-xs text-danger">
                  <LatinText text={labels.manageFailed} />
                </p>
              )}
            </>
          )}
        </Card>
      ) : (
        <Card className="p-5">
          {price && (
            <p className="text-center text-2xl font-extrabold text-foreground" data-kf-paywall-price="">
              <PriceSentence template={labels.pricePerMonth} price={price} />
            </p>
          )}
          {message[state] && (
            <p ref={answer} role="status" aria-live="polite" className={`mt-3 scroll-my-28 text-center text-sm font-medium ${tone}`} data-kf-paywall-message={state}>
              <LatinText text={keepTogetherPaywall(message[state]!)} />
            </p>
          )}
          {price && CAN_BUY.includes(state) && (
            <Button className="mt-4 flex w-full" data-kf-paywall-buy="" onClick={() => run('purchase')}>
              <span><LatinText text={labels.subscribe} /></span>
            </Button>
          )}
          {BUSY.includes(state) && state !== 'loading' && (
            <Button className="mt-4 flex w-full" disabled aria-busy="true">
              <span><LatinText text={labels.subscribe} /></span>
            </Button>
          )}
          {state === 'verify-failed' && (
            <Button className="mt-4 flex w-full" data-kf-paywall-restore="" onClick={() => run('restore')}>
              <span><LatinText text={labels.restore} /></span>
            </Button>
          )}
          {price && (
            <p className="mt-4 text-xs leading-5 text-muted-foreground" data-kf-paywall-disclosure="">
              <PriceSentence template={keepTogetherPaywall(labels.disclosure)} price={price} />
            </p>
          )}
        </Card>
      )}

      <nav className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm" data-kf-paywall-legal="">
        <Link href={termsHref} className="inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline">
          <LatinText text={labels.terms} />
        </Link>
        <Link href={privacyHref} className="inline-flex min-h-11 items-center font-medium text-primary underline-offset-4 hover:underline">
          <LatinText text={labels.privacy} />
        </Link>
      </nav>

      {CAN_RESTORE.includes(state) && state !== 'verify-failed' && (
        <p className="flex flex-wrap items-center justify-center gap-x-2 text-[0.8125rem] text-muted-foreground" data-kf-paywall-restore-row="">
          <span data-kf-paywall-restore-ask="">{labels.restoreAsk}</span>
          <button type="button" className="inline-flex min-h-11 items-center font-medium text-foreground underline underline-offset-4" data-kf-paywall-restore="" onClick={() => run('restore')}>
            <span><LatinText text={labels.restore} /></span>
          </button>
        </p>
      )}
    </div>
  );
}
