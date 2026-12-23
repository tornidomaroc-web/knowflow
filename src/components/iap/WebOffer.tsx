'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { usePlatform, useShellVersion } from '@/components/platform/PlatformProvider';
import { purchaseLinksAllowed } from '@/lib/platform';

/**
 * THE WEB'S WAY TO PRO AT A LIMIT (web limit offer). The refusal button and
 * the two limit offers (ProOffer.tsx) were drawn in the iPhone app only; on
 * the web the same refusal named Pro and led nowhere. This hands them the
 * web's address, and nothing else: which refusals carry an offer, its words
 * and its figures stay where they were.
 *
 * TWO LOCKS, because no app shell may mention or link a purchase outside
 * in-app purchase (Apple 3.1.1). The dashboard layout gives the offer to a
 * web request only (`web` is null in a shell, so not even the words are sent),
 * and `useWebOffer` asks the platform AND the shell again before answering.
 * "No in-app provider" is not a test for the web: build 8 has none either, and
 * the Android shell has one with no store behind it.
 * scripts/verify-platform-gate.mjs plants a leak in each lock.
 */
interface WebOfferValue {
  /** False for a Pro student: the limit they met is Pro's own. */
  offer: boolean;
  locale: string;
  label: string;
}

const WebOfferContext = createContext<WebOfferValue | null>(null);

export function WebOfferProvider({ web, children }: { web: WebOfferValue | null; children: ReactNode }) {
  return <WebOfferContext.Provider value={web}>{children}</WebOfferContext.Provider>;
}

/** The offer with its address, or null: in every shell, for a Pro student, or outside the dashboard. */
export function useWebOffer(): (WebOfferValue & { href: string }) | null {
  const value = useContext(WebOfferContext);
  const platform = usePlatform();
  const shell = useShellVersion();
  if (!purchaseLinksAllowed(platform) || shell !== 0) return null;
  const web = value && { ...value, href: `/${value.locale}/pricing` };
  return web && web.offer ? web : null;
}
