/**
 * SUBJECT ICONS (big item 6, subject settings PR 1): the eleven clay glyphs a
 * student can choose for a subject, beside the default ClayBook (key null).
 *
 * The same system as ClayBook (ClayIcons.tsx): a 34 x 34 viewBox drawn at
 * 34 px, filled shapes on the SHARED `kf-c-*` gradients of <ClayDefs/> (no
 * gradient of their own, so light and dark need nothing new: only the tile
 * tint changes with the theme), a white catchlight, gold details. Decorative:
 * `aria-hidden`; the control around one carries the subject's or the icon's
 * name.
 *
 * What none of them may carry (and scripts/verify-subject-icons.mjs refuses):
 * a <text>, a letter, a digit or any script; a country's flag; a sacred text;
 * an id or gradient of its own. Nothing here is mirrored under RTL: a glyph is
 * a picture, the same in Arabic and English.
 *
 * Islamic education (the owner's decision, 2026-12-02): a closed book on a
 * book stand. No calligraphy, no crescent.
 *
 * PR 1 draws them and nothing uses them yet; the picker and the tiles come in
 * PR 2. The keys and each one's fixed tint live in src/lib/subject-icons.ts.
 */
import type { SVGProps, ReactElement } from 'react';
import type { SubjectIconKey } from '@/lib/subject-icons';

type P = SVGProps<SVGSVGElement>;
const G = (id: string) => `url(#kf-c-${id})`;
const base = (p: P) => ({ width: 34, height: 34, viewBox: '0 0 34 34', 'aria-hidden': true as const, focusable: 'false' as const, ...p });

/** Life and earth sciences: a green leaf with a gold vein, a small blue cell. */
export const SubjectScience = (p: P) => (
  <svg {...base(p)}>
    <path d="M6.5 28C5.5 15.5 13 6.5 28.5 5.5c.8 15-7.5 23-22 22.5z" fill={G('green')} />
    <path d="M8 26.5L22.5 12M13.4 21.1l-.6-5.4M17.6 16.9l5.2.6" fill="none" stroke={G('gold')} strokeWidth="2" strokeLinecap="round" />
    <circle cx="24.5" cy="24.5" r="5" fill={G('blue')} />
    <circle cx="25.3" cy="25.2" r="1.8" fill="#FFFFFF" fillOpacity="0.85" />
    <ellipse cx="14" cy="11.5" rx="3.6" ry="1.2" transform="rotate(-38 14 11.5)" fill="#FFFFFF" fillOpacity="0.55" />
  </svg>
);

/** Mathematics: a blue tile with four cream marks, plus, minus, times, equals. */
export const SubjectMaths = (p: P) => (
  <svg {...base(p)}>
    <rect x="5" y="5" width="24" height="24" rx="6.5" fill={G('blue')} />
    <path d="M17 8.5v17M8.5 17h17" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="1.2" strokeLinecap="round" />
    <path d="M11.8 9.4v5.2M9.2 12h5.2M19.6 12h5.2M9.9 20.1l3.8 3.8M13.7 20.1l-3.8 3.8M19.6 20.5h5.2M19.6 23.5h5.2" fill="none" stroke="#FFFFFF" strokeOpacity="0.92" strokeWidth="2.2" strokeLinecap="round" />
    <ellipse cx="10.5" cy="7.6" rx="3.4" ry="1.1" fill="#FFFFFF" fillOpacity="0.55" />
  </svg>
);

/** Physics: a gold nucleus inside three blue orbits, one green electron. */
export const SubjectPhysics = (p: P) => (
  <svg {...base(p)}>
    <g fill="none" stroke="#5A83BE" strokeWidth="2">
      <ellipse cx="17" cy="17" rx="13" ry="5.2" />
      <ellipse cx="17" cy="17" rx="13" ry="5.2" transform="rotate(60 17 17)" />
      <ellipse cx="17" cy="17" rx="13" ry="5.2" transform="rotate(120 17 17)" />
    </g>
    <circle cx="17" cy="17" r="4.6" fill={G('gold')} />
    <circle cx="29.2" cy="15.2" r="2.4" fill={G('green')} />
    <ellipse cx="15.6" cy="15" rx="1.8" ry="0.8" fill="#FFFFFF" fillOpacity="0.7" />
  </svg>
);

/** Chemistry: a cream flask with a gold rim, green liquid and two bubbles. */
export const SubjectChemistry = (p: P) => (
  <svg {...base(p)}>
    <path d="M13.3 6h7.4v8l7.2 11.7a3 3 0 0 1-2.6 4.6H8.7a3 3 0 0 1-2.6-4.6l7.2-11.7z" fill={G('cream')} />
    <path d="M9.9 19.6h14.2l3.8 6.1a3 3 0 0 1-2.6 4.6H8.7a3 3 0 0 1-2.6-4.6z" fill={G('green')} />
    <rect x="11.6" y="3.8" width="10.8" height="3.4" rx="1.7" fill={G('gold')} />
    <circle cx="14" cy="25" r="1.7" fill="#FFFFFF" fillOpacity="0.8" />
    <circle cx="19.4" cy="22.6" r="1.1" fill="#FFFFFF" fillOpacity="0.8" />
    <ellipse cx="15" cy="12" rx="0.9" ry="2.8" fill="#FFFFFF" fillOpacity="0.75" />
  </svg>
);

/** Languages: two overlapping bubbles, blue behind and peach in front, no letters. */
export const SubjectLanguages = (p: P) => (
  <svg {...base(p)}>
    <path d="M8 4.5h12a4.5 4.5 0 0 1 4.5 4.5v5A4.5 4.5 0 0 1 20 18.5h-7l-4.5 3.5v-3.6A4.5 4.5 0 0 1 3.5 14V9A4.5 4.5 0 0 1 8 4.5z" fill={G('blue')} />
    <path d="M14 12.5h12a4.5 4.5 0 0 1 4.5 4.5v5a4.5 4.5 0 0 1-4.5 4.5h-.5v3.6L21 26.5h-7A4.5 4.5 0 0 1 9.5 22v-5a4.5 4.5 0 0 1 4.5-4.5z" fill={G('peach')} />
    <rect x="14" y="17.2" width="11.5" height="2.4" rx="1.2" fill="#FFFFFF" fillOpacity="0.8" />
    <rect x="14" y="21.4" width="7.5" height="2.4" rx="1.2" fill="#FFFFFF" fillOpacity="0.6" />
    <ellipse cx="9" cy="7.2" rx="3.2" ry="1.1" fill="#FFFFFF" fillOpacity="0.55" />
  </svg>
);

/** Literature: a cream page with three lines and a gold quill across it. */
export const SubjectLiterature = (p: P) => (
  <svg {...base(p)}>
    <rect x="5" y="4" width="19" height="26" rx="4.5" fill={G('cream')} />
    <rect x="8.5" y="9" width="9.5" height="2.2" rx="1.1" fill="#9A8D79" />
    <rect x="8.5" y="13.6" width="11.5" height="2.2" rx="1.1" fill="#9A8D79" />
    <rect x="8.5" y="18.2" width="6.5" height="2.2" rx="1.1" fill="#9A8D79" />
    <path d="M14 28.5C15 17.5 21 9 31 4.5c-.6 10.6-6.8 19.2-17 24z" fill={G('gold')} />
    <path d="M14 28.5L27.5 9" fill="none" stroke="#B57A12" strokeWidth="1.3" strokeLinecap="round" />
    <path d="M14 28.5l-1.8 2.3" stroke="#1A1611" strokeWidth="1.8" strokeLinecap="round" />
    <ellipse cx="26" cy="9.5" rx="2.6" ry="0.9" transform="rotate(-50 26 9.5)" fill="#FFFFFF" fillOpacity="0.6" />
  </svg>
);

/** History and geography: a blue globe (meridians, gold equator) with a plain gold pennant. */
export const SubjectSocial = (p: P) => (
  <svg {...base(p)}>
    <circle cx="15" cy="19" r="11" fill={G('blue')} />
    <ellipse cx="15" cy="19" rx="4.6" ry="11" fill="none" stroke="#FFFFFF" strokeOpacity="0.8" strokeWidth="1.6" />
    <path d="M5 15.4h20M5 22.6h20" stroke="#FFFFFF" strokeOpacity="0.65" strokeWidth="1.5" />
    <path d="M4 19h22" stroke={G('gold')} strokeWidth="2" />
    <path d="M25 12.5V3.2" stroke="#9A8D79" strokeWidth="1.8" strokeLinecap="round" />
    <path d="M25.6 3.2l6 2.8-6 2.8z" fill={G('gold')} />
    <ellipse cx="10" cy="12" rx="3" ry="1.1" transform="rotate(-30 10 12)" fill="#FFFFFF" fillOpacity="0.6" />
  </svg>
);

/**
 * Islamic education: a closed green book standing in a gold book stand (the
 * stand's two crossed slats, the book in the upper V). A plain gold diamond
 * on the cover; no calligraphy, no script, no crescent.
 */
export const SubjectIslamic = (p: P) => (
  <svg {...base(p)}>
    <ellipse cx="17" cy="31" rx="11" ry="1.6" fill="#7E7262" fillOpacity="0.2" />
    <path d="M17 24.5L5 13.5M17 24.5l12-11" fill="none" stroke={G('gold')} strokeWidth="3.6" strokeLinecap="round" />
    <path d="M17 24.5l-8.6 6M17 24.5l8.6 6" fill="none" stroke={G('gold')} strokeWidth="3.6" strokeLinecap="round" />
    <path d="M7.5 30.5h3.6M22.9 30.5h3.6" stroke="#B57A12" strokeWidth="2" strokeLinecap="round" />
    <rect x="10" y="3" width="14" height="19" rx="3.5" fill={G('green')} />
    <rect x="20.2" y="5" width="2.4" height="15" rx="1.2" fill={G('cream')} />
    <path d="M15.1 8.6l2.8 3.4-2.8 3.4-2.8-3.4z" fill={G('gold')} />
    <circle cx="17" cy="24.5" r="1.6" fill="#B57A12" />
    <ellipse cx="13.8" cy="5.4" rx="2.6" ry="0.9" fill="#FFFFFF" fillOpacity="0.6" />
  </svg>
);

/** Philosophy and thinking: a cream bulb with a gold filament and gold glow, a taupe base. */
export const SubjectPhilosophy = (p: P) => (
  <svg {...base(p)}>
    <path d="M17 1.8v2.6M6.8 6l1.9 1.8M27.2 6l-1.9 1.8M3.4 15h2.6M28 15h2.6" fill="none" stroke={G('gold')} strokeWidth="2.2" strokeLinecap="round" />
    <path d="M17 6.5a8.6 8.6 0 0 1 5.2 15.4c-.8.6-1.2 1.4-1.2 2.3H13c0-.9-.4-1.7-1.2-2.3A8.6 8.6 0 0 1 17 6.5z" fill={G('cream')} />
    <path d="M15.4 24v-6.2M18.6 24v-6.2" stroke="#B57A12" strokeWidth="1.2" strokeLinecap="round" />
    <circle cx="17" cy="15.4" r="3.4" fill={G('gold')} />
    <rect x="12.6" y="24" width="8.8" height="6.4" rx="2.2" fill={G('taupe')} />
    <path d="M13.4 26.6h7.2" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="1.1" strokeLinecap="round" />
    <ellipse cx="13.8" cy="10.6" rx="2.4" ry="1" transform="rotate(-35 13.8 10.6)" fill="#FFFFFF" fillOpacity="0.8" />
  </svg>
);

/** Economics: three rising bars (green, blue, green) on a taupe base, a gold coin. */
export const SubjectEconomics = (p: P) => (
  <svg {...base(p)}>
    <rect x="4.5" y="19" width="6.5" height="10" rx="2.2" fill={G('green')} />
    <rect x="13.75" y="13.5" width="6.5" height="15.5" rx="2.2" fill={G('blue')} />
    <rect x="23" y="7.5" width="6.5" height="21.5" rx="2.2" fill={G('green')} />
    <rect x="3" y="28" width="28" height="3" rx="1.5" fill={G('taupe')} />
    <circle cx="9" cy="10" r="5" fill={G('gold')} />
    <circle cx="9" cy="10" r="2.8" fill="none" stroke="#B57A12" strokeWidth="1.1" />
    <ellipse cx="7.4" cy="7.4" rx="1.8" ry="0.8" fill="#FFFFFF" fillOpacity="0.7" />
  </svg>
);

/** Computing: a cream laptop with an ink screen and gold code chevrons, a taupe deck. */
export const SubjectComputing = (p: P) => (
  <svg {...base(p)}>
    <rect x="4.5" y="5" width="25" height="18.5" rx="3.5" fill={G('cream')} />
    <rect x="7" y="7.5" width="20" height="13.5" rx="1.8" fill={G('ink')} />
    <path d="M13 11l-3.2 3.2 3.2 3.2M21 11l3.2 3.2-3.2 3.2M18.4 10.6l-2.8 7.2" fill="none" stroke={G('gold')} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M2.5 24.5h29l-1.6 3.3a2 2 0 0 1-1.8 1.2H5.9a2 2 0 0 1-1.8-1.2z" fill={G('taupe')} />
    <rect x="14" y="24.5" width="6" height="1.6" rx="0.8" fill="#FFFFFF" fillOpacity="0.5" />
    <ellipse cx="9.5" cy="6.4" rx="2.8" ry="0.9" fill="#FFFFFF" fillOpacity="0.7" />
  </svg>
);

/**
 * Every key's drawing. A Record over SubjectIconKey: a key added to
 * src/lib/subject-icons.ts with no drawing here does not compile.
 */
export const SUBJECT_ICON_GLYPHS: Readonly<Record<SubjectIconKey, (p: P) => ReactElement>> = {
  science: SubjectScience,
  maths: SubjectMaths,
  physics: SubjectPhysics,
  chemistry: SubjectChemistry,
  languages: SubjectLanguages,
  literature: SubjectLiterature,
  social: SubjectSocial,
  islamic: SubjectIslamic,
  philosophy: SubjectPhilosophy,
  economics: SubjectEconomics,
  computing: SubjectComputing,
};
