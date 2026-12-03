// QR scanning (spec 02, task 2): find and read a QR code in RGBA pixels with jsQR. Pure: the caller
// grabs the pixels from a camera frame or a photo. The UI loads it lazily, like qrdraw.ts.
import jsQR from 'jsqr';

/**
 * The text of a QR code found in the pixels, or null. Camera frames try dark-on-light only, which
 * is quicker; photos also try the inverted image.
 */
export function scanImage(rgba: Uint8ClampedArray, width: number, height: number, mode: 'camera' | 'photo' = 'photo'): string | null {
  if (width <= 0 || height <= 0 || rgba.length < width * height * 4) return null;
  const found = jsQR(rgba, width, height, { inversionAttempts: mode === 'camera' ? 'dontInvert' : 'attemptBoth' });
  return found ? found.data : null;
}
