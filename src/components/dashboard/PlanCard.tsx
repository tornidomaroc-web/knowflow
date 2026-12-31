import { OfferLink } from '@/components/iap/OfferLink';
import { LatinText } from '@/components/ui/LatinText';
import { ClayStar } from '@/components/clay/ClayIcons';
import { useTranslation, type Locale } from '@/lib/i18n';
import { proFullFilesADay } from '@/lib/daily-caps';
import { planFigures } from '@/lib/plans/plan-figures';
import { UntilPaid } from '@/components/iap/WebOffer';
import { cn } from '@/lib/utils';
import { SeeProLink, StoreOffer } from './PlanCardStore';

/**
 * WHERE THE PAGE IS DRAWN, as far as Pro is concerned:
 *   web    a browser: the price and "Upgrade to Pro", to /pricing;
 *   store  shell 2 on (iapAllowed): every purchase word inside data-kf-iap,
 *          no price, and "See Pro" to the App Store paywall, only where the
 *          StoreKit plugin answers (never the Android shell);
 *   plain  build 8: no offer, and a Pro student sees the status lines alone.
 */
export type PlanSurface = 'web' | 'store' | 'plain';

const MUTED = 'text-[color:var(--clay-ask-muted)]';
const GOLD = 'text-[color:var(--accent)]';
const CARD = 'kf-ask rounded-[1.5rem] p-5 md:p-7';

function Title({ text }: { text: string }) {
  return (
    <h2 className="flex items-center gap-2.5 text-xl font-extrabold">
      <span className="section-icon inline-flex shrink-0"><ClayStar /></span>
      <span><LatinText text={text} /></span>
    </h2>
  );
}

export interface PlanCardProps {
  locale: Locale;
  surface: PlanSurface;
  isPro: boolean;
  /** Paddle's dates, already written out; at most one is set (src/lib/plans/account-plan.ts). */
  renewsOn: string | null;
  cancelsOn: string | null;
  /** Paddle could not say whether it renews or ends. */
  untilOn?: string | null;
  twoSubscriptions: boolean;
  /** /pricing, on the web only. */
  upgradeHref: string | null;
}

/**
 * THE PLAN, DIRECTLY UNDER THE STUDENT'S EMAIL (the owner's order, 2026-12-23):
 * one dark clay card, the same object before and after paying. Free: what the
 * student has now beside what Pro gives, and the page's one gold action. Pro:
 * that it is on, until when, and what it gives.
 *
 * Every figure is planFigures(), the code that enforces it. The words are the
 * paywall's and the pricing page's own, read from the dictionaries here so
 * that no caller can hand in another one.
 */
export function PlanCard({ locale, surface, isPro, renewsOn, cancelsOn, untilOn = null, twoSubscriptions, upgradeHref }: PlanCardProps) {
  const t = useTranslation(locale);
  const s = t.dashboard.settings;
  const iap = t.dashboard.iap;
  const pro = planFigures('pro');
  // The paywall's rows, in its order.
  const rows = [
    ['subjects', iap.rowSubjects],
    ['materials', iap.rowMaterials],
    ['questions', iap.rowQuestions],
    ['uploads', iap.rowUploads],
    ['summaries', t.pricing.rowSummaries],
    ['quizzes', t.pricing.rowQuizzes],
  ] as const;

  if (isPro) {
    const plain = surface === 'plain';
    return (
      <section data-kf-plan-card="pro" {...(surface === 'store' ? { 'data-kf-iap': 'status' } : {})} className={CARD}>
        {!plain && <Title text={iap.title} />}
        <p className={cn('text-lg font-extrabold', GOLD, !plain && 'mt-3')}><LatinText text={iap.active} /></p>
        {cancelsOn ? (
          <p data-kf-plan-date="ends" className="mt-0.5 text-sm font-semibold">{s.cancels} {cancelsOn}</p>
        ) : renewsOn ? (
          <p data-kf-plan-date="renews" className="mt-0.5 text-sm font-semibold">{s.renews} {renewsOn}</p>
        ) : untilOn ? (
          <p data-kf-plan-date="until" className="mt-0.5 text-sm font-semibold">{s.cancelSubscription.keepsAccess} {untilOn}</p>
        ) : null}
        {twoSubscriptions && !plain && <p data-kf-plan-two="" className="mt-0.5 text-sm font-semibold">{s.twoSubscriptions}</p>}
        <p className={cn('mt-1 text-sm font-medium', MUTED)}><LatinText text={s.proPlanDesc} /></p>
        {!plain && (
          <ul className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 md:grid-cols-3">
            {rows.map(([row, label]) => (
              <li key={row} className="flex flex-col">
                <span data-kf-plan-pro={row} className="text-xl font-extrabold tabular-nums">{iap.upTo.split('{n}').join(String(pro[row]))}</span>
                <span className={cn('text-[0.8125rem] font-medium', MUTED)}>{label}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    );
  }

  const web = surface === 'web' && upgradeHref;
  if (!web && surface !== 'store') return null;
  const free = planFigures('free');
  const action = 'kf-gold pressable flex min-h-[3rem] w-full items-center justify-center rounded-full px-7 text-base font-bold md:inline-flex md:w-auto';
  // One title, one table and one action in the markup: from md the title and
  // the action stack beside the table, by grid placement alone.
  const offer = (
    <section data-kf-plan-card="offer" className={cn(CARD, 'md:grid md:grid-cols-2 md:grid-rows-[1fr_1fr] md:gap-x-8')}>
      <div className="md:col-start-1 md:row-start-1 md:self-end">
        <Title text={iap.title} />
        <p className={cn('mt-2 text-sm font-medium', MUTED)}>{iap.lead.split('{n}').join(String(proFullFilesADay()))}</p>
      </div>
      <table className="mt-4 w-full border-separate border-spacing-0 text-sm md:col-start-2 md:row-span-2 md:row-start-1 md:mt-0">
        <thead>
          <tr className="text-xs">
            <td />
            <th scope="col" className={cn('w-16 pb-2 pt-2.5 text-center font-bold', MUTED)}>{s.now}</th>
            <th scope="col" className={cn('w-24 rounded-t-[1rem] bg-accent-subtle pb-2 pt-2.5 text-center font-extrabold', GOLD)}>{iap.givesHeading}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([row, label], i) => (
            <tr key={row} data-kf-plan-row={row}>
              <th scope="row" className="py-2.5 pe-2 text-start font-medium">{label}</th>
              <td data-kf-plan-now={row} className={cn('text-center font-semibold tabular-nums', MUTED)}>{free[row]}</td>
              <td data-kf-plan-pro={row} className={cn('bg-accent-subtle text-center text-lg font-extrabold tabular-nums', i === rows.length - 1 && 'rounded-b-[1rem]')}>{pro[row]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-4 md:col-start-1 md:row-start-2 md:self-start">
        {web ? (
          <>
            <p data-kf-plan-price="" className="mb-3 flex items-baseline justify-center gap-2 whitespace-nowrap md:justify-start">
              <bdi dir="ltr" className="text-2xl font-extrabold md:text-3xl">{t.pricing.pro.price}</bdi>
              <span className={cn('text-sm font-semibold', MUTED)}>{t.pricing.pro.period}</span>
            </p>
            <OfferLink place="settings" href={upgradeHref} data-kf-plan-action="" className={action}>{s.upgrade}</OfferLink>
          </>
        ) : (
          <SeeProLink locale={locale} className={action}>
            <span><LatinText text={iap.offerButton} /></span>
          </SeeProLink>
        )}
      </div>
    </section>
  );
  return web ? <UntilPaid>{offer}</UntilPaid> : <StoreOffer>{offer}</StoreOffer>;
}
