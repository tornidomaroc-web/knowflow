import Link from 'next/link';
import { useTranslation as dictionaryFor, type Locale } from '@/lib/i18n';
import { keepLastTwo } from '@/lib/separator';
import { keepPricingNote } from '@/lib/keep-together';
import { uploadLimitLabel } from '@/lib/limit-messages';
import { PLAN_ROWS, planFigures, type PlanRow } from '@/lib/plans/plan-figures';
import { ProCheckout } from '@/components/plans/ProCheckout';
import type { Tier } from '@/types';

const fill = (s: string, k: string, v: string | number) => s.split(`{${k}}`).join(String(v));

/**
 * /pricing in design "C" (big item 8), web only: the middleware sends the
 * app's request for /pricing to the dashboard, the page has no native twin,
 * and nothing here changes that.
 *
 * ONE STRUCTURE, TWO CARDS. Each plan is the same clay card, in the same
 * order: the name (one line), the price and its period (one line), the six
 * rows of src/lib/plans/plan-figures.ts (the same labels, so the same
 * heights), then the button at the card's foot. Side by side (md and up) the
 * grid stretches both cards to one height and the list takes the slack, so
 * names, prices, the first row and the buttons each sit at one y; stacked
 * (a phone) every part keeps the same offset inside its card. design-c
 * check 40 (scripts/design-c/pricing.mjs) measures this and fails on a
 * forced wrong case.
 *
 * The row labels and "Up to {n}" are the app's approved paywall strings
 * (dashboard.iap, app v12); the two rows the paywall does not have and the
 * line under the cards were approved 2026-12-11 (docs/copy/ARABIC_STRINGS_public_v5.md).
 *
 * One gold: the Pro button. The Free button is the surface pill.
 */
export function PricingView({
  locale,
  checkoutInitial,
}: {
  locale: Locale;
  checkoutInitial?: { code: string; reference: string | null };
}) {
  const t = dictionaryFor(locale);
  const p = t.pricing;
  const iap = t.dashboard.iap;
  const isRtl = locale === 'ar';
  const label: Record<PlanRow, string> = {
    subjects: iap.rowSubjects,
    materials: iap.rowMaterials,
    questions: iap.rowQuestions,
    uploads: iap.rowUploads,
    summaries: p.rowSummaries,
    quizzes: p.rowQuizzes,
  };

  const card = (tier: Tier, plan: typeof p.free, action: React.ReactNode) => {
    const figures = planFigures(tier);
    return (
      <section data-kf-plan={tier} aria-labelledby={`plan-${tier}`} className="kf-card flex flex-col rounded-[1.625rem] p-5 lg:p-7">
        <h2 id={`plan-${tier}`} data-kf-plan-name="" className="text-[1.375rem] font-extrabold leading-[1.3] text-foreground">{plan.name}</h2>
        <p data-kf-plan-price="" className="mt-1.5 flex items-baseline gap-2 whitespace-nowrap">
          <bdi dir="ltr" className="text-[2.25rem] font-extrabold leading-[1.15] text-foreground">{plan.price}</bdi>
          <span className="text-[0.9375rem] font-semibold text-muted-foreground">{plan.period}</span>
        </p>
        <ul data-kf-plan-rows="" className="mt-4 flex-1 space-y-2">
          {PLAN_ROWS.map((row) => (
            <li key={row} data-kf-plan-row={row} className="kf-tile flex min-h-[2.75rem] items-center justify-between gap-3 rounded-[1.125rem] px-4 py-2">
              <span className="text-sm font-medium text-foreground">{label[row]}</span>
              <span className="shrink-0 whitespace-nowrap text-sm font-bold text-foreground" data-kf-plan-figure={figures[row]}>
                {fill(iap.upTo, 'n', figures[row])}
              </span>
            </li>
          ))}
        </ul>
        <div data-kf-plan-action="" className="mt-5">{action}</div>
      </section>
    );
  };

  return (
    <div data-kf-pricing="" className="py-6 [text-wrap:balance] lg:py-16" dir={isRtl ? 'rtl' : 'ltr'}>
      <div className="mx-auto max-w-4xl px-[1.125rem] md:px-6">
        <h1 className="text-start text-[2rem] font-extrabold leading-[1.2] text-foreground sm:text-5xl lg:text-center">{keepLastTwo(p.title)}</h1>
        <div className="mt-[1.625rem] grid grid-cols-1 gap-4 md:grid-cols-2 lg:mt-12 lg:gap-6">
          {card(
            'free',
            p.free,
            <Link
              href={`/${locale}/signup`}
              data-kf-plan-button="free"
              className="kf-pill inline-flex min-h-[3.375rem] w-full items-center justify-center rounded-full px-6 text-base font-bold text-foreground"
            >
              {p.free.button}
            </Link>
          )}
          {card(
            'pro',
            p.pro,
            <ProCheckout
              locale={locale}
              initial={checkoutInitial}
              labels={{
                button: p.pro.button,
                processing: p.pro.processing,
                unavailable: p.checkout.unavailable,
                misconfigured: p.checkout.misconfigured,
                failed: p.checkout.failed,
                reference: p.checkout.reference,
                active: iap.active,
              }}
            />
          )}
        </div>
        <p data-kf-pricing-note="" className="mx-auto mt-5 max-w-2xl text-center text-[0.8125rem] font-medium leading-[1.6] text-muted-foreground lg:mt-8">
          {keepLastTwo(keepPricingNote(fill(p.note, 'limit', uploadLimitLabel(locale))))}
        </p>
      </div>
    </div>
  );
}
