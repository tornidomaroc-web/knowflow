import type { ReactNode } from 'react';
import { Card } from '@/components/ui';
import { ThemeToggle } from '@/components/layout/ThemeToggle';
import { ClayFile, ClayHelp, ClayMail, ClayShield, ClaySliders } from '@/components/clay/ClayIcons';
import { ClaySectionTitle } from '@/components/clay/ClaySectionTitle';
import { LanguageSegment } from '@/components/dashboard/LanguageSegment';
import { LinkRow } from '@/components/dashboard/LinkRow';
import { UntilPaid } from '@/components/iap/WebOffer';
import { PlanCard } from '@/components/dashboard/PlanCard';
import type { Locale } from '@/lib/i18n';

export interface SettingsPanelLabels {
  title: string;
  free: string;
  preferences: string;
  language: string;
  appearance: string;
  themeDark: string;
  themeLight: string;
  helpLegal: string;
  privacyPolicy: string;
  terms: string;
  support: string;
  supportDesc: string;
}

export interface SettingsPanelProps {
  email: string;
  isPro: boolean;
  renewsOn: string | null;
  cancelsOn: string | null;
  /** Paddle could not say whether it renews or ends: the day Pro is paid to. */
  untilOn?: string | null;
  /** Pro from Paddle and from the App Store at once, neither set to end (src/lib/plans/account-plan.ts). */
  twoSubscriptions?: boolean;
  /** /pricing on the web; null inside the app. */
  upgradeHref: string | null;
  locale: Locale;
  pathname: string;
  privacyHref: string;
  termsHref: string;
  supportEmail: string;
  labels: SettingsPanelLabels;
  reminderCard?: ReactNode;
  consentCard?: ReactNode;
  subscriptionCard?: ReactNode;
  /**
   * Shell 2 (iapAllowed). The plan card and the subscription cards are then
   * inside elements marked data-kf-iap, the only place the shell-2 wording
   * rule lets their words stand (scripts/lib/app-wording.mjs,
   * KF_PURCHASE_SRC), and a free account gets the App Store offer. Build 8
   * and the web carry no marker.
   */
  iapMarked?: boolean;
  deleteCard: ReactNode;
  /**
   * Step Redesign-2: the sign-out row, in a card of its own above the delete card. The app has no top
   * bar any more, so this is where it signs out; the web shows it too (its
   * sidebar and top bar keep theirs). A client component, handed in by the
   * page as the delete card is, so this panel stays renderable on the server.
   */
  signOutRow?: ReactNode;
  /**
   * In-app rating (iOS 1.1, item 4h): Apple's write-review link as the last
   * row of Help and legal. A client component (src/components/review/
   * RateRow.tsx) that renders nothing on the server and until the
   * KnowFlowReview plugin answers, so this panel's server markup is the same
   * for every shell.
   */
  rateRow?: ReactNode;
}

/**
 * The Settings screen (register #46), in the owner's order of 2026-12-23: who
 * the student is, THE PLAN (PlanCard), how a subscription is managed, then the
 * choices, the permission, help, and the two ways out last. Inside the app a
 * free student sees a plan only where the App Store can sell it (Apple
 * 3.1.3(f)); a Pro student sees the status everywhere.
 */
export function SettingsPanel({
  email,
  isPro,
  renewsOn,
  cancelsOn,
  untilOn = null,
  twoSubscriptions = false,
  upgradeHref,
  locale,
  pathname,
  privacyHref,
  termsHref,
  supportEmail,
  labels,
  reminderCard,
  consentCard,
  subscriptionCard,
  iapMarked = false,
  deleteCard,
  signOutRow,
  rateRow,
}: SettingsPanelProps) {
  const initial = (email.trim()[0] ?? '?').toUpperCase();

  return (
    <div>
      {/* Every line of Settings is balanced (design "C", PR 2; text-wrap is
          inherited), so no card ends on a word alone: the design-c render
          asserts it. */}
      <div className="max-w-3xl space-y-6 [text-wrap:balance]">
        <header>
          <h1 className="kf-title text-2xl font-bold text-foreground md:text-3xl">{labels.title}</h1>
          <div className="mt-3 flex items-center gap-3">
            <span aria-hidden="true" className="kf-avatar inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-lg font-bold">
              {initial}
            </span>
            <div className="min-w-0 flex-1">
              <p data-kf-account-email="" dir="ltr" className="w-fit max-w-full truncate text-sm font-medium text-foreground">
                {email}
              </p>
            </div>
            {/* The web only: "Free" names a tier, which the app may not (3.1.3(f)). */}
            {!isPro && upgradeHref && (
              <UntilPaid><span data-kf-plan-free="" className="kf-pill shrink-0 rounded-full px-3 py-1 text-xs font-bold text-muted-foreground">{labels.free}</span></UntilPaid>
            )}
          </div>
        </header>

        <PlanCard
          locale={locale}
          surface={upgradeHref ? 'web' : iapMarked ? 'store' : 'plain'}
          isPro={isPro}
          renewsOn={renewsOn}
          cancelsOn={cancelsOn}
          untilOn={untilOn}
          twoSubscriptions={twoSubscriptions}
          upgradeHref={upgradeHref}
        />

        {iapMarked && subscriptionCard ? <div data-kf-iap="subscription" className="space-y-6">{subscriptionCard}</div> : subscriptionCard}

        {/* ── Preferences (design "C", PR 2, Prefs.dc.html): the clay sliders and
            the section's name, then each choice as two equal options in a
            pressed-in well, the chosen one a gold clay pill. Same storage as
            before: the language is the path (LanguageSegment), the theme the
            kf-theme cookie (ThemeToggle). ── */}
        <Card className="p-5">
          <ClaySectionTitle icon={<ClaySliders />}>{labels.preferences}</ClaySectionTitle>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <PreferenceRow label={labels.language}>
              <LanguageSegment locale={locale} pathname={pathname} label={labels.language} />
            </PreferenceRow>
            <PreferenceRow label={labels.appearance}>
              <ThemeToggle labels={{ appearance: labels.appearance, dark: labels.themeDark, light: labels.themeLight }} />
            </PreferenceRow>
          </div>
        </Card>

        {reminderCard}

        {consentCard}

        {/* ── Help and legal. Apple 5.1.1(i): the privacy policy must be reachable
            inside the app; the terms and a support address belong beside it. ── */}
        <Card className="p-5">
          <ClaySectionTitle icon={<ClayHelp mark={locale === 'ar' ? '؟' : '?'} />}>{labels.helpLegal}</ClaySectionTitle>
          {/* Design "C", PR 3: the rows are clay tiles a few points apart, no
              divider lines (no hairline in "C"). */}
          <ul className="mt-4 space-y-2">
            <LinkRow href={privacyHref} icon={<ClayShield />} label={labels.privacyPolicy} />
            <LinkRow href={termsHref} icon={<ClayFile />} label={labels.terms} />
            {/* #127 (the owner's ruling): the line says how the answer reaches the
                student; the address stays visible under it. */}
            <LinkRow href={`mailto:${supportEmail}`} icon={<ClayMail />} label={labels.support} description={labels.supportDesc} detail={supportEmail} external />
            {rateRow}
          </ul>
        </Card>

        {signOutRow && <Card className="px-5 py-2">{signOutRow}</Card>}

        {deleteCard}
      </div>
    </div>
  );
}

function PreferenceRow({ label, children }: { label: string; children: ReactNode }) {
  // The name above its control at every width (Prefs.dc.html); the control
  // spans the card, its two options equal.
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-bold text-foreground">{label}</span>
      {children}
    </div>
  );
}
