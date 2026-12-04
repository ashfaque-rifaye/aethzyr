import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { PageHeader, SignedPage } from '../../../core/page/model.ts';
import { inventoryLink, inventoryOf } from '../../../core/relay/inventory.ts';
import { setTheirList } from '../../data/swap.ts';
import { testEdition, testPage, TEST_ISSUED } from '../test-edition.ts';
import type { AppCtx } from '../types.ts';
import { MailbagApp } from './App.tsx';
import { mailbagOf, mailbagOfEdition, mailbagView, toSend } from './model.ts';

afterEach(() => {
  cleanup();
  setTheirList(null);
});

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

  it('sends only what the other device lacks, one hop on, with this callsign in the chain, and never stale pages', () => {
    const mine = mailbagOf([page(300, 'RIVERSIDE', NOW + 3600), page(310, 'RIVERSIDE', NOW + 3600), page(320, 'RIVERSIDE', NOW - 1)]);
    const theirs = inventoryOf(mailbagOf([page(310, 'RIVERSIDE', NOW + 3600)]));
    const sent = toSend(mine, theirs, NOW, 'LANTERN-3');
    expect(sent.map((e) => [e.signed.page.header.page, e.hops, e.via.join()])).toEqual([[300, 1, 'LANTERN-3']]);
  });

  it('shows my page list for a swap, and works out what a pasted list is missing', async () => {
    const { edition } = await testEdition((kid) => [testPage(300, kid, 'Flood warning', ['^w P300']), testPage(310, kid, 'Shelters', ['^w P310'])]);
    const ctx: AppCtx = { edition, now: TEST_ISSUED + 60, variant: 'os98', openPage: () => {}, openApp: () => {} };
    render(<MailbagApp ctx={ctx} />);
    fireEvent.click(screen.getByRole('button', { name: 'Swap now' }));
    expect(screen.getByText(/Your page list: 2 pages in 27 bytes/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    fireEvent.click(screen.getByRole('button', { name: 'Give pages' }));
    // The other device holds only P310.
    const theirs = inventoryOf(mailbagOfEdition({ ...edition, pages: new Map([[310, edition.pages.get(310)!]]) }));
    fireEvent.change(screen.getByLabelText('Their page list link'), { target: { value: inventoryLink(theirs, 'https://ghost-signal.example/') } });
    fireEvent.click(screen.getByRole('button', { name: 'Read' }));
    expect(await screen.findByText(/They hold 1 page \(read by link\)\. They are missing 1:/)).toBeTruthy();
    expect(screen.getByText('P300 Flood warning · hop 1 of 6')).toBeTruthy();
  });
});
