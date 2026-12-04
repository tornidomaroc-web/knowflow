'use client';

/**
 * SUBJECT SETTINGS (big item 6, PR 2): the subject header's icon tile, which
 * opens the subject settings sheet (rename + icon).
 *
 * - THE CONTROL is the subject's own 52 px tile (the chosen icon on its fixed
 *   tint, or the peach book), a button at every width, named "Subject
 *   settings", with a small gold pencil coin on its corner that says it can
 *   be changed.
 * - THE SHEET (the shared Sheet: focus trap, Escape, focus restore,
 *   aria-modal; drawn under <body> with the page held still, `portal`) holds the name field (trimmed, 1..60, maxLength 60, 16 px
 *   below md so iOS does not zoom; a blank name shows the approved sentence
 *   under the field and writes nothing) and twelve native radios in one
 *   fieldset: the book (null) first, then the eleven keys in
 *   SUBJECT_ICON_KEYS order. Native radios give one tab stop, arrow keys and
 *   RTL arrow order for free; each radio is named by its approved icon name
 *   (a visually hidden span), and one caption line under the grid shows the
 *   checked one's name. The checked tile has the gold edge (--accent-edge,
 *   >= 3:1 against the sheet in both themes) and the gold check coin, so the
 *   state does not rest on colour alone.
 * - SAVE writes { name, icon } once (saveSubjectSettings, the student's own
 *   client; useSingleFlight so a double press is one write) and shows
 *   "Saving..." meanwhile; it is never `disabled`, so the label keeps full
 *   contrast, and a second press is simply ignored. Any failure keeps the
 *   sheet open with what was typed and chosen, and one "failed" line. Nothing
 *   changed: the sheet closes without a write.
 *
 * `demo` is for the preview page only (design-c): the sheet opens at once in
 * a fixed state, and Save never writes.
 */
import { useId, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Sheet } from '@/components/ui/Sheet';
import { Input, buttonVariants } from '@/components/ui';
import { cn } from '@/lib/utils';
import { ClayCheck } from '@/components/clay/ClayIcons';
import { SubjectGlyph, subjectTint } from '@/components/clay/SubjectGlyph';
import { SUBJECT_ICON_KEYS, SUBJECT_NAME_MAX, subjectIconKey, type SubjectIconKey } from '@/lib/subject-icons';
import { saveSubjectSettings, trimSubjectName } from '@/lib/subject-settings';
import { createClient } from '@/lib/supabase/client';
import { useSingleFlight } from '@/lib/use-single-flight';

export interface SubjectSettingsLabels {
  open: string;
  title: string;
  nameLabel: string;
  nameHint: string;
  nameEmpty: string;
  iconLabel: string;
  save: string;
  saving: string;
  cancel: string;
  failed: string;
  icons: Record<'book' | SubjectIconKey, string>;
}

/** The preview's fixed states (design-c); never set by the real page. */
export type SubjectSettingsDemo = 'open' | 'selected' | 'empty' | 'saving' | 'failed';
export const SUBJECT_SETTINGS_DEMOS: readonly SubjectSettingsDemo[] = ['open', 'selected', 'empty', 'saving', 'failed'];

/** The twelve tiles of the grid: the book (null) first, then the keys in order. */
export const SUBJECT_ICON_TILES: readonly (SubjectIconKey | null)[] = [null, ...SUBJECT_ICON_KEYS];

/** The icon the preview's "selected", "saving" and "failed" states pick. */
const DEMO_PICK: SubjectIconKey = 'economics';

export interface SubjectSettingsSaved {
  id: string;
  name: string;
  icon: SubjectIconKey | null;
}

/** The pencil coin on the header tile's corner: decorative, the button carries the name. */
function PencilCoin() {
  return (
    <svg width="20" height="20" viewBox="0 0 22 22" aria-hidden="true" focusable="false">
      <circle cx="11" cy="11" r="10" fill="url(#kf-c-gold)" />
      <path d="M7 15l.7-2.8 5.6-5.6 2.1 2.1-5.6 5.6z" fill="#1A1611" />
      <path d="M14 6l2 2" stroke="#1A1611" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function SubjectSettingsControl({
  subjectId,
  name,
  icon,
  labels,
  onSaved,
  demo,
}: {
  subjectId: string;
  name: string;
  icon: string | null;
  labels: SubjectSettingsLabels;
  onSaved?: (row: SubjectSettingsSaved) => void;
  demo?: SubjectSettingsDemo;
}) {
  const [open, setOpen] = useState(Boolean(demo));
  // Each opening starts from the subject as it is now.
  const [opening, setOpening] = useState(0);
  const router = useRouter();
  const key = subjectIconKey(icon);
  return (
    <>
      <button
        type="button"
        data-kf-subject-settings={key ?? 'book'}
        aria-haspopup="dialog"
        aria-label={labels.open}
        title={labels.open}
        onClick={() => {
          setOpening((n) => n + 1);
          setOpen(true);
        }}
        className={`kf-tint-${subjectTint(key, 0)} pressable relative inline-flex h-[3.25rem] w-[3.25rem] shrink-0 items-center justify-center rounded-[1.0625rem] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-surface`}
      >
        <SubjectGlyph icon={key} index={0} />
        <span className="absolute -bottom-1 -end-1 inline-flex">
          <PencilCoin />
        </span>
      </button>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        side="bottom"
        label={labels.title}
        initialFocus="panel"
        // The tile sits inside the subject header's card, whose entrance
        // leaves it a transform: written here, the sheet was drawn inside the
        // card. `portal` draws it under <body> and holds the page still.
        portal
        className="kf-clay mx-auto max-w-lg rounded-t-[1.75rem]"
      >
        {open && (
          <SubjectSettingsForm
            key={opening}
            subjectId={subjectId}
            name={name}
            icon={key}
            labels={labels}
            demo={demo}
            onDone={() => setOpen(false)}
            onSaved={(row) => {
              onSaved?.(row);
              // The home and the subjects list are server pages: their next
              // visit reads the new name and icon.
              router.refresh();
            }}
          />
        )}
      </Sheet>
    </>
  );
}

function SubjectSettingsForm({
  subjectId,
  name,
  icon,
  labels,
  demo,
  onDone,
  onSaved,
}: {
  subjectId: string;
  name: string;
  icon: SubjectIconKey | null;
  labels: SubjectSettingsLabels;
  demo?: SubjectSettingsDemo;
  onDone: () => void;
  onSaved: (row: SubjectSettingsSaved) => void;
}) {
  const picked = demo === 'selected' || demo === 'saving' || demo === 'failed';
  const [value, setValue] = useState(demo === 'empty' ? '' : name);
  const [chosen, setChosen] = useState<SubjectIconKey | null>(picked ? DEMO_PICK : icon);
  const [nameError, setNameError] = useState(demo === 'empty');
  const [failed, setFailed] = useState(demo === 'failed');
  const [saving, setSaving] = useState(demo === 'saving');
  const inputRef = useRef<HTMLInputElement>(null);
  const once = useSingleFlight();
  const uid = useId();
  const nameId = `${uid}-name`;
  const hintId = `${uid}-hint`;
  const errorId = `${uid}-error`;
  const state = saving ? 'saving' : failed ? 'failed' : nameError ? 'empty' : 'open';

  const save = once(async () => {
    if (demo) return;
    const trimmed = trimSubjectName(value);
    if (!trimmed) {
      setNameError(true);
      inputRef.current?.focus();
      return;
    }
    if (trimmed === name && chosen === icon) {
      onDone();
      return;
    }
    setFailed(false);
    setSaving(true);
    const res = await saveSubjectSettings(createClient(), subjectId, { name: trimmed, icon: chosen });
    setSaving(false);
    // `in`, not `res.ok`: tsconfig is not strict, so a boolean tag does not narrow.
    if ('row' in res) {
      onSaved(res.row);
      onDone();
    } else if (res.reason === 'nameEmpty') {
      setNameError(true);
      inputRef.current?.focus();
    } else {
      setFailed(true);
    }
  });

  return (
    <form
      noValidate
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        save();
      }}
      data-kf-subject-sheet={state}
      className="max-h-[92dvh] overflow-y-auto px-5 pt-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] [text-wrap:pretty]"
    >
      <h2 className="text-xl font-extrabold text-foreground">{labels.title}</h2>

      <div className="mt-4 flex flex-col gap-2">
        <label htmlFor={nameId} className="text-sm font-medium text-foreground">{labels.nameLabel}</label>
        <Input
          id={nameId}
          ref={inputRef}
          type="text"
          dir="auto"
          maxLength={SUBJECT_NAME_MAX}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            if (nameError) setNameError(false);
          }}
          aria-invalid={nameError || undefined}
          aria-describedby={nameError ? errorId : hintId}
          data-kf-subject-name=""
        />
        {nameError ? (
          <p id={errorId} data-kf-subject-name-error="" className="text-sm font-medium text-danger">{labels.nameEmpty}</p>
        ) : (
          <p id={hintId} className="text-xs text-muted-foreground">{labels.nameHint}</p>
        )}
      </div>

      <fieldset className="mt-5 min-w-0">
        <legend className="text-sm font-medium text-foreground">{labels.iconLabel}</legend>
        <div data-kf-icon-grid="" className="mt-2 grid grid-cols-4 gap-2 md:grid-cols-6">
          {SUBJECT_ICON_TILES.map((k) => {
            const checked = chosen === k;
            const tileName = labels.icons[k ?? 'book'];
            return (
              <label
                key={k ?? 'book'}
                data-kf-icon-tile={k ?? 'book'}
                data-kf-checked={checked ? '' : undefined}
                className={cn(
                  `kf-tint-${subjectTint(k, 0)}`,
                  'pressable relative flex h-16 min-w-0 cursor-pointer items-center justify-center rounded-2xl border-2',
                  'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-surface',
                  checked ? 'border-accent' : 'border-transparent',
                )}
              >
                <input
                  type="radio"
                  name="subject-icon"
                  value={k ?? 'book'}
                  checked={checked}
                  onChange={() => setChosen(k)}
                  className="sr-only"
                />
                <span className="sr-only">{tileName}</span>
                <SubjectGlyph icon={k} index={0} />
                {checked ? <ClayCheck width={18} height={18} className="absolute -top-1.5 -end-1.5" /> : null}
              </label>
            );
          })}
        </div>
        <p data-kf-icon-caption="" aria-hidden="true" className="mt-2 text-sm font-medium text-foreground">
          {labels.icons[chosen ?? 'book']}
        </p>
      </fieldset>

      {failed ? (
        <p role="alert" data-kf-subject-failed="" className="mt-4 rounded-xl border border-danger-border bg-danger-subtle px-4 py-3 text-sm text-danger">
          {labels.failed}
        </p>
      ) : null}

      <div className="mt-5 flex gap-3">
        <button type="button" onClick={onDone} className={cn(buttonVariants({ variant: 'secondary' }), 'flex-1')}>
          {labels.cancel}
        </button>
        <button
          type="submit"
          data-kf-subject-save=""
          aria-disabled={saving || undefined}
          aria-busy={saving || undefined}
          className={cn(buttonVariants({ variant: 'primary' }), 'flex-1')}
        >
          {saving ? labels.saving : labels.save}
        </button>
      </div>
    </form>
  );
}
