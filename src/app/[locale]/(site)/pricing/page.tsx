import { PricingView } from '@/components/plans/PricingView';
import { PricingViewCount } from '@/components/plans/PricingViewCount';
import type { Locale } from '@/lib/i18n';

/**
 * /pricing (web only). The app never reaches it: the middleware answers an
 * app request for /pricing with the dashboard (src/middleware.ts, step 2),
 * there is no native twin, and every link here is behind
 * `purchaseLinksAllowed`. A server component since big item 8: the plan
 * figures are read from the limits code at build time, and only the Pro
 * button (ProCheckout) runs in the browser.
 */
export default async function PricingPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  return (
    <>
      <PricingView locale={locale} />
      <PricingViewCount />
    </>
  );
}
