'use client';

import { useEffect, useRef, type ComponentProps, type RefObject } from 'react';
import Link from 'next/link';
import type { OfferPlace } from '@/lib/funnel';
import { onSeen, reportOfferSeen } from '@/lib/funnel-report';
import { useIap } from './IapProvider';
import { useWebOffer } from './WebOffer';

/** Notes, once a day, that this Pro offer was on the screen of this account. No account, nothing noted. */
export function useOfferSeen(ref: RefObject<HTMLElement | null>, place: OfferPlace, account: string | undefined): void {
  useEffect(() => {
    if (!account || !ref.current) return;
    return onSeen(ref.current, () => reportOfferSeen(account, place));
  }, [ref, place, account]);
}

/**
 * A Pro offer's own button: a Link, and nothing else to look at. Watched
 * rather than counted when drawn, because most offers are drawn below the
 * fold, or drawn and hidden (globals.css, html[data-kf-store]).
 *
 * The design previews have no account and note nothing.
 */
export function OfferLink({ place, ...link }: ComponentProps<typeof Link> & { place: OfferPlace }) {
  const ref = useRef<HTMLAnchorElement>(null);
  const iap = useIap();
  const web = useWebOffer();
  useOfferSeen(ref, place, web ? web.userId : iap?.offer && !iap.preview ? iap.userId : undefined);
  return <Link ref={ref} {...link} />;
}
