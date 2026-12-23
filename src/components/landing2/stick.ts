/**
 * WHEN THE BAR AT THE FOOT OF A PHONE MAY SHOW. Pure, so verify-landing.mjs
 * can hold it; design-c check 57 reads the same rule off the real page.
 *
 *   - only between the two places that already hold the door: after the hero's
 *     own buttons have left the screen, and before the last section enters it;
 *   - never over the last line of a section. A fixed bar covers whatever is
 *     beneath it, so while a section's last line would be under it the bar
 *     steps aside, and it comes back once the line has moved above it.
 */
export interface Span { top: number; bottom: number }

/** Room left between a section's last line and the bar, in px. */
export const STICK_GAP = 8;

export function stickShows({ viewport, bar, cta, doors, lasts }: {
  viewport: number;
  bar: number;
  cta: Span;
  doors: Span;
  lasts: Span[];
}): boolean {
  if (cta.bottom > 0 || doors.top < viewport) return false;
  const barTop = viewport - bar;
  return !lasts.some((l) => l.bottom > barTop - STICK_GAP && l.top < viewport);
}
