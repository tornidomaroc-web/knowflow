'use client';

import { useEffect } from 'react';

/**
 * Plays the two drawings below the first screen once, when a quarter of each is
 * seen (motion.css). The server's HTML is the finished page and names no scene:
 * a scene is told to wait here, and only while it is still under the screen, so
 * without this script, or on a page opened further down, nothing is ever
 * missing. Draws nothing; React never renders the attributes, so never resets
 * them.
 *
 * ONCE PER LOAD: leaving the page by one of the site's own links marks <html>,
 * and a way back in the same visit finds the page finished, the hero included.
 * (`isConnected`: React's development double effect cleans up while the page
 * still stands, and must not count as leaving.)
 */
export function Scenes() {
  useEffect(() => {
    const html = document.documentElement;
    const hero = document.querySelector('.l2-hero');
    const wanted = 'IntersectionObserver' in window && !html.hasAttribute('data-l2-met') && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    const scenes = wanted
      ? [...document.querySelectorAll('.l2-chat, .l2-track')].filter((s) => s.getBoundingClientRect().top > window.innerHeight)
      : [];
    const seen = scenes.length > 0 && new IntersectionObserver((entries) => entries.forEach((e) => {
      if (!e.isIntersecting && e.boundingClientRect.top > 0) return;
      e.target.setAttribute('data-l2-scene', 'play');
      if (seen) seen.unobserve(e.target);
    }), { threshold: 0.25 });
    scenes.forEach((s) => { s.setAttribute('data-l2-scene', 'wait'); if (seen) seen.observe(s); });
    return () => {
      if (seen) seen.disconnect();
      scenes.forEach((s) => s.removeAttribute('data-l2-scene'));
      if (hero && !hero.isConnected) html.setAttribute('data-l2-met', '');
    };
  }, []);
  return null;
}
