// QR drawing for the Poster Maker (spec 02, Requirement 1.1): a page link as one QR code at
// error-correction level M, and the SVG path of its dark modules. Pure; the UI loads it lazily so
// the qrcode library stays out of the first download.
import QRCode from 'qrcode';

export interface QrMatrix {
  /** Modules per side, without the quiet zone. */
  readonly size: number;
  readonly version: number;
  /** Row-major: true where the module is dark. */
  readonly dark: readonly boolean[];
}

/** Quiet zone in modules on every side, as ISO/IEC 18004 asks. */
export const QUIET_ZONE = 4;

export function qrMatrix(text: string): QrMatrix {
  const qr = QRCode.create(text, { errorCorrectionLevel: 'M' });
  return { size: qr.modules.size, version: qr.version, dark: Array.from(qr.modules.data, (bit) => bit !== 0) };
}

/** One SVG path for every dark module, with runs in a row merged. Coordinates include the quiet zone. */
export function qrPath(matrix: QrMatrix): string {
  const parts: string[] = [];
  for (let row = 0; row < matrix.size; row++) {
    let col = 0;
    while (col < matrix.size) {
      if (!matrix.dark[row * matrix.size + col]) {
        col++;
        continue;
      }
      const start = col;
      while (col < matrix.size && matrix.dark[row * matrix.size + col]) col++;
      parts.push(`M${start + QUIET_ZONE} ${row + QUIET_ZONE}h${col - start}v1h-${col - start}z`);
    }
  }
  return parts.join('');
}

/** RGBA pixels of the code (black on white, quiet zone included), `scale` pixels per module. */
export function qrPixels(matrix: QrMatrix, scale: number): { data: Uint8ClampedArray; width: number; height: number } {
  const side = (matrix.size + 2 * QUIET_ZONE) * scale;
  const data = new Uint8ClampedArray(side * side * 4).fill(255);
  for (let row = 0; row < matrix.size; row++) {
    for (let col = 0; col < matrix.size; col++) {
      if (!matrix.dark[row * matrix.size + col]) continue;
      for (let y = 0; y < scale; y++) {
        for (let x = 0; x < scale; x++) {
          const i = (((row + QUIET_ZONE) * scale + y) * side + (col + QUIET_ZONE) * scale + x) * 4;
          data[i] = data[i + 1] = data[i + 2] = 0;
        }
      }
    }
  }
  return { data, width: side, height: side };
}
