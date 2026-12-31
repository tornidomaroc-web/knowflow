import { ReactNode } from 'react';
import { cookies, headers } from 'next/headers';
import { DashboardShell } from '@/components/layout/DashboardShell';
import { PasswordReplacedNotice } from '@/components/dashboard/PasswordReplacedNotice';
import { getRequestEntitlement, getRequestUser } from '@/lib/supabase/request-user';
import { PASSWORD_REPLACED_COOKIE } from '@/lib/auth/password-replaced';
import { claimOnDashboard } from '@/lib/auth/claim-account-server';
import { redirect } from 'next/navigation';
import { Locale, useTranslation, resolveLocale } from '@/lib/i18n';
import { currentPlatform, currentShellVersion } from '@/lib/platform-server';
import { PlatformProvider } from '@/components/platform/PlatformProvider';
import { AiConsentProvider } from '@/components/ai-consent/AiConsentProvider';
import { hasAiConsent, PAGE_READ_CONSENT_VERSION } from '@/lib/ai-consent';
import { consentSignIn } from '@/lib/consent-events';
import { iapAllowed, purchaseLinksAllowed } from '@/lib/platform';
import { IapProvider } from '@/components/iap/IapProvider';
import { WebOfferProvider } from '@/components/iap/WebOffer';
import { noteSignupPlatform } from '@/lib/funnel-server';
import { logPageTiming, startPageTiming } from '@/lib/server-timing';

export default async function DashboardLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: Locale }>;
}) {
  const timing = startPageTiming();
  const { locale } = await params;
  const safeLocale: Locale = resolveLocale(locale);
  const t = useTranslation(safeLocale);

  // One auth check per render, shared with the page (request-user.ts).
  let user = await getRequestUser();

  if (!user) {
    redirect(`/${safeLocale}/login`);
  }

  // The first Google or Apple session on an account whose address was never
  // proven locks out whoever signed up with it first (src/lib/auth/claim-account.ts).
  // Before anything of the account is read for the page.
  const claim = await claimOnDashboard(user);
  if (claim?.result === 'signed-out') redirect(`/${safeLocale}/login?notice=signin_again`);
  user = claim?.user ?? user;

  // Derive entitlement via getEntitlement (single source of truth), not a raw
  // subscription.status === 'pro' check: the webhook now writes faithful Paddle
  // statuses ('active'/'trialing'/'past_due'), so a === 'pro' check would show
  // paying users as free. getEntitlement also uses maybeSingle internally, so a
  // user with no subscription row resolves to free instead of throwing.
  const { tier } = await getRequestEntitlement(user.id);
  const isPro = tier === 'pro';

  // Set by /api/auth/callback when Google sign-in has just taken over an
  // unconfirmed password account. It lives in the LAYOUT rather than the home
  // page so the notice still reaches a user whose landing resolved to any other
  // dashboard screen. <PasswordReplacedNotice/> clears it on mount, which is
  // what makes it one-shot; a Server Component cannot clear a cookie itself.
  const cookieStore = await cookies();
  const passwordReplaced =
    claim?.result === 'claimed' ||
    cookieStore.get(PASSWORD_REPLACED_COOKIE)?.value === '1';

  // Which shell asked, handed to the client components below (the new-subject
  // page's refusal sentence) through context, so server markup and hydration
  // agree. Apple 3.1.1(a); src/lib/platform.ts.
  const platform = await currentPlatform();
  // The shell's version decides one thing: whether the camera tile may be
  // offered (KnowFlowApp/2 onward declares the camera's permission text).
  const shell = await currentShellVersion();

  // Where a new account was made, written once, after this page was sent.
  const asked = await headers();
  noteSignupPlatform(user, (name) => asked.get(name));

  logPageTiming('layout', timing);

  const labels = {
    dashboard: t.dashboard.nav.dashboard,
    knowledge: t.dashboard.nav.knowledge,
    agent: t.dashboard.nav.agent,
    settings: t.dashboard.nav.settings,
    appearance: t.nav.appearance,
    themeDark: t.nav.themeDark,
    themeLight: t.nav.themeLight,
    signOut: t.dashboard.nav.signOut,
  };

  return (
    <PlatformProvider platform={platform} shell={shell}>
    {/* Apple 5.1.2(i): the permission as the account holds it now (getUser()
        above reads the auth server), and the sheet that asks for it. */}
    <AiConsentProvider
      initialConsented={hasAiConsent(user)}
      initialPhotosConsented={hasAiConsent(user, PAGE_READ_CONSENT_VERSION)}
      labels={t.dashboard.aiConsent}
      privacyHref={`/${safeLocale}/privacy`}
      signIn={consentSignIn(safeLocale, t.nav.signIn)}
      userId={user.id}
    >
    <DashboardShell locale={safeLocale} email={user.email || ''} isPro={isPro} labels={labels} platform={platform}>
      <PasswordReplacedNotice show={passwordReplaced} locale={safeLocale} labels={t.dashboard.passwordReplaced} />
      {/* The web's way to Pro under a limit Pro raises: the web only. A shell
          is handed null, so neither the address nor the words are sent to it. */}
      <WebOfferProvider web={purchaseLinksAllowed(platform) ? { offer: !isPro, locale: safeLocale, label: t.dashboard.iap.offerButton, userId: user.id } : null}>
      {/* In-app Pro (iOS 1.1, item 4d): shell 2 on only. The web and build 8
          render the tree they rendered before, with no provider at all. */}
      {iapAllowed(shell) ? (
        <IapProvider userId={user.id} offer={!isPro} locale={safeLocale} offerLabel={t.dashboard.iap.offerButton}>
          {children}
        </IapProvider>
      ) : (
        children
      )}
      </WebOfferProvider>
    </DashboardShell>
    </AiConsentProvider>
    </PlatformProvider>
  );
}
