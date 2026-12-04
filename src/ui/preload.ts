// Warm everything the first screens need while the intro plays, so nothing waits after it: the
// signed edition (fetched and seal-checked), the lazy QR and sound-modem chunks, and the fonts.
import { loadGGWave } from '../core/carriers/sound/modem.ts';
import { loadEdition } from './data/edition.ts';

const FONTS = ['900 100px "Big Shoulders Display"', '42px "Mr Dafoe"', '22px "Permanent Marker"', '16px "Pixelify Sans"', '20px "VT323"', '15px "Silkscreen"', '15px "IBM Plex Mono"'];

let started = false;

export function preloadApp(): void {
  // Unit tests render the intro without a network or audio; there is nothing to warm there.
  if (started || import.meta.env.MODE === 'test') return;
  started = true;
  void loadEdition();
  void import('../core/carriers/qrdraw.ts').catch(() => undefined);
  void loadGGWave().catch(() => undefined);
  const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
  if (fonts) for (const font of FONTS) void fonts.load(font).catch(() => undefined);
}
