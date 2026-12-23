import { Fragment } from 'react';
import { LatinText } from '@/components/ui/LatinText';
import { glueShortWords, keepLastWords, keepTogether } from '@/lib/keep-together';
import { splitLatinRuns } from '@/lib/latin-groups';

/**
 * EVERY SENTENCE OF THE LANDING GOES THROUGH HERE, so three rules hold on all
 * of them at every width and no string in the dictionary changes:
 *   - no line ends on a word of one or two letters (glueShortWords), nor on a
 *     preposition of three or a bare number (LEANS_ON_NEXT): each belongs to
 *     the word after it. The prototype's quiz answer ended a line so;
 *   - the last two words stay on one line (keepLastWords);
 *   - in an Arabic sentence each Latin run is its own left-to-right isolate,
 *     and a size such as "4 MB" is one too, number included: a run starts on
 *     a letter, so by itself it would draw "MB 4".
 * An Arabic sentence is one that HOLDS an Arabic letter, not one that starts
 * with it (LatinText's rule): two of these start with "KnowFlow" or "Apple".
 */
const SIZE = /(\d+[ \u00A0]MB)/;
const ARABIC = /[\u0600-\u06FF]/;

/** Words that lean on the one after them: Arabic with or without its "and" prefix, and a number before what it counts. */
const LEANS_ON_NEXT = /^\u0648?(\u0625\u0644\u0649|\u0639\u0644\u0649|\u062D\u062A\u0649|\d+)$|^(the|and|any|for)$/i;

export function landingWords(text: string): string {
  const words = glueShortWords(keepLastWords(keepTogether(text), 2)).split(' ');
  return words.reduce((line, word, i) => {
    const before = words[i - 1].split('\u00A0').pop() ?? '';
    return `${line}${LEANS_ON_NEXT.test(before) ? '\u00A0' : ' '}${word}`;
  });
}

const isolate = (key: string, run: string) => (
  <bdi key={key} dir="ltr" className="whitespace-nowrap">{run}</bdi>
);

export function LandingText({ text }: { text: string }) {
  const kept = landingWords(text);
  if (!ARABIC.test(kept)) return <LatinText text={kept} />;
  return (
    <>
      {kept.split(SIZE).map((part, i) =>
        SIZE.test(part)
          ? isolate(`${i}`, part)
          : splitLatinRuns(part).map((p, j) =>
              typeof p === 'string' ? <Fragment key={`${i}.${j}`}>{p}</Fragment> : isolate(`${i}.${j}`, p.run),
            ),
      )}
    </>
  );
}
