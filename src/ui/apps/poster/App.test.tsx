import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { testEdition, testPage, TEST_ISSUED } from '../test-edition.ts';
import type { AppCtx } from '../types.ts';
import { PosterApp } from './App.tsx';
import { isFastextRow, posterText } from './model.ts';

afterEach(cleanup);
const ROWS = ['^w P310 ^yCIVPROT ^cGHOST SIGNAL', '^B^w SHELTERS OPEN TONIGHT', '', '^g OPEN ^wNorth School Gym: pets welcome', '^w      Uphill on Hill Road.', '', '^r300 FLOOD ^g310 SHELTER ^y320 WATER ^c100'];

describe('Poster Maker', () => {
  it('takes the headline from the title bar and leaves the Fastext row and the label off the summary', () => {
    const text = posterText(testPage(310, '00000000', 'Shelters', ROWS));
    expect(text.headline).toBe('SHELTERS OPEN TONIGHT');
    expect(text.lines).toEqual(['OPEN North School Gym: pets welcome', 'Uphill on Hill Road.']);
    expect(text.tab).toBe('P310 SHELTERS');
    expect(isFastextRow('300 FLOOD 310 SHELTER 320 WATER 100')).toBe(true);
    expect(isFastextRow('300 FLOOD WARNING · RIVERSIDE')).toBe(false);
  });

  it('draws the whole page as one QR code on a sheet that carries the DEMO label', async () => {
    const { edition } = await testEdition((kid) => [testPage(310, kid, 'Shelters', ROWS), testPage(300, kid, 'Flood warning', ['^w P300', '^R^k FLOOD WARNING'])]);
    const ctx: AppCtx = { edition, now: TEST_ISSUED + 60, variant: 'os98', openPage: () => {}, openApp: () => {} };
    render(<PosterApp ctx={ctx} />);
    // The first emergency page is chosen until another is picked.
    expect(screen.getByRole('button', { name: 'P300' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('article', { name: 'A4 poster for P300' }).textContent).toContain('DEMO / FICTION · NOT A REAL ALERT');
    expect(await screen.findByRole('img', { name: 'QR code holding the whole signed page P300' })).toBeTruthy();
    expect(screen.getByText(/QR version \d+ \(\d+ × \d+\) · level M/)).toBeTruthy();
  });
});
