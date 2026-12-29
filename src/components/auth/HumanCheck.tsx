'use client';

import { useEffect, useRef, useState } from 'react';
import { humanCheckOn, placeHumanCheck } from '@/lib/auth/human-check';
import { currentTheme } from '@/lib/theme';

/**
 * The place for Cloudflare's box on the sign-up form (src/lib/auth/human-check.ts).
 * Out of the flow and without a size until a tick is needed and again after it,
 * so nothing of Cloudflare's can lie over a field and the form looks as always;
 * then a line of ours above a box whose own words are Cloudflare's, in the
 * page's language. Without a site key it draws nothing.
 */
export function HumanCheck({ locale, label }: { locale: string; label: string }) {
  const outer = useRef<HTMLDivElement>(null);
  const el = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState(false);

  useEffect(() => {
    if (!humanCheckOn || !el.current || !outer.current?.parentElement) return;
    const card = getComputedStyle(outer.current.parentElement);
    const width = outer.current.parentElement.clientWidth - parseFloat(card.paddingLeft) - parseFloat(card.paddingRight);
    return placeHumanCheck({ el: el.current, language: locale, theme: currentTheme(), width, onBox: setBox });
  }, [locale]);

  // The student may already have pressed the button, with the keyboard up: bring the box into view.
  useEffect(() => {
    if (!box) return;
    const at = document.activeElement;
    if (at instanceof HTMLInputElement && at.form?.querySelector('button[type="submit"]:disabled')) at.blur();
    outer.current?.scrollIntoView({ block: 'nearest' });
  }, [box]);

  if (!humanCheckOn) return null;
  return (
    <div ref={outer} data-kf-human-check={box ? 'box' : ''} className={box ? 'flex flex-col items-center gap-2' : 'pointer-events-none absolute h-0 w-0 overflow-hidden'}>
      <p role="status" className="text-center text-sm font-semibold text-foreground">{box && label}</p>
      <div ref={el} className="w-full text-center" />
    </div>
  );
}
