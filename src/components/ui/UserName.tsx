import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

/**
 * A name the student typed (a subject's name), shown inside Arabic or English
 * UI. The fix for the 2026-11-03 phone test, Arabic UI: a Latin subject name
 * was cut at its START ("…N11 PROD CHECK 2026-08-10"), and in an Ask
 * suggestion the Latin name broke across two lines, so the sentence's full
 * stop sat against the front of a Latin word (".CHECK 2026-08-10").
 *
 * Two shapes, like FileName (file names keep FileName, which also handles the
 * extension):
 *
 * - BLOCK (the default): the element that holds only the name. `dir="auto"`
 *   gives it the name's own direction, so `truncate` cuts a Latin name at its
 *   right-hand end and an Arabic name at its left-hand end, and neutral
 *   characters at either end ("C++", "(1)") stay where the name puts them. The
 *   alignment stays the page's: right in Arabic, left in English, as before.
 * - INLINE (`inline`): a name inside a sentence. An isolating `<bdi>`, so the
 *   sentence's punctuation keeps the sentence's direction, laid out as one
 *   inline block so the name never breaks across lines; a name wider than the
 *   line takes a line of its own and wraps inside, never overflowing.
 *
 * - KEEP END (`keepEnd`, block only): a name of three words or more that
 *   wraps never leaves its last word alone on the last line. The last two
 *   words are one inline block (`kf-keep-end`), so they move to the next line
 *   together; a pair wider than the line takes a line of its own and wraps
 *   inside, never overflowing. Only for a name in one direction (no Arabic
 *   letter beside a Latin one): an inline block is one neutral character to
 *   the name's bidi, and would reorder a mixed name's runs. A mixed name keeps
 *   the plain text and only the page's text-wrap.
 *
 * Display only. No character is added: the rendered text is the stored name.
 */
const RTL_LETTER = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;
const LTR_LETTER = /[A-Za-z\u00C0-\u024F\u0370-\u03FF\u0400-\u04FF]/;
/** [head, space, last two words] of a one-direction name of 3+ words, else null. */
export function keepEndParts(name: string): [string, string, string] | null {
  if (RTL_LETTER.test(name) && LTR_LETTER.test(name)) return null;
  const m = name.match(/^([\s\S]*\S)(\s+)(\S+\s+\S+)$/);
  return m ? [m[1], m[2], m[3]] : null;
}

export function UserName({
  children,
  as: Tag = 'span',
  inline = false,
  keepEnd = false,
  className,
}: {
  children: ReactNode;
  as?: 'span' | 'p' | 'h1' | 'h2';
  inline?: boolean;
  keepEnd?: boolean;
  className?: string;
}) {
  if (inline) {
    return (
      <bdi dir="auto" className={cn('inline-block max-w-full', className)} data-username="">
        {children}
      </bdi>
    );
  }
  const parts = keepEnd && typeof children === 'string' ? keepEndParts(children) : null;
  return (
    <Tag dir="auto" className={cn('rtl:text-right ltr:text-left', className)} data-username="">
      {parts ? (
        <>
          {parts[0]}
          {parts[1]}
          <span className="kf-keep-end">{parts[2]}</span>
        </>
      ) : (
        children
      )}
    </Tag>
  );
}
