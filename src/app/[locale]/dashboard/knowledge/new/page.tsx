'use client';

import { useState, use, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { cn } from '@/lib/utils';
import { Input, buttonVariants } from '@/components/ui';
import { useTranslation, Locale, resolveLocale } from '@/lib/i18n';
import { purchaseLinksAllowed } from '@/lib/platform';
import { FREE_LIMITS, PRO_LIMITS, subjectLimitRefusal } from '@/lib/limits';
import { usePlatform } from '@/components/platform/PlatformProvider';
import { KB_LANGUAGES, type KbLanguage } from '@/types';
import { subjectCreatedPath, subjectInsertFailure } from '@/lib/subject-create';
import { TEMPORARILY_UNAVAILABLE } from '@/lib/limit-messages';
import { SUBJECT_NAME_MAX } from '@/lib/subject-icons';
import { trimSubjectName } from '@/lib/subject-settings';
import { ProLimitOffer } from '@/components/iap/ProOffer';
import { useNewSubjectPreviewLimit } from '@/components/dashboard/NewSubjectPreview';

// 16 px below md, 20 px line kept: iOS zooms into a field under 16 px on
// focus and the zoom stays (Guideline 4.0; see AuthField.tsx).
const fieldClass =
  'w-full rounded-xl border border-border bg-input px-4 py-3 text-base leading-5 md:text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring';

// Type guard against the shared KB_LANGUAGES source of truth, so the runtime
// narrowing and the compile-time KbLanguage domain are literally the same list
// (mirrors the ingest route's isAllowedFileType). `.some` narrows a widened
// `string` with no cast — replacing the old `as 'ar'|'en'|'both'` assertion.
function isKbLanguage(v: string): v is KbLanguage {
  return KB_LANGUAGES.some((l) => l === v);
}

// Each language's existing i18n label key, keyed by KbLanguage so adding a
// language to KB_LANGUAGES without giving it a label here is a compile error.
const LANG_LABEL: Record<KbLanguage, 'languageAr' | 'languageEn' | 'languageBoth'> = {
  ar: 'languageAr',
  en: 'languageEn',
  both: 'languageBoth',
};

export default function NewKnowledgeBasePage({
  params,
}: {
  params: Promise<{ locale: Locale }>;
}) {
  const { locale } = use(params);
  const safeLocale: Locale = resolveLocale(locale);
  const t = useTranslation(safeLocale);
  // Which shell this page is in, from the request through the dashboard
  // layout's PlatformProvider: inside the app the limit refusal carries no
  // upgrade sentence (Apple 3.1.1(a)).
  const platform = usePlatform();
  const router = useRouter();
  const supabase = createClient();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [language, setLanguage] = useState<KbLanguage>('ar');
  // Commercial gap, step 2: the refusal was the subject limit, so the app
  // shows what Pro holds under it (`ProLimitOffer` draws nothing on the web,
  // in build 8, on Android or for a Pro account).
  // PREVIEW ONLY: the limit to start on (undefined on the real route).
  const previewLimit = useNewSubjectPreviewLimit();
  const [limitReached, setLimitReached] = useState(previewLimit !== undefined);
  const [error, setError] = useState<string | null>(
    previewLimit === undefined
      ? null
      : (!purchaseLinksAllowed(platform) ? t.dashboard.newKb.errorLimitApp : t.dashboard.newKb.errorLimitFree).replace('{limit}', String(previewLimit))
        + (purchaseLinksAllowed(platform) ? ' ' + t.dashboard.newKb.errorLimitUpgrade : '')
  );
  const [loading, setLoading] = useState(false);
  // Subject settings PR 2: a name that is blank once trimmed gets the
  // approved sentence under the field, and nothing is sent. Before, spaces
  // passed `required` and the database's CHECK answered with its raw message.
  const [nameEmpty, setNameEmpty] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = trimSubjectName(name);
    if (!trimmedName) {
      setNameEmpty(true);
      nameRef.current?.focus();
      return;
    }
    setLoading(true);
    setError(null);
    setLimitReached(false);

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setError(t.dashboard.newKb.errorAuth);
      setLoading(false);
      return;
    }

    // Unread is not "at the limit": a lost connection or a 5xx says so, in the
    // student's language, and gives the button back; a 401 is a gone session.
    const res = await fetch('/api/check-limit').catch(() => null);
    const room = res?.ok ? await res.json().catch(() => null) : null;
    if (typeof room?.canCreate !== 'boolean') {
      setError(res?.status === 401 ? t.dashboard.newKb.errorAuth : TEMPORARILY_UNAVAILABLE[safeLocale]);
      setLoading(false);
      return;
    }
    const { canCreate, limit, tier } = room;
    const showLimit = (n: unknown, plan: unknown) => {
      const template = !purchaseLinksAllowed(platform) ? t.dashboard.newKb.errorLimitApp
        : plan === 'pro' ? t.dashboard.newKb.errorLimitPro : t.dashboard.newKb.errorLimitFree;
      const upgrade = plan !== 'pro' && purchaseLinksAllowed(platform) ? ' ' + t.dashboard.newKb.errorLimitUpgrade : '';
      setError(template.replace('{limit}', String(n)) + upgrade);
      setLimitReached(true);
    };
    if (!canCreate) {
      // Tier-correct message with the real limit interpolated from the API, so
      // the copy can never drift from the enforced number. A Pro user never sees
      // the free-plan / upgrade wording.
      // Inside the app no plan is named, for either tier (Step Wording-1).
      showLimit(limit, tier);
      setLoading(false);
      return;
    }

    // The insert returns the new row's id, so the student lands INSIDE the
    // subject, on the upload tile (activation fix 1). The same policy that
    // lets the student insert the row (`for all using (auth.uid() = user_id)`)
    // lets them read it back; with no id the list is the fallback.
    const { data: created, error: insertError } = await supabase
      .from('knowledge_bases')
      .insert({
        user_id: user.id,
        name: trimmedName,
        description,
        language
      })
      .select('id')
      .single();

    if (insertError) {
      // 23514: a CHECK refused the row; on this insert only the name has one
      // (knowledge_bases_name_length), so it is the name sentence, never the
      // database's own message. Unreachable after the trim above, kept as the
      // floor. Any other error is one of two approved sentences
      // (`subjectInsertFailure`); only its code is logged.
      // KF001: the database's own subject limit (20261221_subject_limit.sql)
      // refused the row, e.g. a second tab created the 5th meanwhile. The same
      // sentence, and the same Pro offer under it, as the check above; the
      // limit is the one the database applied.
      const dbLimit = subjectLimitRefusal(insertError, typeof limit === 'number' ? limit : FREE_LIMITS.knowledge_bases);
      const failure = subjectInsertFailure(insertError);
      if (failure === 'name') {
        setNameEmpty(true);
        nameRef.current?.focus();
      } else if (dbLimit !== null) {
        showLimit(dbLimit, dbLimit === PRO_LIMITS.knowledge_bases ? 'pro' : 'free');
      } else {
        console.error('Subject not created:', insertError.code || 'no answer');
        setError(failure === 'session' ? t.dashboard.newKb.errorAuth : TEMPORARILY_UNAVAILABLE[safeLocale]);
      }
      setLoading(false);
    } else {
      router.push(subjectCreatedPath(safeLocale, created?.id));
    }
  };

  return (
    <div>
      <div className="max-w-xl">
        <h1 data-kf-kb-title="" className="mb-8 text-2xl font-semibold tracking-tight md:text-3xl">
          {t.dashboard.newKb.title}
        </h1>

        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          {error && (
            <div className="rounded-xl border border-danger-border bg-danger-subtle px-4 py-3 text-sm text-danger">
              {error}
            </div>
          )}
          {error && limitReached && <ProLimitOffer kind="subjects" className="mt-0" />}

          <div className="flex flex-col gap-2">
            <label htmlFor="kf-new-subject-name" className="text-sm font-medium text-foreground">{t.dashboard.newKb.name}</label>
            {/* The database holds a name to 1..60 characters (knowledge_bases_name_length,
                20261203); the field stops at the same number, so a typed name never runs past it. */}
            <Input
              id="kf-new-subject-name"
              ref={nameRef}
              type="text"
              required
              maxLength={SUBJECT_NAME_MAX}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (nameEmpty) setNameEmpty(false);
              }}
              aria-invalid={nameEmpty || undefined}
              aria-describedby={nameEmpty ? 'kf-new-subject-name-error' : undefined}
            />
            {nameEmpty && (
              <p id="kf-new-subject-name-error" data-kf-subject-name-error="" className="text-sm font-medium text-danger">
                {t.dashboard.subjectSettings.nameEmpty}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium text-foreground">{t.dashboard.newKb.description}</label>
            <textarea
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className={cn(fieldClass, 'resize-none')}
            />
          </div>

          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium text-foreground">{t.dashboard.newKb.language}</label>
            <select
              value={language}
              onChange={(e) => {
                const v = e.target.value;
                if (isKbLanguage(v)) setLanguage(v);
              }}
              className={cn(fieldClass, 'h-11 py-0')}
            >
              {KB_LANGUAGES.map((l) => (
                <option key={l} value={l}>{t.dashboard.newKb[LANG_LABEL[l]]}</option>
              ))}
            </select>
          </div>

          <div data-kf-kb-action="stick" className="flex">
            <button type="submit" disabled={loading} className={buttonVariants({ variant: 'primary' })}>
              {loading ? t.dashboard.newKb.creating : t.dashboard.newKb.create}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
