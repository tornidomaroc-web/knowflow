/**
 * `x_(i)` ON A MARKDOWN SCREEN. The page reader writes an index as `_( )`
 * (PAGE_READ_PROMPT, src/lib/page-reader.ts) and an answer copies it. Markdown
 * takes two such underscores for italics when the first one follows a symbol,
 * `∑_(i=1)^(n) x_(i)`: both vanish and the index reads as a product. An
 * underscore straight before "(" is therefore escaped before Markdown sees it;
 * inside `code` it is left alone, because no escape is read there.
 *
 * No lookbehind: iOS before 16.4 cannot parse one (scripts/verify-no-lookbehind.mjs).
 */
export function keepIndexMarks(markdown: string): string {
  if (!markdown.includes('_(')) return markdown;
  return markdown
    .split(/(`+[^`]*`+)/)
    .map((part, i) => (i % 2 ? part : part.replace(/\\?_(?=\()/g, '\\_')))
    .join('');
}
