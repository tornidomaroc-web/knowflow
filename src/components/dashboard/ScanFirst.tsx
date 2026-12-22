'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ClayCamera } from '@/components/clay/ClayIcons';
import { CameraPages, type CameraDone, type CameraPagesHandle } from '@/components/upload/CameraPages';
import { useAiConsent } from '@/components/ai-consent/AiConsentProvider';
import { onScanEnded, putCameraResult, scanEnded } from '@/lib/camera-handoff';
import { newBatchId } from '@/lib/page-photos';
import { subjectCreatedPath } from '@/lib/subject-create';
import { useRedraw } from '@/lib/use-redraw';
import { useTranslation, type Locale } from '@/lib/i18n';

/**
 * CAMERA FIRST ON THE EMPTY HOME (the iOS app from shell 2, no subject yet).
 *
 * Of 183 accounts, 158 signed in and 130 made a subject, but only 73 ever had
 * a file of their own ready; the way to the camera was five taps and a form.
 * This is one tap: it opens the phone's camera and the same camera screen the
 * subject page has (CameraPages: the same permission sheet at the same moment,
 * the same limits, the same route).
 *
 * NO SUBJECT IS MADE HERE. The screen names a subject id minted on the first
 * press and kept for as long as this card is mounted; the server makes that
 * subject when it holds text to save (src/lib/camera-subject.ts). Closing the
 * camera or the screen, or "Not now", leaves the account as it was.
 *
 * On success the student lands inside the new subject, where its page shows
 * the finished material and any page that could not be read
 * (src/lib/camera-handoff.ts). If they closed the screen while the pages were
 * being read, the home is drawn again instead, with the subject in it, or, if
 * the send failed, the screen opens again with the reason; if they left the
 * home, nothing moves under them, and the home they come back to is drawn
 * again (`onScanEnded`). Drawn again means on the screen: src/lib/use-redraw.ts.
 *
 * PHOTOGRAPHED PAGES ARE NOT THROWN AWAY. A failed send can leave a subject
 * behind (its material marked as failed), and the home drawn again then has
 * `show` false. The card stays while it holds pages, so "Try again" is still
 * there; with none it draws nothing.
 *
 * Whether it is drawn is the server's decision (the dashboard home:
 * `currentCameraFirst()`, and `show`: a subject count of exactly 0), so it is in the
 * first frame and the web, Android and build 8 get the home they had.
 */
export function ScanFirst({ locale, show }: { locale: Locale; show: boolean }) {
  const t = useTranslation(locale);
  const labels = t.dashboard.upload.camera;
  const router = useRouter();
  const redraw = useRedraw();
  const { noteFileTile } = useAiConsent();
  const [open, setOpen] = useState(false);
  const [subjectId, setSubjectId] = useState('');
  const [held, setHeld] = useState(false);
  const cameraRef = useRef<CameraPagesHandle>(null);
  // Read by `onDone`, which can run minutes after the render that made it.
  const openRef = useRef(open);
  openRef.current = open;
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  // A scan's end, this card's or that of a card the student left: the home in
  // the router's cache still says "no subject".
  useEffect(() => onScanEnded(redraw, show), [redraw, show]);

  const press = () => {
    // Inside the tap: a file input opens only in a user activation. Pages kept
    // from before are shown first; the screen has its own button for one more.
    if (!cameraRef.current?.holding()) cameraRef.current?.capture();
    // The same control, and the same event, as the upload sheet's camera tile.
    noteFileTile('sheet-camera');
    if (!subjectId) setSubjectId(newBatchId());
    setOpen(true);
  };

  const done = (result: CameraDone) => {
    putCameraResult(result);
    if (mounted.current) {
      if (openRef.current) router.push(subjectCreatedPath(locale, result.doc.kb_id));
      setOpen(false);
      setHeld(false);
    }
    scanEnded();
  };

  const close = () => {
    setOpen(false);
    setHeld(cameraRef.current?.holding() ?? false);
    // A send that was refused, failed or got no answer may still have made the
    // subject (the material can be in it, marked as failed): draw what is there.
    if (cameraRef.current?.unsettled()) scanEnded();
  };

  // Closed while the pages were being read, and the read failed: say so, with the pages.
  const failed = () => {
    if (mounted.current && openRef.current) return; // close() asks for the redraw
    if (mounted.current) setOpen(true);
    // The send may have left a subject behind, its material marked as failed.
    scanEnded();
  };

  if (!show && !open && !held) return null;

  return (
    // One box in the home's column: its `space-y` margin must not reach the
    // sheet, which would then start 18 px down and leave a strip uncovered.
    <div>
      <button
        type="button"
        data-kf-scan-first=""
        onClick={press}
        aria-haspopup="dialog"
        className="kf-streak pressable rise rise-1 flex min-h-[5.5rem] w-full items-center gap-4 rounded-[1.75rem] px-[1.125rem] py-4 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ClayCamera width={56} height={56} className="shrink-0" />
        <span className="min-w-0 flex-1">
          <span data-kf-scan-title="" className="block whitespace-nowrap text-[1.1875rem] font-extrabold leading-7 text-foreground">{labels.title}</span>
          <span data-kf-scan-desc="" className="mt-0.5 block text-[0.8125rem] font-medium leading-[1.125rem] text-[color:var(--clay-streak-muted)]">{labels.desc}</span>
        </span>
      </button>
      <CameraPages
        ref={cameraRef}
        open={open}
        onClose={close}
        kbId={subjectId}
        newSubject
        locale={locale}
        labels={labels}
        declined={t.dashboard.aiConsent.declined}
        onDone={done}
        onFailed={failed}
      />
    </div>
  );
}
