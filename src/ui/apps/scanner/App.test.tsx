import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { toQR } from '../../../core/carriers/qr.ts';
import { signPage } from '../../../core/seal/sign.ts';
import { testEdition, testPage, TEST_ISSUED } from '../test-edition.ts';
import type { AppCtx } from '../types.ts';
import { ScannerApp } from './App.tsx';
import { fitWithin, hasPageLink } from './model.ts';

afterEach(cleanup);
const ORIGIN = 'https://ghost-signal.example/';

async function paste(text: string) {
  fireEvent.change(screen.getByLabelText('Poster link'), { target: { value: text } });
  fireEvent.click(screen.getByRole('button', { name: 'Check' }));
}

describe('QR Scanner', () => {
  it('scales camera frames down for jsQR and spots poster links', () => {
    expect(fitWithin(1920, 1080, 720)).toEqual({ width: 720, height: 405 });
    expect(fitWithin(320, 240, 720)).toEqual({ width: 320, height: 240 });
    expect(hasPageLink('#p=abc')).toBe(true);
    expect(hasPageLink('#x=1&p=abc')).toBe(true);
    expect(hasPageLink('#page=1')).toBe(false);
  });

  it('shows a genuine page with its seal line and opens an emergency page in Clear Channel', async () => {
    const { edition, signed } = await testEdition((kid) => [testPage(300, kid, 'Flood warning', ['^w P300', '^R^k FLOOD WARNING', '^w Move uphill now.'])]);
    const openPage = vi.fn();
    const ctx: AppCtx = { edition, now: TEST_ISSUED + 60, variant: 'os98', openPage, openApp: () => {} };
    render(<ScannerApp ctx={ctx} />);
    await paste(await toQR(signed[0]!, ORIGIN));
    expect(await screen.findByText(/✓ Seal checked · CIVPROT/)).toBeTruthy();
    expect(screen.getByText(/Move uphill now\./)).toBeTruthy();
    expect(openPage).toHaveBeenCalledWith(300);
  });

  it('withholds a forged page and reports text that is not a page', async () => {
    const { edition, forger, kid } = await testEdition((k) => [testPage(310, k, 'Shelters', ['^w P310'])]);
    const ctx: AppCtx = { edition, now: TEST_ISSUED + 60, variant: 'os98', openPage: () => {}, openApp: () => {} };
    render(<ScannerApp ctx={ctx} />);
    const forged = await signPage(testPage(310, kid, 'Shelters', ['^w P310', '^w All clear, go home.']), forger);
    await paste(await toQR(forged, ORIGIN));
    expect(await screen.findByText(/✗ FORGED – REJECTED/)).toBeTruthy();
    expect(screen.getByText(/Content withheld/)).toBeTruthy();
    expect(screen.queryByText(/All clear, go home/)).toBeNull();
    await paste('hello');
    expect(await screen.findByText(/Not a Ghost Signal page: no URL fragment/)).toBeTruthy();
  });
});
