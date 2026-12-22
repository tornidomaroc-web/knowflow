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
