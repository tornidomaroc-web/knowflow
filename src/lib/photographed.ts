/**
 * A MATERIAL READ FROM PHOTOGRAPHED PAGES.
 *
 * Reading a photo is not reading a file: a formula or a number can come out
 * different from the page, and nothing in KnowFlow shows the student the text
 * that was read. So the material's card says where its text came from and what
 * to check (`dashboard.subjectDetail.photographedLine`), above the summary and
 * the quiz made from it.
 *
 * HOW IT IS KNOWN, with no column and no migration. /api/page-read stores one
 * `.md` file whose first line is the heading of the first page read
 * (`pagesMarkdown` in src/lib/page-reader.ts), in the language of the request,
 * and the ingestion service keeps a text file's text as it came. So every scan
 * ever made is known, the old ones too, whatever the student renamed it to. A
 * student's own `.md` file that starts with exactly that heading would be taken
 * for a scan; the cost is one line of text on its card.
 *
 * `photographed` is set by the camera screen on the material it has just made:
 * that object carries no text yet, and the card must not wait for a reload.
 *
 * Pure; no React.
 */
import { PAGE_HEADING } from './page-reader';

export interface PhotographedFields {
  file_type?: string | null;
  markdown_content?: string | null;
  photographed?: boolean;
}

const FIRST_LINE = new RegExp(`^## (?:${Object.values(PAGE_HEADING).map((h) => h.replace('{n}', '\\d{1,2}')).join('|')})(?:\\r?\\n|$)`);

export function isPhotographed(d: PhotographedFields): boolean {
  if (d.photographed) return true;
  return d.file_type === 'md' && typeof d.markdown_content === 'string' && FIRST_LINE.test(d.markdown_content);
}
