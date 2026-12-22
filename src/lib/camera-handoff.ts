/**
 * THE SCAN'S RESULT, CARRIED FROM THE HOME TO THE SUBJECT IT MADE.
 *
 * The camera screen on the empty home ends on the new subject's page. Which
 * pages could not be read is told to the student once, by the drop zone, and
 * is stored nowhere (src/components/upload/DropZone.tsx, `unread`), so without
 * this the move to the subject page would lose it. The home puts the result
 * here; the drop zone of that subject takes it when it mounts and shows the
 * same finished state as a scan started there.
 *
 * In memory only (one tab, gone on a full load), one result, taken once and
 * only by the subject it belongs to. Pure; no React.
 */
import type { CameraDone } from '@/components/upload/CameraPages';

let waiting: CameraDone | null = null;

export function putCameraResult(done: CameraDone): void {
  waiting = done;
}

export function takeCameraResult(kbId: string): CameraDone | null {
  if (!waiting || waiting.doc.kb_id !== kbId) return null;
  const done = waiting;
  waiting = null;
  return done;
}

/**
 * A SCAN HAS ENDED: THE HOME MUST BE DRAWN AGAIN, WHICHEVER HOME IT IS.
 *
 * The read takes up to a minute and the student may leave the home meanwhile.
 * The card that started it is then gone, and the home they come back to is
 * another one: opened before the read ended, or brought back by the router as
 * it was. So the end is announced here. The card on the screen hears it; with
 * none on the screen it is kept for the next one that still says "no subject"
 * (`stale`), and dropped by one the server has just drawn with the subject.
 */
const homes = new Set<() => void>();
let missed = false;

export function scanEnded(): void {
  if (homes.size === 0) missed = true;
  homes.forEach((redraw) => redraw());
}

export function onScanEnded(redraw: () => void, stale: boolean): () => void {
  homes.add(redraw);
  if (missed) {
    missed = false;
    if (stale) redraw();
  }
  return () => {
    homes.delete(redraw);
  };
}
