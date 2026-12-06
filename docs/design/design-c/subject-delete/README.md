# Subject delete (big item 6b, PR 2): before and after

Rendered by design-c run 47570768206 at head 53abc7e (check 39, motion on), the app shell, ar/en x light/dark x 390/360.

- `before/<case>-form.png`: main's sheet (no delete button; main has no confirm view, so there is no "before" confirm picture).
- `after/<case>-form.png`: the form with the divider and the full-width "Delete subject" button.
- `after/<case>-confirm.png`: the confirm view (title, warning, kept line, "Delete permanently", "Keep subject").

The web shell's pictures (16 more) are in the run's `design-c` artifact under `subject-delete/`.

## Fix 2 (keep "Ask page" whole, no line ends on a lone particle, 393 added)

Rendered by design-c run 47690446748 at head 352a873, app shell. Check 39: AFTER 24 of 24 cases without a finding; BEFORE (9298eb8, the witness) 8 of 24 with a finding, all at 360.

- `after/<case>-393-{form,confirm}.png` (8, new): the iPhone 14/15/16 width, 393x852.
- `after/` changed confirm views (6, replaced): ar-light/ar-dark 360, en-light/en-dark 360 and 390. Only the warning and kept-line band moved (0.30 to 0.64 % of pixels); every form picture is byte-identical.
- `before-9298eb8/<case>-{360,390,393}-confirm.png` (12, new): the same confirm view on 9298eb8, the layout this fix replaces. At 360 it shows the defects check 39 now catches: en "Ask conversations" split over two lines; the ar kept line's first line ending on a two-letter word. At 393 Chromium (pinned Rubik) keeps the ar page name on one line, so these pictures do not show the split the owner saw on the iPhone (WebKit); the fix holds there by no-break spaces, not by a measured width.
- `before/` is unchanged: #370's before (main without the delete button).
