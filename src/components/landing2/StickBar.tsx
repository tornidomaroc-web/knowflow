'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { stickShows } from './stick';

/**
 * The phone's bar: the visitor's own door, kept in reach (stick.ts has the
 * rule for when). Hidden in the server's HTML, so without JavaScript there is
 * no bar and nothing is ever covered. `visibility`, not `display`: the bar
 * keeps its size while hidden, and a hidden bar takes no focus.
 */
export function StickBar({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(false);

  useEffect(() => {
    const bar = ref.current;
    const root = bar?.closest('[data-kf-landing2]');
    const cta = root?.querySelector('[data-l2-cta]');
    const doors = root?.querySelector('#doors');
    if (!bar || !root || !cta || !doors) return;
    const lasts = [...root.querySelectorAll('[data-l2-last]')];
    let frame = 0;
    const read = () => {
      frame = 0;
      setOn(stickShows({
        viewport: window.innerHeight,
        bar: bar.offsetHeight,
        cta: cta.getBoundingClientRect(),
        doors: doors.getBoundingClientRect(),
        lasts: lasts.map((l) => l.getBoundingClientRect()),
      }));
    };
    const ask = () => { if (!frame) frame = requestAnimationFrame(read); };
    read();
    window.addEventListener('scroll', ask, { passive: true });
    window.addEventListener('resize', ask);
    // A section's last line may have been read while it was still rising (motion.css): read it again once it stands.
    root.addEventListener('animationend', ask);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener('scroll', ask);
      window.removeEventListener('resize', ask);
      root.removeEventListener('animationend', ask);
    };
  }, []);

  return (
    <div ref={ref} className="l2-stick" data-l2-stick={on ? 'on' : 'off'}>
      {children}
    </div>
  );
}
