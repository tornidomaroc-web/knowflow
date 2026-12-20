'use client';

import { cn } from '@/lib/utils';
import { useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

interface SheetProps {
  open: boolean;
  onClose: () => void;
  /** Physical side; callers pick based on RTL for start/end drawers. */
  side?: 'left' | 'right' | 'bottom';
  className?: string;
  label?: string;
  /**
   * Where focus goes on open. 'first' (the default, unchanged): the first
   * focusable inside. 'panel': the dialog itself, named by `label`, so no
   * control shows a keyboard focus ring the moment the sheet appears; Tab
   * then reaches the first control (the owner's review of #305: the AI
   * permission sheet opened with a ring around its privacy link).
   */
  initialFocus?: 'first' | 'panel';
  /**
   * Draw the sheet as a child of <body> instead of where it is written, and
   * hold the page still while it is open. For a sheet whose trigger sits
   * inside a card: `position: fixed` is measured from the nearest ancestor
   * with a transform, and a card's entrance (`.rise`, globals.css: a transform
   * animation that fills forwards) leaves it one for good, so the subject
   * settings sheet, written inside the subject header, was drawn inside the
   * header card with its top cut off (PR #366 on a phone). Off by default:
   * the other sheets are written outside any card, and the history drawer
   * relies on its `md:hidden` wrapper.
   */
  portal?: boolean;
  /**
   * Whether a tap on the scrim (the dimmed page around the panel) closes the
   * sheet. On by default, as every sheet did. Off for a sheet that is a
   * QUESTION, where closing is an answer: the AI permission sheet
   * (commercial gap, step 3), whose scrim used to count as "Not now" and
   * released the file the student had just picked. Escape still calls
   * `onClose` either way (the keyboard's explicit way out).
   */
  scrimCloses?: boolean;
  children: ReactNode;
}

const noop = () => () => {};

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Lightweight controlled drawer. Overlay-click (unless `scrimCloses` is off)
 * and Escape close it; aria-modal
 * is set; and while open it TRAPS focus (P2.4): focus moves into the panel on
 * open, Tab/Shift+Tab cycle within it, and focus is restored to the trigger on
 * close. Required now that Sheet hosts the interactive conversation drawer.
 */
export function Sheet({ open, onClose, side = 'bottom', className, label, initialFocus = 'first', portal = false, scrimCloses = true, children }: SheetProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  // <body> exists in the browser only. On the server and while hydrating a
  // portalled sheet is written in place, as every sheet was (the same HTML);
  // from the first client render on it is drawn under <body>.
  const onClient = useSyncExternalStore(noop, () => true, () => false);
  const inBody = portal && onClient;
  // Keep the latest onClose without re-running the open effect on every parent
  // render (callers pass inline arrows), which would otherwise re-steal focus.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const panel = panelRef.current;
    const previouslyFocused = document.activeElement as HTMLElement | null;

    const focusables = () =>
      panel ? Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)) : [];

    // Move focus into the panel (first focusable, else the panel itself; the
    // panel itself when asked).
    (initialFocus === 'panel' ? panel : (focusables()[0] ?? panel))?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab' || !panel) return;
      const items = focusables();
      if (items.length === 0) {
        e.preventDefault();
        panel.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey) {
        // From the panel itself (initialFocus 'panel'), Shift+Tab wraps to
        // the last control instead of leaving the dialog.
        if (active === first || active === panel || !panel.contains(active)) {
          e.preventDefault();
          last.focus();
        }
      } else if (active === last || !panel.contains(active)) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      previouslyFocused?.focus?.();
    };
  // `inBody`: the panel is a new element once the sheet moves under <body>.
  }, [open, initialFocus, inBody]);

  // A portalled sheet holds the page behind it still while it is open, and
  // gives back what was there when it closes.
  useEffect(() => {
    if (!open || !portal) return;
    const root = document.documentElement;
    const was = root.style.overflow;
    root.style.overflow = 'hidden';
    return () => {
      root.style.overflow = was;
    };
  }, [open, portal]);

  const panelPos =
    side === 'bottom'
      ? 'inset-x-0 bottom-0 rounded-t-2xl'
      : side === 'left'
        ? 'inset-y-0 left-0 h-full w-80 max-w-[85%]'
        : 'inset-y-0 right-0 h-full w-80 max-w-[85%]';

  const panelClosed =
    side === 'bottom' ? 'translate-y-full' : side === 'left' ? '-translate-x-full' : 'translate-x-full';

  const sheet = (
    <div className={cn('fixed inset-0 z-50', !open && 'pointer-events-none')} aria-hidden={!open}>
      <div
        onClick={scrimCloses ? onClose : undefined}
        data-kf-sheet-scrim=""
        data-kf-scrim-closes={scrimCloses ? undefined : 'false'}
        // bg-black/40 LEFT OFF THE SWEEP (#93): a modal scrim is black in every
        // theme by definition - it is absence of light, not a palette colour. A
        // tokenised scrim would go pale on the light theme and stop dimming.
        className={cn('absolute inset-0 bg-black/40 transition-opacity duration-200', open ? 'opacity-100' : 'opacity-0')}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        className={cn(
          'absolute bg-surface text-foreground shadow-card outline-none transition-transform duration-200',
          panelPos,
          open ? 'translate-x-0 translate-y-0' : panelClosed,
          className,
        )}
      >
        {children}
      </div>
    </div>
  );
  return inBody ? createPortal(sheet, document.body) : sheet;
}
