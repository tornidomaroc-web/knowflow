import { useTranslation, Locale } from '@/lib/i18n';
import { SUPPORT_EMAIL } from '@/lib/site';
import { PlatformText } from '@/components/platform/PlatformText';
import { AppStoreOnly } from '@/components/legal/AppStoreOnly';
import { purchaseLinksAllowed, type Platform } from '@/lib/platform';

/**
 * `platform` is never in the address: the app's twin (native/(site)/privacy/page.tsx) puts it there. It is needed HERE,
 * on the server, for the one text whose web words may not even be sent to a shell (privacy-offers): a client component
 * that chooses, as PlatformText does, is sent both.
 */
export default async function PrivacyPage({ params }: { params: Promise<{ locale: Locale; platform?: Platform }> }) {
  const { locale, platform = 'web' } = await params;
  const t = useTranslation(locale);
  const isRtl = locale === 'ar';

  return (
    <div className="py-24" dir={isRtl ? 'rtl' : 'ltr'}>
      <div className="max-w-3xl mx-auto px-6 text-muted-foreground text-start [text-wrap:pretty] [&_h1]:text-balance [&_h2]:text-balance">
        <h1 className="text-[2rem] leading-[1.2] sm:text-5xl font-bold mb-4 text-foreground">Privacy Policy</h1>
        <p className="text-sm uppercase tracking-wide font-medium text-primary mb-12">Last updated: December 2026</p>

        <p className="mb-6">This Privacy Policy applies to KnowFlow, the study service at tryknowflow.com. KnowFlow is operated by Abdelfettah Amellah, and the contact address given below reaches the person responsible for it.</p>

        <h2 className="text-2xl font-semibold mt-8 mb-4 text-foreground">Information We Collect</h2>
        <p className="mb-6">We collect information you provide directly to us when you create an account, upload materials, or contact us. This includes your name, your email address, and the content of the files you upload to your subjects. When you answer a quiz, we keep which questions you got wrong and when to show them to you again, so you can review them.</p>
        <p className="mb-6">{t.legal.minimumAge}</p>
        {/* The steps before a purchase (public.signup_platforms, public.offer_views, public.pricing_views). All approved by the owner 2026-12-31: docs/copy-drafts/funnel_records.md is the record.
            The first everywhere; the second names Pro, so the web always and the app only where the KnowFlowStore plugin answers, marked. In the app it has its own words, which name neither the website nor the pricing page (3.1.1). */}
        <p className="mb-6" data-kf-privacy-signup-platform="">We record with your account whether you made it on the website or in an app, and which app.</p>
        <AppStoreOnly as="p" mark="privacy-offers" className="mb-6">{purchaseLinksAllowed(platform)
          ? 'When an offer of KnowFlow Pro is on your screen, we record with your account which offer it was, the day, and whether it was on the website or in an app. On the website, we also count how often the pricing page is opened each day; that count does not say who opened it. We use this only to improve how we offer KnowFlow Pro. It is not sold or used for advertising, and what is kept with your account is deleted with it.'
          : 'When an offer of KnowFlow Pro is on your screen, we record with your account which offer it was, the day, and where you saw it. We use this only to improve how we offer KnowFlow Pro. It is not sold or used for advertising, and what is kept with your account is deleted with it.'}</AppStoreOnly>
        {/* Commercial gap, step 2 (public.iap_events). Approved by the owner 2026-12-20, as drafted: docs/copy-drafts/pro_entry.md is the record.
            The web always; the app only where the KnowFlowStore plugin answers (build 9), marked. */}
        <AppStoreOnly as="p" mark="privacy-events" className="mb-6">When you open the KnowFlow Pro screen in the app, KnowFlow records with your account that you opened it and from which screen, whether the App Store&apos;s offer loaded, and whether you pressed Subscribe or Restore Purchases and how that ended: completed, cancelled, or failed, with the error the App Store reported. We use this record only to find where that screen fails and to improve it. It is not sold, it is not used for advertising, and it is deleted with your account.</AppStoreOnly>
        {/* Commercial gap, step 3 (public.ai_consent_events). Approved by the owner 2026-12-20, as drafted: docs/copy-drafts/ai_consent_events.md is the record.
            The web and the app alike: the sheet is the same in both. */}
        <p className="mb-6" data-kf-privacy-consent-events="">When KnowFlow asks your permission to send your content to Anthropic and Voyage AI, it records with your account that it asked and what you were doing when it asked, which answer you gave, and whether saving your answer failed and why. While you have not given that permission, it also records when you tap to add a file. This record never holds what your materials or your questions contain. We use it only to find where that step fails and to improve it. It is not sold, it is not used for advertising, and it is deleted with your account.</p>

        <h2 className="text-2xl font-semibold mt-8 mb-4 text-foreground">How We Use Your Information</h2>
        <p className="mb-6">We use what we collect to run KnowFlow: to store your materials, to answer your questions from them, to generate summaries and quizzes, and to count your usage against <PlatformText web="the limits of your plan" app="your account's limits" />. We do not sell your personal data or the content of your materials, and we do not use them for advertising.</p>

        <h2 className="text-2xl font-semibold mt-8 mb-4 text-foreground">Who We Share It With</h2>
        <p className="mb-6">KnowFlow is built on services run by other companies. Each one is used only to provide the part of KnowFlow described here. We do not authorise any of them to use your content for their own purposes, and none of them pays us for your data. We require each of them to protect your data to the standard this policy describes and to use it only to provide their service to us, except where an item below says otherwise.</p>
        <ul className="mb-6 space-y-3 list-disc ps-6">
          <li><strong>Supabase</strong> stores your account, the files you upload, your materials, your conversations and your quizzes.</li>
          <li><strong>Anthropic</strong> generates your summaries, your quizzes, and the answers to your questions.</li>
          <li><strong>Voyage AI</strong>, part of MongoDB, converts the text of your materials and your questions into the numerical form the search uses, so that KnowFlow can find the right passage.</li>
          {/* Step Wording-1: the app's variant names no plan and no other way to pay (3.1.1); the processor is still disclosed. It no longer says "nothing is paid inside this app": from build 9 the app sells KnowFlow Pro through the App Store (the next item). */}
          <li><strong>Paddle</strong><PlatformText web=" takes the payment if you subscribe to Pro on this website. Paddle is the seller of record and collects your payment details directly, so we never see your card." app=", only for a payment made through Paddle. Paddle is the seller of record for it and collects the payment details directly, so we never see a card." /></li>
          {/* Item 4j, store step 2: the web always; the app only where the KnowFlowStore plugin answers (build 9), marked. */}
          <AppStoreOnly as="li" mark="privacy-processor"><strong>Apple&apos;s App Store</strong>, only if you subscribe to KnowFlow Pro in the app. Apple takes the payment and keeps your payment details, so we never see them. When you subscribe, the app gives Apple your KnowFlow account&apos;s identifier, so that the purchase is matched to your account, and Apple sends KnowFlow a signed record of the subscription: its transaction number, the product, whether it is active and when it renews or ends. KnowFlow keeps that record with your account.</AppStoreOnly>
          <li><strong>Resend</strong> sends the emails KnowFlow has to send you, such as password resets.</li>
          <li><strong>Vercel</strong> hosts the website and handles every request made to it.</li>
          <li><p><strong>Cloudflare</strong> checks that a person, not a program, is creating an account with an email address. This starts as soon as you begin the sign-up form, even if you do not finish it. It receives your IP address and technical details of your browser, and also uses them to improve this check <span className="whitespace-nowrap">(<a className="underline" href="https://www.cloudflare.com/turnstile-privacy-policy/">Turnstile privacy addendum</a>)</span>. KnowFlow does not send it your name or your email address.</p></li>
          <li><strong>Railway</strong> runs the service that reads your uploaded file and turns it into text.</li>
          <li><strong>Google</strong>, only if you choose Sign in with Google. If you sign in with an email address and a password, Google is not involved.</li>
          {/* Sign in with Apple, item 4f: approved by the owner 2026-11-20 (PR #341); docs/copy/ARABIC_STRINGS_app_v14.md ("Not dictionary keys") is the record. */}
          <li><strong>Apple</strong>, only if you choose Sign in with Apple in the app. Apple gives KnowFlow an email address, which can be a private address that forwards to yours, and your name the first time you sign in. When you delete your account in the app, KnowFlow asks Apple to end its access.</li>
        </ul>
        <p className="mb-6"><strong>Anthropic and Voyage AI receive the text of your materials and your questions. They do not receive your name or your email address</strong>, because KnowFlow does not send those along with the text.</p>
        {/* The camera screen: approved by the owner 2026-11-18; docs/copy-drafts/camera_screen.md is the record. */}
        <p className="mb-6"><strong>If you photograph pages in the app, Anthropic also receives those photos, to read their text.</strong> KnowFlow deletes each photo from its storage once it has been read, and asks your permission for photos before the first one is sent.</p>
        <p className="mb-6" data-kf-privacy-voice="">When you ask with your voice in the app, Apple&apos;s speech recognition turns your question into text, on your phone when it can and otherwise on Apple&apos;s servers. KnowFlow receives only the text you choose to send, never the recording.</p>
        <p className="mb-6"><strong>We ask your permission before anything is sent to Anthropic or Voyage AI.</strong> The first time you upload a file, ask a question, or ask for a summary or a quiz, KnowFlow shows you who receives what and sends nothing until you agree. You can withdraw the permission at any time in Settings; from then on nothing new is sent, and uploading, asking, summaries and quizzes are unavailable until you give it again.</p>
        <p className="mb-6">The terms Anthropic publishes state that it does not train its models on content sent through its API. Voyage AI is set to zero retention on our account, so content sent from 12 September 2026 onward is deleted after it has been processed and is not used to improve their models.</p>

        <h2 className="text-2xl font-semibold mt-8 mb-4 text-foreground">Data Storage and Security</h2>
        <p className="mb-6">Your uploaded files are kept in private storage that is not readable from the public internet, in a folder that belongs to your account. The database applies row-level rules so that your subjects, materials, conversations, quizzes and study history can only be read by your own signed-in account. The site is served over HTTPS.</p>

        <h2 className="text-2xl font-semibold mt-8 mb-4 text-foreground">Your Rights</h2>
        <p className="mb-6">You can view the materials you have uploaded, and the email address on your account, from your dashboard.</p>

        <h2 className="text-2xl font-semibold mt-8 mb-4 text-foreground">Deleting Your Account and Data</h2>
        <p className="mb-6"><strong>You can delete your account yourself, from Settings in your dashboard.</strong> Deleting your account permanently removes your subjects, materials, conversations, quizzes and study history, together with every file you have uploaded, and <PlatformText web="immediately cancels a subscription paid through Paddle" app="stops any recurring payment made through Paddle" />. It cannot be undone, and nothing can be restored afterwards. {/* Item 4j, store step 2 (Apple 5.1.1(v)): the same gate as above. */}<AppStoreOnly as="span" mark="privacy-delete">Deleting your account does not cancel an App Store subscription: cancel it in your Apple Account settings.</AppStoreOnly> Changing your account details is still not available.</p>
        <p className="mb-6">If you cannot reach your dashboard, you can still request deletion of your account and its associated data by emailing <a className="underline" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> from the address you registered with.</p>

        <h2 className="text-2xl font-semibold mt-8 mb-4 text-foreground">How Long We Keep It</h2>
        <p className="mb-6">We keep your account and everything in it until you delete it. Nothing in it is removed automatically and there is no expiry date.</p>
        <p className="mb-6">Two things do not go when your account does. If a deletion fails part of the way through, we keep a record holding your account id and your email address so that we can finish it by hand. And the services listed above keep their own records under their own policies; the payment records Paddle holds are kept for tax and accounting.</p>
        {/* public.signup_passes: 10 minutes, then the job of supabase/migrations/20261231_account_day_cap.sql, every 2. Approved by the owner 2026-12-31: docs/copy/ARABIC_STRINGS_app_v30.md is the record. */}
        <p className="mb-6" data-kf-privacy-signup-pass="">If you sign up by email, we keep a one-way code made from your address, not the address itself, for at most 20 minutes.</p>

        <h2 className="text-2xl font-semibold mt-8 mb-4 text-foreground">Contact Us</h2>
        <p className="mb-6">If you have any questions about this Privacy Policy, please contact us at {SUPPORT_EMAIL}.</p>
      </div>
    </div>
  );
}
