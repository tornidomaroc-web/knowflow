'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { Card, buttonVariants } from '@/components/ui';
import { LatinText } from '@/components/ui/LatinText';
import { ClaySectionTitle } from '@/components/clay/ClaySectionTitle';
import { ClayStar } from '@/components/clay/ClayIcons';
import { cn } from '@/lib/utils';
import { resolveLocale, useTranslation } from '@/lib/i18n';
import { PRO_LIMITS, SUBJECT_FILES_REFUSAL } from '@/lib/limits';
import type { IapSource } from '@/lib/iap/events';
import { noteIapSource } from '@/lib/iap/report';
import { useIap, useStore } from './IapProvider';
import { useWebOffer } from './WebOffer';
import { STORE_ATTRIBUTE } from '@/lib/iap/bridge';

/** The paywall's address (src/app/[locale]/dashboard/pro/page.tsx). Never /pricing. */
export function paywallHref(locale: string): string {
  return `/${locale}/dashboard/pro`;
}

/**
 * Whether an entry point may show, and where it leads. In the app: shell 2 (the
 * provider exists), not Pro, and the plugin answers; it leads to the paywall
 * inside the app. On the web: a student who is not Pro (`useWebOffer`, null in
 * every shell); it leads to the web's own plans page.
 */
function useOfferVisible(): { visible: boolean; locale: string; label: string; href: string; web: boolean } {
  const iap = useIap();
  const { call } = useStore();
  const web = useWebOffer();
  if (web) return { visible: true, locale: web.locale, label: web.label, href: web.href, web: true };
  if (!iap || !iap.offer) return { visible: false, locale: 'en', label: '', href: '', web: false };
  return { visible: !!call || !!iap.preview, locale: iap.locale, label: iap.offerLabel, href: paywallHref(iap.locale), web: false };
}

/**
 * The offer's mark. `data-kf-iap` means "purchase words allowed here" to the
 * app's own probe and to every check of a shell's screen, and none may appear
 * outside shell 2, so the web's offer carries a mark of its own.
 */
function offerMark(web: boolean, name: string) {
  return web ? { 'data-kf-web-offer': name } : { 'data-kf-iap': name };
}

/** The refusal codes the offer follows (src/lib/rate-limit.ts, src/lib/ai-allowance.ts). */
export const OFFER_REFUSALS: readonly string[] = ['daily-limit', 'ai-allowance-used'];

/** Whether a refusal code is one Pro lifts. */
export function offersPro(code: unknown): boolean {
  return typeof code === 'string' && OFFER_REFUSALS.includes(code);
}

/**
 * SUMMARIES AND QUIZZES (commercial gap, step 2). Their day's cap is 5 on
 * BOTH plans (src/lib/rate-limit.ts, DAILY_CAPS), so under a `daily-limit`
 * refusal of theirs an offer would sell what Pro does not give: none is shown.
 * The 30-day AI allowance is the one refusal of theirs Pro does lift (1.00
 * against 5.00 USD, src/lib/ai-allowance.ts), so that code alone keeps it.
 */
export const SAME_DAY_CAP_OFFER_REFUSALS: readonly string[] = ['ai-allowance-used'];

export function offersProWhereDayCapIsEqual(code: unknown): boolean {
  return typeof code === 'string' && SAME_DAY_CAP_OFFER_REFUSALS.includes(code);
}

/** Whether a refusal is the files-in-a-subject limit (403 from /api/ingest and /api/page-read). */
export function isSubjectFilesRefusal(status: number, code: unknown): boolean {
  return status === 403 && code === SUBJECT_FILES_REFUSAL;
}

/**
 * THE BUTTON UNDER A DAILY-LIMIT OR AI-ALLOWANCE REFUSAL (shell 2, and the web).
 * Rendered by the refusal surfaces whenever the refusal carries the code
 * `daily-limit` or `ai-allowance-used`; it shows nothing in build 8, for a Pro
 * account, or in a shell without the plugin. In the app it links to the
 * paywall inside the app, never to a web purchase page (3.1.1). `from` is the
 * screen, noted for the paywall's events when the link is pressed (the web
 * records none).
 */
export function ProOfferButton({ className, from }: { className?: string; from: IapSource }) {
  const { visible, label, href, web } = useOfferVisible();
  if (!visible) return null;
  return (
    <span {...offerMark(web, 'offer')} className={cn('mt-3 block', className)}>
      <Link href={href} onClick={() => noteIapSource(from)} className={cn(buttonVariants({ variant: 'secondary' }), 'w-full sm:w-auto')}>
        <span><LatinText text={label} /></span>
      </Link>
    </span>
  );
}

/** Settings, shell 2, a free account: the plan card's place, one card, one button. */
export function ProOfferCard({ title, body, button }: { title: string; body: string; button: string }) {
  const { visible, locale, web } = useOfferVisible();
  if (!visible) return null;
  // The web's Settings has its own plan card with its own Upgrade.
  if (web) return null;
  return (
    <Card data-kf-iap="plan" className="p-5">
      <ClaySectionTitle icon={<ClayStar />}>
        <LatinText text={title} />
      </ClaySectionTitle>
      <p className="mt-3 text-sm text-muted-foreground">
        <LatinText text={body} />
      </p>
      <Link href={paywallHref(locale)} onClick={() => noteIapSource('settings')} className={cn(buttonVariants({ variant: 'primary' }), 'mt-4 w-full sm:w-auto')}>
        <span><LatinText text={button} /></span>
      </Link>
    </Card>
  );
}

/**
 * THE HOME'S WAY TO PRO (commercial gap, step 2): a free student in the iOS
 * app, from the first day. It is the last row of the allowance card, under
 * the three rings: the home's first task (the steps, or the Ask card) and the
 * two cards after it keep their place, and the offer sits beside the numbers
 * it raises. The same three approved strings as the Settings card (the name,
 * the one line, "See Pro"), in one marked element.
 *
 * Nothing at all on the web, in build 8 or for a Pro account (no provider,
 * or `offer` false): those homes are the homes they were, node for node.
 *
 * DECIDED BEFORE FIRST PAINT (D3 item 1). It used to wait for `useStore()`
 * after mount, so on the iOS app it arrived after the first frame and pushed
 * the cards under the allowance card down by its own height. Now a free
 * account at shell 2 gets it in the SERVER markup, and globals.css shows it
 * only under `html[data-kf-store]`, which the head's boot script sets before
 * paint exactly when `storeBridge()` will answer (src/lib/iap/bridge.ts,
 * STORE_BOOT_SCRIPT): visible from the first frame on the iOS app,
 * display:none from the first frame in the Android shell or an iOS shell
 * without the plugin, and removed there after mount (`ready` and no `call`),
 * so after load those homes are node for node what they were. A display:none
 * element moves nothing when it goes. Previews draw it as if the plugin
 * answered (`data-kf-home-pro-preview`).
 */
export function HomeProOffer({ title, body, button }: { title: string; body: string; button: string }) {
  const iap = useIap();
  const { call, ready } = useStore();
  // The floor, never the path: should the boot script ever miss the plugin
  // (a later Capacitor injecting it after document start, an inline-script
  // policy), the attribute is set once the plugin answers, so the row is
  // drawn late (the old behaviour) rather than never.
  useEffect(() => {
    if (call && !document.documentElement.hasAttribute(STORE_ATTRIBUTE)) document.documentElement.setAttribute(STORE_ATTRIBUTE, '');
  }, [call]);
  if (!iap || !iap.offer) return null;
  if (ready && !call && !iap.preview) return null;
  const locale = iap.locale;
  return (
    <div data-kf-iap="home" data-kf-home-pro="" data-kf-home-pro-preview={iap.preview ? '' : undefined} className="mt-4 border-t border-border pt-3.5">
      {/* The name on its own row; then the line and the button share a row,
          the line giving way (it wraps) and the button never: the Arabic name
          and button together are wider than a 375 pt phone's card. */}
      <p data-kf-home-pro-title="" className="flex min-w-0 items-center gap-2 whitespace-nowrap text-[0.9375rem] font-extrabold leading-6 text-foreground">
        <ClayStar width={26} height={26} className="shrink-0" aria-hidden="true" />
        <span><LatinText text={title} /></span>
      </p>
      <div className="mt-1 flex items-center justify-between gap-3">
        <p data-kf-home-pro-line="" className="min-w-0 flex-1 text-[0.8125rem] font-medium leading-[1.125rem] text-muted-foreground [text-wrap:balance]">
          <LatinText text={body} />
        </p>
        <Link
          href={paywallHref(locale)}
          onClick={() => noteIapSource('home')}
          data-kf-home-pro-link=""
          className="kf-pill pressable inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full px-4 text-[0.8125rem] font-bold text-accent"
        >
          <span><LatinText text={button} /></span>
        </Link>
      </div>
    </div>
  );
}

/**
 * UNDER THE TWO LIMITS PRO RAISES AND NO REFUSAL CODE COVERED (commercial gap,
 * step 2): the subject limit (5; Pro 50) on the new-subject form and the
 * files-in-a-subject limit (10; Pro 200) on the upload tile and the camera
 * screen. What Pro sells is said with the paywall's own approved row for that
 * limit ("With Pro", the row's name, "Up to {n}"), the figure read from the
 * code that enforces it (src/lib/limits.ts, PRO_LIMITS), then "See Pro".
 *
 * The refusal sentence above it is unchanged; every purchase word here is
 * inside the one marked element. On the web it leads to the web's plans page.
 * Shows nothing in build 8, in the Android shell or for a Pro account.
 */
export function ProLimitOffer({ kind, className }: { kind: 'subjects' | 'files'; className?: string }) {
  const { visible, locale, label, href, web } = useOfferVisible();
  const t = useTranslation(resolveLocale(locale)).dashboard.iap;
  if (!visible) return null;
  const row = kind === 'subjects' ? t.rowSubjects : t.rowMaterials;
  const figure = kind === 'subjects' ? PRO_LIMITS.knowledge_bases : PRO_LIMITS.documents;
  return (
    <div {...offerMark(web, `limit-${kind}`)} data-kf-limit-offer={kind} className={cn('mt-3 w-full text-start', className)}>
      <p className="text-sm font-extrabold text-foreground">
        <LatinText text={t.givesHeading} />
      </p>
      <p className="mt-1 flex items-center justify-between gap-3 text-sm text-foreground">
        <span className="min-w-0 font-medium"><LatinText text={row} /></span>
        <span className="shrink-0 font-bold" data-kf-limit-figure={figure}>{t.upTo.split('{n}').join(String(figure))}</span>
      </p>
      <Link
        href={href}
        onClick={() => noteIapSource(kind === 'subjects' ? 'limit-subjects' : 'limit-files')}
        className={cn(buttonVariants({ variant: 'secondary' }), 'mt-3 w-full sm:w-auto')}
      >
        <span><LatinText text={label} /></span>
      </Link>
    </div>
  );
}
