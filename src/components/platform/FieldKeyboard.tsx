'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { watchFieldKeyboard } from '@/lib/field-keyboard';

type CapacitorGlobal = { isNativePlatform?: () => boolean; getPlatform?: () => string };

/**
 * Starts the keyboard-up layout of the app's text-field screens
 * (src/lib/field-keyboard.ts). Mounted once, in the locale layout, because the
 * four auth pages and the dashboard share no other (forgot and reset are the
 * web's pages inside the app too, with no PlatformProvider to ask). Inside the
 * iOS app only, by Capacitor's own answer, as src/lib/speech/bridge.ts: the
 * web keeps its browser's behaviour, and an Android web view may shrink the
 * page itself for the keyboard, which these sums do not expect. It changes no
 * markup, so there is nothing for the server's reading to disagree with.
 */
export function FieldKeyboard() {
  const pathname = usePathname();
  const watcher = useRef<ReturnType<typeof watchFieldKeyboard> | null>(null);
  useEffect(() => {
    const C = (window as unknown as { Capacitor?: CapacitorGlobal }).Capacitor;
    if (!C?.isNativePlatform?.() || C.getPlatform?.() !== 'ios') return;
    const w = watchFieldKeyboard();
    watcher.current = w;
    return () => { w.stop(); watcher.current = null; };
  }, []);
  // A page that leaves with its field focused (a sign-in) may send no blur.
  useEffect(() => { watcher.current?.sync(); }, [pathname]);
  return null;
}
