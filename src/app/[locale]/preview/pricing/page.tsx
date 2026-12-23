import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Locale, locales } from '@/lib/i18n'
import { SiteChrome } from '@/components/layout/SiteChrome'
import { PricingView } from '@/components/plans/PricingView'

/**
 * DESIGN PREVIEW for /pricing's checkout error (big item 8): the real page in
 * the real site chrome, with the Pro button's error state drawn as the
 * checkout API's answer would draw it. No request is made: nothing here
 * calls Supabase, the checkout API or Paddle's API.
 *
 * `?checkout=misconfigured|unavailable|failed` picks the code, and `pro` draws
 * the card of an account that is already Pro; the reference
 * is a fixed literal shaped like the API's (`KF-` and eight hex digits).
 * Without `?checkout=` it is the idle page. Gated off production like every
 * other preview route (`VERCEL_ENV`).
 */
export const metadata: Metadata = {
  title: 'Pricing: design preview',
  robots: { index: false, follow: false },
}

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }))
}

const CODES: Record<string, string> = {
  misconfigured: 'checkout_misconfigured',
  unavailable: 'checkout_unavailable',
  failed: 'checkout_failed',
  pro: 'already_pro',
}

export default async function PricingPreview({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ checkout?: string }>
}) {
  if (process.env.VERCEL_ENV === 'production') notFound()
  const { locale } = await params
  if (!locales.includes(locale as Locale)) notFound()
  const safeLocale = locale as Locale
  const sp = await searchParams
  const code = typeof sp.checkout === 'string' ? CODES[sp.checkout] : undefined
  // `unavailable` is the browser's own fallback (the request never completed): no reference.
  const initial = code ? { code, reference: code === 'checkout_unavailable' ? null : 'KF-0a1b2c3d' } : undefined
  return (
    <SiteChrome locale={safeLocale} showPricing>
      <PricingView locale={safeLocale} checkoutInitial={initial} />
    </SiteChrome>
  )
}
