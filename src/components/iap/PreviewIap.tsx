import type { ReactNode } from 'react';
import { IapProvider } from './IapProvider';

/**
 * DESIGN PREVIEWS ONLY (preview/ask, preview/subject, preview/camera): the
 * in-app Pro context as the dashboard layout gives it to a free account at
 * shell 2, as if the StoreKit plugin answered, so the "See Pro" button under
 * a daily-limit or AI-allowance refusal can be drawn (scripts/design-c/iap.mjs).
 * `on` is false for the web and build 8: the children are returned as they
 * are, the same tree as before.
 */
export function PreviewIap({ on, locale, offerLabel, offer = true, live = false, children }: {
  on: boolean;
  locale: string;
  offerLabel: string;
  /** False draws a Pro account: the provider is there and no entry shows. */
  offer?: boolean;
  /**
   * D3 item 1 (design-c check 49): the provider as the dashboard layout gives
   * it, NOT as if the plugin answered, so every entry follows the real store
   * plugin (`storeBridge()`, the boot attribute) exactly as on a device; no
   * pending purchases are synced (`sync` off).
   */
  live?: boolean;
  children: ReactNode;
}) {
  if (!on) return <>{children}</>;
  return (
    <IapProvider userId="00000000-0000-4000-8000-000000000000" offer={offer} locale={locale} offerLabel={offerLabel} preview={!live} sync={!live}>
      {children}
    </IapProvider>
  );
}
