'use client';

import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { usePlatform, useShellVersion } from '@/components/platform/PlatformProvider';
import { purchaseLinksAllowed } from '@/lib/platform';
import { onPaidNote, notFree, untilPro } from '@/lib/paid-note';
import { useRedraw } from '@/lib/use-redraw';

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
 *
 * A STUDENT WHO HAS JUST PAID IS NOT SOLD PRO (as IapProvider in the app). The
 * dashboard's layout is kept by the router as it was drawn for a Free student,
 * and a redraw started on /pricing is dropped when they leave it. So the
 * dashboard itself holds every offer back while this browser's note of the
 * payment lasts (src/lib/paid-note.ts), and asks until the server says Pro.
 */
interface WebOfferValue {
  /** False for a Pro student: the limit they met is Pro's own. */
  offer: boolean;
  locale: string;
  label: string;
  /** Whose note of a payment counts. The design previews have no account, and none. */
  userId?: string;
}

const WebOfferContext = createContext<(WebOfferValue & { paid: boolean }) | null>(null);

const neverChanges = () => () => {};

export function WebOfferProvider({ web, children }: { web: WebOfferValue | null; children: ReactNode }) {
  // Asked only where there is something to sell: never in a shell, never for a Pro student.
  const payer = web?.offer ? web.userId : undefined;
  // "Not paid" in the server's markup and while hydrating, the note's word from the first frame after.
  const paid = useSyncExternalStore(payer ? onPaidNote : neverChanges, () => !!payer && notFree(payer), () => false);
  return (
    <WebOfferContext.Provider value={web && { ...web, offer: web.offer && !paid, paid }}>
      {paid && <PaidSync />}
      {children}
    </WebOfferContext.Provider>
  );
}

/**
 * Mounted from the note until the layout itself says Pro. Asks for the plan;
 * once it is Pro, has the dashboard drawn again, and again on each screen the
 * student opens until it is: Next drops a redraw still on its way when they
 * leave the screen (PR #405). If the plan never comes, the note runs out and
 * the offers are back.
 */
function PaidSync() {
  const [pro, setPro] = useState(false);
  const redraw = useRedraw();
  const pathname = usePathname();
  useEffect(() => untilPro(() => setPro(true), 0), []);
  useEffect(() => { if (pro) redraw(); }, [pro, pathname, redraw]);
  return null;
}

/** What the server drew for a Free student (an Upgrade, the word "Free"), gone while this browser knows they have paid. */
export function UntilPaid({ children }: { children: ReactNode }) {
  return useContext(WebOfferContext)?.paid ? null : <>{children}</>;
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
