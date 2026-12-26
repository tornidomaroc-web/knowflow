import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { SettingsPanel } from '@/components/dashboard/SettingsPanel'
import { RateRow } from '@/components/review/RateRow'
import { DeleteAccountCard } from '@/components/dashboard/DeleteAccountCard'
import { CancelSubscriptionCard } from '@/components/dashboard/CancelSubscriptionCard'
import { StudyReminderCard } from '@/components/reminder/StudyReminderCard'
import { SignOutButton } from '@/components/layout/SignOutButton'
import { PlatformProvider } from '@/components/platform/PlatformProvider'
import { DashboardShell } from '@/components/layout/DashboardShell'
import { Locale, locales, useTranslation } from '@/lib/i18n'
import { SUPPORT_EMAIL, withSupportEmail } from '@/lib/site'
import { formatDate } from '@/lib/format-date'
import { iapAllowed } from '@/lib/platform'
import { currentShellVersion } from '@/lib/platform-server'
import { PreviewIap } from '@/components/iap/PreviewIap'
import { AiConsentProvider } from '@/components/ai-consent/AiConsentProvider'
import { AiConsentCard } from '@/components/ai-consent/AiConsentCard'
import { consentSignIn } from '@/lib/consent-events'
import { accountPlan } from '@/lib/plans/account-plan'
import type { PaddleLine } from '@/lib/subscription/state'
import { AppStoreDeleteNote, AppStoreManageCard } from '@/components/iap/AppStoreManage'

/**
 * DESIGN PREVIEW for Settings (register #46), the same idea as
 * `preview/student-home`: the real components, the real chrome, literal data,
 * NO auth and NO Supabase client, and a 404 on production through the
 * `VERCEL_ENV` gate (fail-open by choice; see that route for the reasoning).
 *
 * `?plan=pro` shows the Pro card and the cancel-subscription card;
 * `?platform=native` shows the plan card as the store build renders it, with
 * no purchase link (Apple 3.1.1(a)). The two cards below are client components
 * that only talk to the server when clicked, so they are safe to look at.
 *
 * In-app Pro (iOS 1.1, item 4d): with the app's user agent at shell 2
 * (`KnowFlowApp/2`) the page draws what shell 2 draws, as if the StoreKit
 * plugin answered: a free account gets the Pro offer card. `?plan=apple` is a
 * Pro bought in the app (R1: the App Store manage card instead of the Paddle
 * cancel card; R2: the delete card's App Store line), on every shell.
 *
 * The account page (2026-12-23): `?plan=cancelling` is Paddle Pro set to end,
 * `?plan=both` Pro from Paddle and the App Store at once; `unknown` is a Paddle
 * that did not answer, `two` one of two Paddle subscriptions set to end, and the
 * rest are in PADDLE below (`confirm`: the way back from a cancellation at its
 * second step, the web only); the plan goes through the page's own accountPlan().
 * The AI permission card is drawn as given.
 * `?iap=live` mounts shell 2's provider as the dashboard layout does, so the
 * offer follows the real plugin (design-c check 63).
 *
 * Sign in with Apple (item 4f): `?account=apple` is an account with an Apple
 * identity whose server holds the Apple key. With `&delete=open` the delete
 * card is drawn open: at shell 2 with the KnowFlowApple plugin (design-c's
 * stub) that is the Apple step, elsewhere the typed email. `&delete=fallback`
 * draws Apple's refusal with the email field, `&delete=done` the line shown
 * when Apple's access was not ended.
 */
export const metadata: Metadata = {
  title: 'Settings: design preview',
  robots: { index: false, follow: false },
}

const DAY = '2026-10-25T00:00:00Z'
const EARLIER = '2026-10-10T00:00:00Z'
/** Set to end, and Paddle would take it back. */
const BACK = { subscriptionId: 'sub_preview', renews: false }
/** What Paddle says of each subscription, by `?plan=`. Not here: no Paddle part. */
const PADDLE: Record<string, PaddleLine[]> = {
  pro: [{ state: 'renews', paidUntil: DAY }],
  cancelling: [{ state: 'ends', paidUntil: DAY, resume: BACK }],
  confirm: [{ state: 'ends', paidUntil: DAY, resume: BACK }],
  'too-late': [{ state: 'ends', paidUntil: DAY, resume: { bar: 'too-late' } }],
  'past-due': [{ state: 'ends', paidUntil: DAY, resume: { bar: 'past-due' } }],
  'both-ending': [{ state: 'ends', paidUntil: DAY, resume: BACK }],
  'apple-unread': [{ state: 'ends', paidUntil: DAY, resume: BACK }],
  both: [{ state: 'renews', paidUntil: DAY }],
  unknown: [{ state: 'unknown', paidUntil: DAY }],
  two: [{ state: 'ends', paidUntil: EARLIER }, { state: 'renews', paidUntil: DAY }],
  'two-renew': [{ state: 'renews', paidUntil: EARLIER }, { state: 'renews', paidUntil: DAY }],
  'two-end': [{ state: 'ends', paidUntil: EARLIER, resume: BACK }, { state: 'ends', paidUntil: DAY, resume: BACK }],
  'both-unknown': [{ state: 'unknown', paidUntil: DAY }],
}

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }))
}

export default async function SettingsPreview({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ plan?: string; platform?: string; theme?: string; reminder?: string; account?: string; delete?: string; iap?: string }>
}) {
  if (process.env.VERCEL_ENV === 'production') notFound()

  const { locale } = await params
  if (!locales.includes(locale as Locale)) notFound()
  const safeLocale = locale as Locale
  const t = useTranslation(safeLocale)
  const s = t.dashboard.settings

  const { plan, platform, theme, reminder, account, delete: deleteView, iap: rawIap } = await searchParams
  const appleAccount = account === 'apple'
  const deleteState = deleteView === 'open' ? 'open' : deleteView === 'fallback' ? 'apple-fallback' : deleteView === 'done' ? 'apple-done' : undefined
  const lines = PADDLE[plan] ?? []
  const paddle = lines.length > 0
  const apple = plan === 'apple' || plan === 'both' || plan === 'both-unknown' || plan === 'both-ending'
  const view = accountPlan({
    tier: paddle || apple ? 'pro' : 'free',
    sources: { paddle, apple, paddleEndsAt: paddle ? DAY : null },
    paddle: lines,
    appleClear: !apple && plan !== 'apple-unread',
  })
  const { isPro } = view
  const written = (iso: string | null) => (iso ? formatDate(iso, safeLocale) : null)
  const native = platform === 'native'
  // Shell 2 only, from the request's own user agent (the dashboard's reading).
  const iap = native && iapAllowed(await currentShellVersion())
  const otherLocale: Locale = safeLocale === 'ar' ? 'en' : 'ar'
  const qs = (o: Record<string, string>) =>
    new URLSearchParams({ plan: isPro ? 'pro' : 'free', platform: native ? 'native' : 'web', theme: theme ?? 'dark', ...o }).toString()

  const labels = {
    dashboard: t.dashboard.nav.dashboard,
    knowledge: t.dashboard.nav.knowledge,
    agent: t.dashboard.nav.agent,
    settings: t.dashboard.nav.settings,
    appearance: t.nav.appearance,
    themeDark: t.nav.themeDark,
    themeLight: t.nav.themeLight,
    signOut: t.dashboard.nav.signOut,
  }

  return (
    <div className="min-h-screen">
      <div className={platform ? 'hidden' : 'flex flex-wrap items-center gap-3 border-b border-border px-4 py-3 text-xs'}>
        <span className="font-semibold text-foreground">settings · preview</span>
        <span className="text-faint">
          {isPro ? 'pro' : 'free'} · {native ? 'native' : 'web'} · {safeLocale}
        </span>
        <Link href={`/${safeLocale}/preview/settings?${qs({ plan: isPro ? 'free' : 'pro' })}`} className="rounded-full border border-accent px-3 py-1 font-semibold text-accent">
          {isPro ? 'free' : 'pro'}
        </Link>
        <Link href={`/${safeLocale}/preview/settings?${qs({ platform: native ? 'web' : 'native' })}`} className="rounded-full border border-border px-3 py-1 font-semibold text-muted-foreground">
          {native ? 'web' : 'native'}
        </Link>
        <Link href={`/${otherLocale}/preview/settings?${qs({})}`} className="rounded-full border border-border px-3 py-1 font-semibold text-muted-foreground">
          {otherLocale}
        </Link>
      </div>

      <PlatformProvider platform={native ? 'native' : 'web'}>
      <AiConsentProvider initialConsented preview labels={t.dashboard.aiConsent} privacyHref={`/${safeLocale}/privacy`} signIn={consentSignIn(safeLocale, t.nav.signIn)}>
      <PreviewIap on={iap} offer={!isPro} live={rawIap === 'live'} locale={safeLocale} offerLabel={t.dashboard.iap.offerButton}>
      <DashboardShell locale={safeLocale} email="student@example.com" isPro={isPro} labels={labels} activeNav="settings" platform={native ? 'native' : 'web'}>
        <SettingsPanel
          email="student@example.com"
          isPro={isPro}
          renewsOn={written(view.renewsAt)}
          cancelsOn={written(view.endsAt)}
          untilOn={written(view.untilAt)}
          twoSubscriptions={view.twoSubscriptions}
          upgradeHref={native ? null : `/${safeLocale}/pricing`}
          locale={safeLocale}
          pathname={`/${safeLocale}/preview/settings?${qs({})}`}
          privacyHref={`/${safeLocale}/privacy`}
          termsHref={`/${safeLocale}/terms`}
          supportEmail={SUPPORT_EMAIL}
          labels={{
            title: s.title,
            free: s.free,
            preferences: s.preferences,
            language: s.language,
            appearance: t.nav.appearance,
            themeDark: t.nav.themeDark,
            themeLight: t.nav.themeLight,
            helpLegal: s.helpLegal,
            privacyPolicy: s.privacyPolicy,
            terms: s.terms,
            support: s.support,
            supportDesc: s.supportDesc,
          }}
          // The study reminder as the app shows it (STORE_PATH.md S3(a)), off;
          // in preview mode the card talks to no plugin.
          // Step Redesign-3: `?reminder=on` shows it switched on, its time read
          // in the page's language ("7:00 م" / "7:00 pm") beside the picker.
          reminderCard={native ? <StudyReminderCard labels={t.dashboard.studyReminder} locale={safeLocale} preview={reminder === 'on' ? 'on' : 'off'} /> : null}
          consentCard={<AiConsentCard />}
          subscriptionCard={
            isPro ? (
              <>
                {paddle ? <CancelSubscriptionCard labels={withSupportEmail(s.cancelSubscription)} accessUntil={written(view.paddleUntil)} alreadyScheduled={view.paddleState === 'ends'} unknown={view.paddleState === 'unknown'} oneEndsOn={written(view.oneEndsAt)} previewOpen={plan === 'confirm'} resume={!native && view.resumeAt ? { labels: s.resumeSubscription, renewsOn: written(view.resumeAt), price: t.pricing.pro.price } : null} /> : null}
                {apple ? <AppStoreManageCard labels={t.dashboard.iap} /> : null}
              </>
            ) : null
          }
          iapMarked={iap}
          signOutRow={<SignOutButton locale={safeLocale} label={t.dashboard.nav.signOut} variant="row" />}
          rateRow={<RateRow label={s.rate} description={s.rateDesc} />}
          deleteCard={<DeleteAccountCard homeHref={`/${safeLocale}`} showBillingNote={paddle} labels={withSupportEmail(s.deleteAccount)} appleNote={apple ? <AppStoreDeleteNote labels={t.dashboard.iap} /> : undefined} {...(appleAccount ? { appleAccount: true, appleConfirm: true } : {})} {...(deleteState ? { previewState: deleteState } : {})} />}
        />
      </DashboardShell>
      </PreviewIap>
      </AiConsentProvider>
      </PlatformProvider>
    </div>
  )
}
