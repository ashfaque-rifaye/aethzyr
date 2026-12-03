// QR Scanner (spec 02, Requirement 1.2): frame sizing for jsQR and the rule for showing a result.

/** Scale a frame so its longer side is at most `max` pixels: jsQR is quicker on smaller frames. */
export function fitWithin(width: number, height: number, max: number): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height, 1));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** True when two signatures are the same bytes, so a scanned page is the copy this device holds. */
export function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((byte, i) => byte === b[i]);
}

/** The fragment a phone camera app opens Ghost Signal with: `#p=<page>`. */
export function hasPageLink(hash: string): boolean {
  return /(^#|&)p=/.test(hash);
}
