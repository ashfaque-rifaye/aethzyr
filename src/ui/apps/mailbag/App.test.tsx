import { describe, expect, it } from 'vitest';
import type { PageHeader, SignedPage } from '../../../core/page/model.ts';
import { mailbagOf, mailbagView } from './model.ts';

const NOW = 1_793_457_000;
function page(n: number, area: string, expires: number, sealed = false): SignedPage {
  const header: PageHeader = { page: n, title: `Page ${n}`, area, event: 'INFO', issued: NOW - 600, expires, issuer: 'CIVPROT', kid: '6e971fb8', lang: 'en', edition: 1, demo: true };
  const body = sealed ? { sealed: { alg: 'PBKDF2-SHA256/AES-GCM-256' as const, iter: 1000, salt: 'AA', iv: 'AA', ct: 'AA' } } : { rows: ['DEMO / FICTION · NOT A REAL ALERT'] };
  return { page: { header, body }, sig: new Uint8Array(64) };
}

describe('Mailbag', () => {
  it('puts sealed family pages under For you, our area first under Fresh, and expired pages under Stale', () => {
    const bag = mailbagOf([
      page(101, 'RIVERSIDE', NOW + 3600),
      page(300, 'NORTH', NOW + 3600),
      page(310, 'RIVERSIDE', NOW + 3600),
      page(712, 'RIVERSIDE', NOW + 3600, true),
      page(320, 'RIVERSIDE', NOW - 1),
    ]);
    const view = mailbagView(bag, 'RIVERSIDE', NOW);
    expect(view.forYou.map((r) => r.label)).toEqual(['712 PAGE 712']);
    expect(view.forYou[0]?.note).toBe('SEALED');
    // Our area first; within it emergency pages (300–399) lead, then page order.
    expect(view.fresh.map((r) => r.page)).toEqual([310, 101, 300]);
    expect(view.fresh.at(-1)?.note).toMatch(/^NORTH · /);
    expect(view.stale.map((r) => [r.page, r.note])).toEqual([[320, 'EXPIRED']]);
    expect(view.count).toBe(5);
    expect(view.edition).toBe(1);
  });
});
