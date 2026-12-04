// What may move on screen (safety.md; spec 06, requirement 9.1 and Property 5). The Plain mood and
// prefers-reduced-motion both make the shell calm: no scanlines, no static, no moving rewind, and
// nothing that moves for longer than CALM_MAX_MS. Pure: the caller says whether reduced motion is on.
import type { Mood } from './VhsFrame.tsx';

export const CALM_MAX_MS = 200;

/** A calm tape swap shows a still card for this long, with nothing moving on it. */
export const CALM_SWAP_MS = 500;

/**
 * Class names of the effects a calm shell never renders: scanlines, vignette, the rewind bands,
 * noise and progress bar, and the Signal Lost static. They are the only elements allowed an
 * animation or transition longer than CALM_MAX_MS, which Property 5 checks against the CSS.
 */
export const EFFECT_CLASSES = [
  'vhs-scan',
  'vhs-vig',
  'rewind-bands',
  'rewind-band',
  'rewind-noise',
  'rewind-bar',
  'signallost-noise',
  'signallost-band',
  'intro-static',
  'intro-bands',
  'intro-band',
  'intro-flicker',
  'intro-reveal',
  'broadcast-scan',
  'broadcast-roll',
  'broadcast-ticker--scroll',
] as const;

export function isCalm(mood: Mood, reducedMotion: boolean): boolean {
  return mood === 'plain' || reducedMotion;
}
