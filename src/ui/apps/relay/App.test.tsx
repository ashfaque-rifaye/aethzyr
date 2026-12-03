import { describe, expect, it } from 'vitest';
import type { SignedPage } from '../../../core/page/model.ts';
import { candle, relayView } from './model.ts';

const p300: SignedPage = {
  page: {
    header: { page: 300, title: 'Flood warning', area: 'RIVERSIDE', event: 'FLW', issued: 1_000, expires: 1_000 + 3 * 3600 + 55 * 60 + 10, issuer: 'CIVPROT', kid: '00000000', lang: 'en', edition: 1, demo: true },
    body: { rows: [] },
  },
  sig: new Uint8Array(64),
};

describe('Pass It On', () => {
  it('shows the relay chain through the app relay rule, with the hop budget left', () => {
    const view = relayView(p300, 1_000);
    expect(view.env.via).toEqual(['ECHO-7-4', 'LANTERN-3']);
    expect(view.env.hops).toBe(2);
    expect(view.canPassOn).toBe(true);
    expect(candle(view.remaining)).toBe('03:55:10');
  });

  it('stops passing a page on once it has expired', () => {
    const view = relayView(p300, p300.page.header.expires);
    expect(view.canPassOn).toBe(false);
    expect(candle(view.remaining)).toBe('00:00:00');
  });
});
