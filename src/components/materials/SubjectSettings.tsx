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
 * - DELETE (big item 6b, PR 2; the server half, DELETE /api/subjects/[id], is
 *   live): below Cancel and Save, a hairline, then one full-width danger
 *   button at the default size (44 px; never `sm`, which is 36). It swaps the
 *   form for the CONFIRM VIEW in the same sheet (no second modal, so no
 *   nested focus trap): the title (focus moves to it, and the sheet's label
 *   becomes it), the warning, the line on what is kept, "Delete permanently"
 *   and "Keep subject" (back to the form, as it was typed, with focus back
 *   on the delete button). Escape or the backdrop closes the sheet, as
 *   always, and deletes nothing. "Delete permanently" sends ONE request
 *   (useSingleFlight, and nothing more once the subject is gone), reads
 *   "Deleting..." with aria-busy, disables Keep, and the sheet cannot close
 *   until the answer; 200 or 404 go home (replace, then refresh:
 *   src/lib/subject-delete-client.ts); anything else shows the failed line
 *   in the confirm view with both buttons working again; 401 goes to the login
 *   page (replace, no retry); after going home or to login, a page that has
 *   not left 3 s later is sent there with window.location.assign. The three
 *   button labels go through keepTogetherSubjectDelete (one line each in
 *   Arabic); the warning goes through keepSubjectDeleteWarning: its kept
 *   phrases ("Ask page", "Ask conversations"), its whole last sentence
 *   (keepLastSentence: no line ends inside it) and no line ending on a one-
 *   or two-letter word; the kept line through keepSubjectDeleteKept (the
 *   last rule alone).
 *
 * `demo` is for the preview page only (design-c): the sheet opens at once in
 * a fixed state, and Save and Delete never send anything.
 */
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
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
import { deleteSubjectAndGoHome, type SubjectDeleteOutcome } from '@/lib/subject-delete-client';
import { keepSubjectDeleteKept, keepSubjectDeleteWarning, keepTogetherSubjectDelete } from '@/lib/keep-together';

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
  deleteOpen: string;
  deleteTitle: string;
  deleteWarning: string;
  deleteKept: string;
  deleteConfirm: string;
  deleteKeep: string;
  deleting: string;
  deleteFailed: string;
  icons: Record<'book' | SubjectIconKey, string>;
}

/** The preview's fixed states (design-c); never set by the real page. The last three are the confirm view. */
export type SubjectSettingsDemo = 'open' | 'selected' | 'empty' | 'saving' | 'failed' | 'delete' | 'deleting' | 'deleteFailed';
export const SUBJECT_SETTINGS_DEMOS: readonly SubjectSettingsDemo[] = ['open', 'selected', 'empty', 'saving', 'failed', 'delete', 'deleting', 'deleteFailed'];
const CONFIRM_DEMOS: readonly SubjectSettingsDemo[] = ['delete', 'deleting', 'deleteFailed'];

type SheetView = 'form' | 'confirm';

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
  locale,
  onSaved,
  demo,
}: {
  subjectId: string;
  name: string;
  icon: string | null;
  labels: SubjectSettingsLabels;
  /** The page's locale: a deleted subject's page goes to /{locale}/dashboard. */
  locale: string;
  onSaved?: (row: SubjectSettingsSaved) => void;
  demo?: SubjectSettingsDemo;
}) {
  const [open, setOpen] = useState(Boolean(demo));
  // Each opening starts from the subject as it is now, on the form.
  const [opening, setOpening] = useState(0);
  const [view, setView] = useState<SheetView>(demo && CONFIRM_DEMOS.includes(demo) ? 'confirm' : 'form');
  // While the delete request runs (and after the subject is gone, until the page leaves) the sheet cannot close.
  const deleting = useRef(false);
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
          setView('form');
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
        onClose={() => {
          if (!deleting.current) setOpen(false);
        }}
        side="bottom"
        label={view === 'confirm' ? labels.deleteTitle : labels.title}
        initialFocus="panel"
        // The tile sits inside the subject header's card, whose entrance
        // leaves it a transform: written here, the sheet was drawn inside the
        // card. `portal` draws it under <body> and holds the page still.
        portal
        className="kf-clay mx-auto max-w-lg rounded-t-[1.75rem]"
      >
        {open && (
          <SubjectSettingsBody
            key={opening}
            subjectId={subjectId}
            name={name}
            icon={key}
            labels={labels}
            demo={demo}
            view={view}
            onView={setView}
            onDone={() => setOpen(false)}
            onSaved={(row) => {
              onSaved?.(row);
              // The home and the subjects list are server pages: their next
              // visit reads the new name and icon.
              router.refresh();
            }}
            onDelete={async () => {
              deleting.current = true;
              const outcome = await deleteSubjectAndGoHome(subjectId, locale, router);
              // Gone or signed out: the sheet stays shut to closing until the page leaves (3 s fallback in the client).
              if (outcome === 'failed') deleting.current = false;
              return outcome;
            }}
          />
        )}
      </Sheet>
    </>
  );
}

/**
 * One opening of the sheet: the form or the confirm view. What was typed and
 * chosen lives here, so "Keep subject" brings the form back as it was left.
 */
function SubjectSettingsBody({
  subjectId,
  name,
  icon,
  labels,
  demo,
  view,
  onView,
  onDone,
  onSaved,
  onDelete,
}: {
  subjectId: string;
  name: string;
  icon: SubjectIconKey | null;
  labels: SubjectSettingsLabels;
  demo?: SubjectSettingsDemo;
  view: SheetView;
  onView: (v: SheetView) => void;
  onDone: () => void;
  onSaved: (row: SubjectSettingsSaved) => void;
  onDelete: () => Promise<SubjectDeleteOutcome>;
}) {
  const picked = demo === 'selected' || demo === 'saving' || demo === 'failed';
  const [value, setValue] = useState(demo === 'empty' ? '' : name);
  const [chosen, setChosen] = useState<SubjectIconKey | null>(picked ? DEMO_PICK : icon);
  // Set by "Keep subject": the form, drawn again, puts focus back on its delete button.
  const [returning, setReturning] = useState(false);
  if (view === 'confirm') {
    return (
      <SubjectDeleteConfirm
        labels={labels}
        demo={demo}
        onKeep={() => {
          setReturning(true);
          onView('form');
        }}
        onDelete={onDelete}
      />
    );
  }
  return (
    <SubjectSettingsForm
      subjectId={subjectId}
      name={name}
      icon={icon}
      labels={labels}
      demo={demo}
      value={value}
      setValue={setValue}
      chosen={chosen}
      setChosen={setChosen}
      focusDelete={returning}
      onAskDelete={() => onView('confirm')}
      onDone={onDone}
      onSaved={onSaved}
    />
  );
}

function SubjectSettingsForm({
  subjectId,
  name,
  icon,
  labels,
  demo,
  value,
  setValue,
  chosen,
  setChosen,
  focusDelete,
  onAskDelete,
  onDone,
  onSaved,
}: {
  subjectId: string;
  name: string;
  icon: SubjectIconKey | null;
  labels: SubjectSettingsLabels;
  demo?: SubjectSettingsDemo;
  value: string;
  setValue: (v: string) => void;
  chosen: SubjectIconKey | null;
  setChosen: (k: SubjectIconKey | null) => void;
  focusDelete: boolean;
  onAskDelete: () => void;
  onDone: () => void;
  onSaved: (row: SubjectSettingsSaved) => void;
}) {
  const [nameError, setNameError] = useState(demo === 'empty');
  const [failed, setFailed] = useState(demo === 'failed');
  const [saving, setSaving] = useState(demo === 'saving');
  const inputRef = useRef<HTMLInputElement>(null);
  const deleteRef = useRef<HTMLButtonElement>(null);
  // Back from the confirm view: focus returns to the button that opened it.
  useEffect(() => {
    if (focusDelete) deleteRef.current?.focus();
  }, [focusDelete]);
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
      data-kf-kb-sheet=""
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

      <div data-kf-kb-action="stick" className="mt-5 flex gap-3">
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

      <div className="mt-5 border-t border-border pt-5">
        <button
          type="button"
          ref={deleteRef}
          data-kf-subject-delete-open=""
          onClick={onAskDelete}
          className={cn(buttonVariants({ variant: 'danger' }), 'w-full border border-danger-border')}
        >
          {keepTogetherSubjectDelete(labels.deleteOpen)}
        </button>
      </div>
    </form>
  );
}

/**
 * The confirm view: replaces the form in the same sheet. Focus moves to its
 * title on arrival (the sheet's label is the same title).
 */
function SubjectDeleteConfirm({
  labels,
  demo,
  onKeep,
  onDelete,
}: {
  labels: SubjectSettingsLabels;
  demo?: SubjectSettingsDemo;
  onKeep: () => void;
  onDelete: () => Promise<SubjectDeleteOutcome>;
}) {
  const [busy, setBusy] = useState(demo === 'deleting');
  const [failed, setFailed] = useState(demo === 'deleteFailed');
  const titleRef = useRef<HTMLHeadingElement>(null);
  // Once the subject is gone the page is leaving: no second request, whatever is pressed.
  const gone = useRef(false);
  const once = useSingleFlight();
  const uid = useId();
  const titleId = `${uid}-title`;
  const warnId = `${uid}-warning`;
  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  const confirm = once(async () => {
    if (demo || gone.current) return;
    setFailed(false);
    setBusy(true);
    const outcome = await onDelete();
    if (outcome === 'gone' || outcome === 'signin') {
      gone.current = true;
      return;
    }
    setBusy(false);
    setFailed(true);
  });

  return (
    <div
      data-kf-subject-delete={busy ? 'deleting' : failed ? 'failed' : 'confirm'}
      className="max-h-[92dvh] overflow-y-auto px-5 pt-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] [text-wrap:pretty]"
    >
      <h2
        id={titleId}
        ref={titleRef}
        tabIndex={-1}
        data-kf-subject-delete-title=""
        className="text-xl font-extrabold text-foreground outline-none"
      >
        {labels.deleteTitle}
      </h2>
      <p id={warnId} data-kf-subject-delete-warning="" className="mt-3 text-sm text-foreground">{keepSubjectDeleteWarning(labels.deleteWarning)}</p>
      <p data-kf-subject-delete-kept="" className="mt-3 text-sm text-muted-foreground">{keepSubjectDeleteKept(labels.deleteKept)}</p>

      {failed ? (
        <p role="alert" data-kf-subject-delete-failed="" className="mt-4 rounded-xl border border-danger-border bg-danger-subtle px-4 py-3 text-sm text-danger">
          {labels.deleteFailed}
        </p>
      ) : null}

      <div className="mt-5 flex flex-col gap-3">
        <button
          type="button"
          data-kf-subject-delete-confirm=""
          aria-describedby={warnId}
          aria-disabled={busy || undefined}
          aria-busy={busy || undefined}
          onClick={() => confirm()}
          className={cn(buttonVariants({ variant: 'danger' }), 'w-full border border-danger-border bg-danger-subtle')}
        >
          {busy ? labels.deleting : keepTogetherSubjectDelete(labels.deleteConfirm)}
        </button>
        <button
          type="button"
          data-kf-subject-delete-keep=""
          disabled={busy}
          onClick={onKeep}
          className={cn(buttonVariants({ variant: 'secondary' }), 'w-full')}
        >
          {keepTogetherSubjectDelete(labels.deleteKeep)}
        </button>
      </div>
    </div>
  );
}
