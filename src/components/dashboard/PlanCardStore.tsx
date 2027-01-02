'use client';

import { useEffect, type ReactNode } from 'react';
import { useIap, useStore } from '@/components/iap/IapProvider';
import { OfferLink } from '@/components/iap/OfferLink';
import { paywallHref } from '@/components/iap/ProOffer';
import { STORE_ATTRIBUTE } from '@/lib/iap/bridge';
import { noteIapSource } from '@/lib/iap/report';

/**
 * THE iPHONE'S PLAN OFFER, IN PLACE FROM THE FIRST FRAME. The card used to
 * wait for the StoreKit plugin after mount and push Settings down when it came.
 * It is now in the server's markup for a free account at shell 2 and shown
 * under html[data-kf-store] alone (globals.css), which the head's boot script
 * sets before the first paint where the plugin answers: the rule and the
 * script of the home's Pro row (HomeProOffer). Elsewhere, the Android shell
 * first of all, it is display:none from the first frame and is taken away
 * once the plugin has not answered. An account that has just paid loses it at
 * once (`offer` false).
 */
export function StoreOffer({ children }: { children: ReactNode }) {
  const iap = useIap();
  const { call, ready } = useStore();
  // Should the boot script ever miss the plugin, the card comes late rather than never.
  useEffect(() => {
    if (call && !document.documentElement.hasAttribute(STORE_ATTRIBUTE)) document.documentElement.setAttribute(STORE_ATTRIBUTE, '');
  }, [call]);
  if (!iap || !iap.offer) return null;
  if (ready && !call && !iap.preview) return null;
  return (
    <div data-kf-iap="plan" data-kf-plan-offer="" data-kf-plan-offer-preview={iap.preview ? '' : undefined}>
      {children}
    </div>
  );
}

/** "See Pro": the paywall inside the app, never a web purchase page (3.1.1). */
export function SeeProLink({ locale, className, children }: { locale: string; className?: string; children: ReactNode }) {
  return (
    <OfferLink place="settings" href={paywallHref(locale)} prefetch={false} onClick={() => noteIapSource('settings')} data-kf-plan-action="" className={className}>
      {children}
    </OfferLink>
  );
}
