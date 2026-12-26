import { createClient } from '@/lib/supabase/server'
import { getEntitlementDetail } from '@/lib/entitlement'
import { redirect } from 'next/navigation'
import { SettingsPanel } from '@/components/dashboard/SettingsPanel'
import { RateRow } from '@/components/review/RateRow'
import { DeleteAccountCard } from '@/components/dashboard/DeleteAccountCard'
import { AiConsentCard } from '@/components/ai-consent/AiConsentCard'
import { StudyReminderCard } from '@/components/reminder/StudyReminderCard'
import { SignOutButton } from '@/components/layout/SignOutButton'
import { studyReminderAllowed } from '@/lib/study-reminder'
import { CancelSubscriptionCard } from '@/components/dashboard/CancelSubscriptionCard'
import { readPaddleLines } from '@/lib/subscription/state'
import { deletionWouldCancelBilling } from '@/lib/subscription/billing-note'
import { paddleClient } from '@/lib/paddle'
import { Locale, useTranslation, resolveLocale } from '@/lib/i18n'
import { SUPPORT_EMAIL, withSupportEmail } from '@/lib/site'
import { iapAllowed, purchaseLinksAllowed } from '@/lib/platform'
import { currentPlatform, currentShellVersion } from '@/lib/platform-server'
import { AppStoreDeleteNote, AppStoreManageCard } from '@/components/iap/AppStoreManage'
import { formatDate } from '@/lib/format-date'
import { accountPlan } from '@/lib/plans/account-plan'
import { appleConfirmConfigured } from '@/lib/auth/apple-revoke'
import { logPageTiming, startPageTiming } from '@/lib/server-timing'

// Thin server wrapper: auth + entitlement only. Presentation lives in the dumb
// <SettingsPanel/> (Phase 8 reuse).
export default async function SettingsPage({
  params,
}: {
  params: Promise<{ locale: Locale }>
}) {
  const timing = startPageTiming()
  const { locale } = await params
  const safeLocale: Locale = resolveLocale(locale)
  const t = useTranslation(safeLocale)

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect(`/${safeLocale}/login`)

  // Derive entitlement via getEntitlement (single source of truth), not a raw
  // subscription.status === 'pro' check: the webhook now writes faithful Paddle
  // statuses, so === 'pro' would show paying users as free.
  //
  // In-app Pro (#337, R1): the same read also says WHERE Pro comes from. A Pro
  // that is Apple's alone is managed in the App Store, so it gets no Paddle
  // cancel card, no Paddle round trip, and no "Renews" date (the App Store
  // owns the renewal; this table does not know whether auto-renew is on).
  const { entitlement: { tier }, sources, appleClear } = await getEntitlementDetail(user.id)
  const askPaddle = tier === 'pro' && !(sources.apple && !sources.paddle)

  // Asked of PADDLE, not of our table, because our table has no column for it
  // and adding one was refused: Paddle already knows, and a second copy is a
  // second thing that can drift. Register #70.
  //
  // THE DEGRADATION RULE IS PART OF THE DESIGN, not an accident of error
  // handling: readPaddleLines never throws, waits 4 s at most, and answers
  // `unknown` for a subscription Paddle could not tell it about, so this page
  // says only what is true either way and NEVER becomes an error page. A
  // settings page that still shows a customer their email address is worth more
  // than one that fails closed on a billing read. Only asked when the user is actually Pro; a free user has nothing
  // scheduled and should not cost a Paddle round trip on every render.
  const paddle = askPaddle ? await readPaddleLines(supabase, paddleClient, user.id) : []
  // Which date each line prints, and whose it is (src/lib/plans/account-plan.ts).
  const plan = accountPlan({ tier, sources, paddle, appleClear })
  const { isPro, appleOnly } = plan
  const written = (iso: string | null) => (iso ? formatDate(iso, safeLocale) : null)

  const s = t.dashboard.settings
  // The study reminder is the app's alone (src/lib/study-reminder.ts); the
  // platform comes from this request, like the plan card's below.
  const platform = await currentPlatform()
  // Taking a cancellation back starts charges again, so it is the web's alone
  // (Apple 3.1.1): a shell is not even sent the words.
  const resume = purchaseLinksAllowed(platform) && plan.resumeAt
    ? { labels: s.resumeSubscription, renewsOn: written(plan.resumeAt), price: t.pricing.pro.price }
    : null
  // In-app Pro's surfaces exist from shell 2 on (src/lib/platform.ts, iapAllowed).
  const iap = iapAllowed(await currentShellVersion())
  // Sign in with Apple (item 4f): an account with an Apple identity may
  // confirm its deletion with Apple instead of typing its address, where the
  // server holds the Apple key; the card decides after mount whether the
  // plugin answers. Read from the session, never from the request.
  const appleAccount = (user.identities ?? []).some((i) => i.provider === 'apple')
  // Read here rather than inside the JSX below, where it was awaited in the same
  // order, so the timing line counts it.
  const showBillingNote = await deletionWouldCancelBilling(supabase, user.id)
  logPageTiming('settings', timing)
  return (
    <SettingsPanel
      email={user.email || ''}
      isPro={isPro}
      renewsOn={written(plan.renewsAt)}
      cancelsOn={written(plan.endsAt)}
      untilOn={written(plan.untilAt)}
      twoSubscriptions={plan.twoSubscriptions}
      // Apple 3.1.1(a): inside the app the plan card is status only. The
      // platform is read from this request (src/lib/platform.ts), which also
      // keeps this page rendered per request rather than cached.
      upgradeHref={purchaseLinksAllowed(await currentPlatform()) ? `/${safeLocale}/pricing` : null}
      locale={safeLocale}
      pathname={`/${safeLocale}/dashboard/settings`}
      // Apple 5.1.1(i): the privacy policy must be linked "within the app in an
      // easily accessible manner", not only from the marketing footer.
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
      // STORE_PATH.md S3(a): the daily reminder lives on the phone, so the web
      // never renders it; the card also hides itself in an app build without
      // the plugin.
      reminderCard={
        studyReminderAllowed(platform) ? (
          <StudyReminderCard labels={t.dashboard.studyReminder} locale={safeLocale} />
        ) : null
      }
      consentCard={<AiConsentCard />}
      // Under the plan, far ABOVE the delete card, deliberately. Register #70 is
      // that the only way to stop being billed was to destroy the account; a
      // customer looking for the gentler exit must meet it first.
      subscriptionCard={
        appleOnly ? (
          <AppStoreManageCard labels={t.dashboard.iap} />
        ) : isPro ? (
          <>
            <CancelSubscriptionCard
              labels={withSupportEmail(s.cancelSubscription)}
              accessUntil={written(plan.paddleUntil)}
              alreadyScheduled={plan.paddleState === 'ends'}
              unknown={plan.paddleState === 'unknown'}
              oneEndsOn={written(plan.oneEndsAt)}
              resume={resume}
            />
            {/* Pro from both sources: the Paddle card for Paddle's part, the
                App Store's for Apple's. Paddle-only renders exactly as before. */}
            {sources.apple ? <AppStoreManageCard labels={t.dashboard.iap} /> : null}
          </>
        ) : null
      }
      // Shell 2: a free account gets the App Store offer in the plan's place,
      // drawn only where the StoreKit plugin answers (the Android shell also
      // says KnowFlowApp/2 and has none).
      iapMarked={iap}
      signOutRow={<SignOutButton locale={safeLocale} label={t.dashboard.nav.signOut} variant="row" />}
      // In-app rating (item 4h): Apple's write-review link, drawn only once the
      // KnowFlowReview plugin answers (src/components/review/RateRow.tsx).
      rateRow={<RateRow label={s.rate} description={s.rateDesc} />}
      deleteCard={
        <DeleteAccountCard
          homeHref={`/${safeLocale}`}
          labels={withSupportEmail(s.deleteAccount)}
          showBillingNote={showBillingNote}
          // R2 (Apple 5.1.1(v)): while Apple may still bill this account,
          // deleting it does not stop that billing, and the card says so.
          appleNote={sources.appleBilling ? <AppStoreDeleteNote labels={t.dashboard.iap} /> : undefined}
          appleAccount={appleAccount}
          appleConfirm={appleAccount && appleConfirmConfigured()}
        />
      }
    />
  )
}
