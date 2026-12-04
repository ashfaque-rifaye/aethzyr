import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import fc from 'fast-check';
import { afterEach, describe, expect, it } from 'vitest';
import { testEdition, testPage } from '../test-edition.ts';
import type { AppCtx } from '../types.ts';
import { BroadcastApp } from './App.tsx';
import { carouselPages, nextInCarousel, tickerItems } from './model.ts';

afterEach(cleanup);

describe('Ghost Broadcast', () => {
  it('06-retro-os-shell, Property 6: the Teletext carousel shows every page in order, wraps from the last to the first, and never skips one', () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(fc.integer({ min: 100, max: 399 }), { minLength: 1, maxLength: 12 }),
        fc.option(fc.integer({ min: 90, max: 420 }), { nil: null }),
        fc.integer({ min: 1, max: 40 }),
        (pages, start, steps) => {
          const order = [...pages].sort((a, b) => a - b);
          let current = start;
          const seen: number[] = [];
          for (let i = 0; i < steps; i++) {
            const next = nextInCarousel(order, current);
            expect(next).not.toBeNull();
            expect(order).toContain(next);
            // Never skips: no carousel page lies strictly between the old page and the new one.
            if (current !== null && next! > current) expect(order.some((n) => n > current! && n < next!)).toBe(false);
            // Wraps: going back down only happens from the last page (or past it), and lands on the first.
            if (current !== null && next! <= current) {
              expect(order.some((n) => n > current!)).toBe(false);
              expect(next).toBe(order[0]);
            }
            seen.push(next!);
            current = next;
          }
          // Any full cycle shows each page exactly once.
          if (seen.length >= order.length) {
            const cycle = seen.slice(0, order.length);
            expect(new Set(cycle).size).toBe(order.length);
          }
        },
      ),
      { numRuns: 1000 },
    );
    expect(nextInCarousel([], 100)).toBeNull();
  });

  it('puts only readable pages P100–P399 on the carousel, lowest first, and ends the ticker with the DEMO label', async () => {
    const { signed } = await testEdition((kid) => [
      testPage(310, kid, 'Shelters', ['^w P310', '^w Shelters', '^w North School Gym is open.']),
      testPage(100, kid, 'Index', ['^w P100', '^w Index', '^w 300 Flood warning']),
      testPage(888, kid, 'Test card', ['^w P888']),
    ]);
    const pages = carouselPages(signed);
    expect(pages.map((p) => p.page.header.page)).toEqual([100, 310]);
    const ticker = tickerItems(pages);
    expect(ticker[0]).toMatch(/^P100 INDEX/);
    expect(ticker.at(-1)).toBe('DEMO / FICTION · NOT A REAL ALERT');
  });

  it('changes channel with the buttons and the knob, shows the seal line on Teletext, and keeps the tone off on the test card', async () => {
    const { edition } = await testEdition((kid) => [testPage(100, kid, 'Index', ['^w P100', '^w Index']), testPage(300, kid, 'Flood warning', ['^w P300', '^R FLOOD WARNING'])]);
    const opened: number[] = [];
    const ctx: AppCtx = { edition, now: 0, variant: 'os98', openPage: (n) => opened.push(n), openApp: () => undefined };
    render(<BroadcastApp ctx={ctx} />);
    expect(screen.getByRole('region', { name: 'Channel 1: Teletext' })).toBeTruthy();
    expect(screen.getByText(/Seal checked/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Open P100 in the Receiver/ }));
    expect(opened).toEqual([100]);
    fireEvent.click(screen.getByRole('button', { name: /Channel knob/ }));
    expect(screen.getByRole('region', { name: 'Channel 2: News' })).toBeTruthy();
    expect(screen.getByText('GHOST SIGNAL NEWS')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '3 · Test card' }));
    expect(screen.getByRole('img', { name: /Ghost Signal test card/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: '♪ Tone off' }).getAttribute('aria-pressed')).toBe('false');
    expect(screen.getAllByText('DEMO / FICTION · NOT A REAL ALERT').length).toBeGreaterThan(0);
  });
});
