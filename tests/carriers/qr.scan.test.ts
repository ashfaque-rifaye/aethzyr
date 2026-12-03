// Spec 02-carriers, Requirement 1: every page of the demo edition survives the poster round trip
// page → #p= link → level-M QR modules → pixels → jsQR → seal check, with no camera and no network.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { qrPayloadBytes, qrVersionFor, receiveQR, toQR } from '../../src/core/carriers/qr.ts';
import { qrMatrix, qrPixels } from '../../src/core/carriers/qrdraw.ts';
import { scanImage } from '../../src/core/carriers/qrscan.ts';
import { decodeSignedPage } from '../../src/core/page/codec.ts';
import type { SignedPage } from '../../src/core/page/model.ts';
import { buildTrustStore } from '../../src/core/seal/keys.ts';
import type { TrustStore } from '../../src/core/seal/keys.ts';
import { DEMO_TRUST } from '../../src/demo/demo-keys.ts';

const ROOT = join(import.meta.dirname, '..', '..', 'public');
const ORIGIN = 'https://ghost-signal.example';
let store: TrustStore;

function load(path: string): SignedPage {
  const decoded = decodeSignedPage(new Uint8Array(readFileSync(join(ROOT, path))));
  if (!decoded.ok) throw new Error(`${path}: ${decoded.error}`);
  return decoded.value;
}

beforeAll(async () => {
  store = await buildTrustStore(DEMO_TRUST);
});

describe('02-carriers · QR poster to scanner', () => {
  it('every demo page fits one level-M code and reads back through pixels and jsQR as genuine', async () => {
    for (const n of [100, 101, 300, 310, 320, 712]) {
      const signed = load(`pages/p${n}.json`);
      const url = await toQR(signed, ORIGIN);
      const matrix = qrMatrix(url);
      expect(matrix.version).toBeLessThanOrEqual(qrVersionFor(qrPayloadBytes(url)) ?? 0);
      const image = qrPixels(matrix, 3);
      const text = scanImage(image.data, image.width, image.height, 'camera');
      expect(text, `P${n}`).toBe(url);
      const received = await receiveQR(text ?? '', store);
      expect(received.kind, `P${n}`).toBe('genuine');
      if (received.kind === 'genuine') expect(received.signed).toEqual(signed);
    }
  });

  it('a forged page read from a QR code fails the seal check', async () => {
    const url = await toQR(load('demo/forged/p300.json'), ORIGIN);
    const image = qrPixels(qrMatrix(url), 3);
    const received = await receiveQR(scanImage(image.data, image.width, image.height) ?? '', store);
    expect(received.kind).toBe('forged');
  });

  it('text that is not a Ghost Signal link is reported, never thrown', async () => {
    expect((await receiveQR('hello', store)).kind).toBe('invalid');
    expect((await receiveQR(`${ORIGIN}/#p=!!!`, store)).kind).toBe('invalid');
    expect(scanImage(new Uint8ClampedArray(16 * 16 * 4).fill(255), 16, 16)).toBeNull();
  });
});
