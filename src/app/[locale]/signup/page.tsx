'use client';

import { useState, use, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { GoogleButton } from '@/components/auth/GoogleButton';
import { AppleButton, useAppleSignIn } from '@/components/auth/AppleButton';
import { BrandIcon } from '@/components/brand/BrandIcon';
import { ClayDefs } from '@/components/clay/ClayIcons';
import { googleSignInAllowed, purchaseLinksAllowed } from '@/lib/platform';
import { usePlatform } from '@/components/platform/PlatformProvider';
import { AuthField, PasswordField } from '@/components/auth/AuthField';
import { useTranslation, Locale } from '@/lib/i18n';
import { keepDotWithBefore } from '@/lib/separator';
import { authErrorText } from '@/lib/auth/auth-error';
import { mailedSecondsLeft, signupOutcome } from '@/lib/auth/signup-outcome';
import { sentMail } from '@/lib/auth/sent-mail';
import { HumanCheck } from '@/components/auth/HumanCheck';
import { closeHumanCheck, holdHumanCheck, humanCheckBlocked, humanCheckHolds, passHumanCheck, renewHumanCheck, startHumanCheck } from '@/lib/auth/human-check';
import { signupPlatformHere } from '@/lib/funnel';
import { suggestedDomain, withDomain } from '@/lib/auth/email-hint';
import { nextPath, readNext, withNext, type NextKey } from '@/lib/auth/next-path';

const EXISTS_LINK = 'inline-flex min-h-[2.75rem] items-center font-semibold text-foreground underline underline-offset-2';

export default function SignupPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = use(params);
  const t = useTranslation(locale);
  // The "or" between the provider buttons and the e-mail form exists only
  // when a provider button is shown: Google on the web, Sign in with Apple in
  // the app from shell 2 where the KnowFlowApple plugin answers (item 4f;
  // known after mount only, so the server markup is today's everywhere).
  const platform = usePlatform();
  const apple = useAppleSignIn();
  const providerShown = googleSignInAllowed(platform) || apple !== null;
  const isRtl = locale === 'ar';
  const [before, after] = t.auth.emailHint.split('{domain}');

  const supabase = createClient();
  const router = useRouter();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // The address already has an account: the error box then carries the two ways in.
  const [exists, setExists] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  // The last mail this page had sent, and whether a request is on its way. One
  // object for the page's life, so a second press in the same moment sees it.
  const [sent] = useState(sentMail);
  // Counts the presses the notice answered: each one brings it back into view.
  const [answered, setAnswered] = useState(0);
  // Where signing up returns when it was asked for from /pricing: a key of a
  // closed list, read after mount so the page stays prerendered
  // (src/lib/auth/next-path.ts).
  const [next, setNext] = useState<NextKey | null>(null);
  const home = `/${locale}${nextPath(next)}`;
  useEffect(() => {
    setNext(readNext(new URLSearchParams(window.location.search).get('next'), platform));
  }, [platform]);
  // After a pause, so a half-typed address is not judged; not on leaving the field,
  // which is the moment a finger is on the next one.
  useEffect(() => {
    const domain = suggestedDomain(email);
    if (!domain) return setHint(null);
    const timer = setTimeout(() => setHint(domain), 600);
    return () => clearTimeout(timer);
  }, [email]);

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sent.busy) return;

    // #102. A mistyped password does NOT fail here, and that is why it has to
    // be caught here. Signing up, or the mail link when confirm-email is on,
    // lands the student in the dashboard already signed in; the password is
    // never typed again until the next sign-in
    // on another device or after signing out. That is when the typo surfaces,
    // days later, on an account that already holds their materials, looking
    // like nothing they did, with a recovery mail as the only way back in.
    // Checked before anything leaves the page, so a mismatch sends nothing.
    if (password !== confirmPassword) {
      setNotice(null);
      setExists(false);
      setError(t.auth.passwordMismatch);
      return;
    }

    setError(null);
    setExists(false);

    const checkInbox = () => {
      setNotice(t.auth.checkInboxBody);
      setAnswered((n) => n + 1);
    };
    // The same address again, while the auth server would send it nothing: say
    // again what is true and ask for nothing. Another address is a corrected
    // typing mistake, and goes.
    if (sent.waitingFor(email)) {
      checkInbox();
      return;
    }

    sent.busy = true;
    setLoading(true);
    setNotice(null);

    const signUp = () => supabase.auth.signUp({
      email,
      password,
      options: {
        // #132: the language this page was opened in travels with the account,
        // so the confirmation link opens in it on a device that has never seen
        // this site. Read back by the callback (`landingLocale`).
        // `next` travels the same way, and only when there is one: the mail's
        // link is built from the Site URL, so nothing on our side can add to it.
        // Where the account was made travels too: the mail is often opened elsewhere (src/lib/funnel.ts).
        data: { full_name: fullName, locale, ...signupPlatformHere(platform), ...(next ? { next } : {}) },
        // Send the mail link back to our own callback instead of letting it
        // default to the bare Site URL, which is where it used to drop people:
        // on the marketing page, still signed out, left to find Sign In alone.
        emailRedirectTo: `${window.location.origin}/api/auth/callback`,
      }
    });

    // The human check. Whatever it finds, the account is asked for: only
    // Supabase's hook refuses one. While that is off the sign-up does not wait
    // for it; a refusal says the hook is on, and then it is worth waiting and
    // asking once more (src/lib/auth/human-check.ts).
    const checked = passHumanCheck(email);
    if (humanCheckHolds()) await checked;
    let answer = await signUp();
    if (signupOutcome(answer) === 'check' && holdHumanCheck() && (await checked)) answer = await signUp();

    // Confirm-email ON or OFF, the same code (src/lib/auth/signup-outcome.ts).
    // The profile row is the database trigger's work, not this page's.
    const outcome = signupOutcome(answer);
    if (outcome === 'signed-in') {
      router.push(home);
      return;
    }
    if (outcome === 'check-inbox') {
      sent.remember(email, mailedSecondsLeft(answer.error));
      checkInbox();
      closeHumanCheck();
    } else {
      // Audit cause #8: our sentence in the page's language, by code, never GoTrue's English.
      setExists(outcome === 'accountExists');
      setError(authErrorText(outcome === 'check' && humanCheckBlocked() ? 'checkBlocked' : outcome, t));
      renewHumanCheck();
    }
    sent.busy = false;
    setLoading(false);
  };

  return (
    // Design "C", PR 2, in the sign-in page's clay (Login.dc.html): the real app
    // icon as a dark tile, the title, the provider button and the "or" (web
    // only), ONE clay card with the four fields and the gold button, the way
    // back to sign in under it. What the page does is unchanged: the same
    // handler, profile write, strings, notices, errors and redirect.
    <div data-kf-kb-page="" className="kf-site flex min-h-screen justify-center bg-background" dir={isRtl ? 'rtl' : 'ltr'}>
      <ClayDefs />
      <form onSubmit={handleSignup} className="flex w-full max-w-sm flex-col gap-3.5 px-5 pb-7 pt-10 text-start">
        {/* #105: the icon links to the landing, the way back these pages had no
            other way to. It names the product for a screen reader (#103). */}
        <div data-kf-kb-head="" className="rise flex flex-col items-center gap-3 text-center">
          <Link href={`/${locale}`} data-kf-kb-hide="" aria-label={t.nav.home} className="rounded-3xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <BrandIcon size={84} radius={24} />
          </Link>
          <h1 data-kf-kb-title="" className="rise rise-1 mt-1 text-[1.875rem] font-extrabold leading-tight text-foreground">{t.auth.signupTitle}</h1>
          <p data-kf-kb-hide="" className="rise rise-1 text-base font-medium text-muted-foreground">
            {t.auth.signupSubtitle}
            {/* #105: the free-plan line, reusing the landing's approved `cta.note`
                in both languages. Nothing on signup said it was free before. */}
            {/* Step Wording-1: web only. Inside the app no plan is named. In
                that slot the app says what it does instead (activation fix 4,
                owner-approved 2026-11-10, docs/copy-drafts/activation_3_signup.md):
                the approved `about.subtitle`, unchanged, since a fresh install
                now opens here. */}
            <span className="mt-1 block text-sm">{keepDotWithBefore(purchaseLinksAllowed(platform) ? t.cta.note : t.about.subtitle)}</span>
          </p>
        </div>

        {error && (
          <div className="rounded-2xl border border-danger-border bg-danger-subtle px-4 py-3 text-sm text-danger [text-wrap:balance]">
            {error}
            {exists && (
              <span data-kf-account-exists="" className="mt-1 flex flex-wrap gap-x-6">
                <Link href={withNext(`/${locale}/login`, next)} className={EXISTS_LINK}>{t.auth.loginButton}</Link>
                <Link href={`/${locale}/forgot-password`} className={EXISTS_LINK}>{t.auth.forgotLink}</Link>
              </span>
            )}
          </div>
        )}

        {notice && (
          // A new key at every press it answers: it is drawn again, so it takes the focus again.
          <div key={answered} ref={showNotice} tabIndex={-1} data-kf-told="" className="rounded-2xl border border-primary-border bg-primary-subtle px-4 py-3 text-sm outline-none">
            <p className="font-medium text-foreground">{t.auth.checkInboxTitle}</p>
            {/* Balanced (activation 5, the owner's review of #315): the Arabic
                sentence ended on one word alone. Style only. */}
            <p className="mt-1 text-muted-foreground [text-wrap:balance]">{notice}</p>
            {/* Audit cause #3, the app only: the mail link opens in Safari, so the
                student has to come back. True: the app opens on sign-in for everyone
                (login first, src/lib/supabase/middleware.ts). */}
            {platform === 'native' && <p className="mt-1 text-muted-foreground [text-wrap:balance]">{t.auth.checkInboxApp}</p>}
          </div>
        )}

        {/*
          "Continue with Google" here, "Sign in with Google" on /login, and the
          difference is not cosmetic. On /login the person is asserting they
          already have an account, so "sign in" is what they are doing. Here
          the outcome is genuinely ambiguous and we know exactly why: GoTrue
          either creates an account or links this identity onto an existing
          user with the same address, and register #74 is the case where that
          existing user is unconfirmed and loses their password to it.
          "Sign up with Google" would be a plain lie to that person, who is not
          signing up. "Continue" is the only word true of every outcome.
        */}
        <div data-kf-kb-hide="" className="mt-2 flex flex-col gap-3.5 empty:hidden">
          {/* Sign in with Apple FIRST (item 4f, the owner's decision): native,
              in the app only. An Apple account arrives confirmed (no mail
              step) with a session, so it goes straight to the dashboard; the
              name Apple gives on the first sign-in is saved by the bridge. */}
          {apple && <AppleButton bridge={apple} label={t.auth.appleSignup} errorLabel={t.auth.appleUnfinished} locale={locale} onSignedIn={() => router.push(home)} />}
          <GoogleButton label={t.auth.googleSignup} errorLabel={t.auth.googleFailed} next={next} />
        </div>

        {providerShown && (
          <div data-kf-kb-hide="" className="my-1 flex items-center gap-3" aria-hidden="true">
            <span className="h-0.5 flex-1 rounded-full bg-border" />
            <span className="text-sm font-semibold text-muted-foreground">{t.auth.orDivider}</span>
            <span className="h-0.5 flex-1 rounded-full bg-border" />
          </div>
        )}

        {/* Cloudflare is first contacted here, at a touch of a field: not by Apple's or Google's button above. */}
        <div onFocus={startHumanCheck} className="kf-card flex flex-col gap-3 rounded-[1.75rem] p-[1.125rem]">
          <AuthField
            variant="clay"
            label={t.auth.name}
            type="text"
            name="name"
            autoComplete="name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
          />
          <AuthField
            variant="clay"
            label={t.auth.email}
            type="email"
            name="email"
            dir="ltr"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <p role="status" className="sr-only">{hint && t.auth.emailHint.replace('{domain}', hint)}</p>
          {hint && (
            <button
              type="button"
              data-kf-email-hint=""
              onClick={(e) => {
                setEmail(withDomain(email, hint));
                // By keyboard or screen reader (detail 0) the button goes from under the focus: hand it to the field.
                if (e.detail === 0) e.currentTarget.form?.querySelector<HTMLInputElement>('input[name="email"]')?.focus();
              }}
              className="-my-1 min-h-[2.75rem] self-start text-start text-sm font-semibold text-accent transition-colors hover:text-accent-hover"
            >
              {before}<bdi dir="ltr" className="underline underline-offset-2">{hint}</bdi>{after}
            </button>
          )}
          <PasswordField
            variant="clay"
            label={t.auth.password}
            showLabel={t.auth.showPassword}
            name="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <PasswordField
            variant="clay"
            label={t.auth.confirmPassword}
            showLabel={t.auth.showPassword}
            name="confirm-password"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
          />
          <HumanCheck locale={locale} label={t.auth.checkBox} />
          <button type="submit" data-kf-kb-action="stick" disabled={loading} className="pressable kf-gold mt-1 flex min-h-[3.375rem] w-full items-center justify-center rounded-full px-4 text-[1.0625rem] font-extrabold transition-colors disabled:opacity-60">
            {loading ? t.auth.creating : t.auth.createBtn}
          </button>
        </div>

        <div className="flex flex-col items-center text-center">
          <Link href={withNext(`/${locale}/login`, next)} className="inline-flex min-h-[2.75rem] items-center text-[0.9375rem] font-semibold text-foreground transition-colors hover:text-accent">
            {t.auth.hasAccount}
          </Link>
            {/* #105: moved here from under the password fields, unreworded, as ruled. It is a note for a returning student, beside the sign-in line. It is still shown to everyone, so it still reveals nothing about any address. */}
            {/*
              Register #77. Signing up again never changes the password, with
              confirm-email ON or OFF: the auth server keeps the FIRST one
              ("do not update the user because we can't be sure of their claimed
              identity"), and nothing else on screen would say so. Shown to
              everyone, so it reveals nothing about any address.
            */}
            <p data-kf-signup-note="" className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {t.auth.signupRepeatPassword}{' '}
              <Link
                href={`/${locale}/forgot-password`}
                className="font-medium text-foreground underline underline-offset-2 transition-colors hover:text-accent"
              >
                {keepLastThree(t.auth.signupRepeatPasswordLink)}
              </Link>
            </p>
        </div>
      </form>
    </div>
  );
}

/**
 * The notice is at the top and the button at the bottom, so a sent mail looked
 * like a button that did nothing. The focus closes the keyboard and has a
 * screen reader say the notice; in the app the page is moved when the keyboard
 * goes, and field-keyboard.ts brings [data-kf-told] back into view then.
 */
function showNotice(el: HTMLElement | null) {
  el?.focus({ preventScroll: true });
  el?.scrollIntoView({ block: 'center' });
}

/**
 * The link's last three words drawn as one unbreakable piece, so the note never
 * ends on a word alone and never splits a phrase: at 360 pt the Arabic link
 * left "جديدة" by itself (Android 360 audit, 2026-11-12), and keeping only two
 * words then split "كلمة مرور" (password) across lines (owner's review of
 * #328). Three words keep "كلمة مرور جديدة" and "Reset your password" whole.
 * No character changes (no no-break space): the text read by every check and
 * by the reviewer is the dictionary's own.
 */
function keepLastThree(text: string) {
  let cut = text.length;
  for (let i = 0; i < 3; i++) {
    cut = cut > 0 ? text.lastIndexOf(' ', cut - 1) : -1;
    if (cut < 0) return text;
  }
  return (
    <>
      {text.slice(0, cut + 1)}
      <span data-kf-keep="" className="whitespace-nowrap">{text.slice(cut + 1)}</span>
    </>
  );
}
