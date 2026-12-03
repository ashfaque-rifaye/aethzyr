import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AppCtx } from '../types.ts';
import { StationApp } from './App.tsx';
import { parseDrafts, signingNote } from './model.ts';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const page = { header: { page: 302, title: 'Shuttle notice', area: 'RIVERSIDE', event: 'FLW', issued: 1, expires: 61, issuer: 'CIVPROT', kid: '6e971fb8', lang: 'en', edition: 1, demo: true }, body: { rows: ['^w P302', 'DEMO / FICTION · NOT A REAL ALERT'] } };
const draft = {
  source: 'scripts/bulletins/riverside-shuttle-rumour.txt',
  headline: 'SHUTTLE BUS',
  sentences: [
    { id: 'S1', text: 'RIVERSIDE SHUTTLE NOTICE' },
    { id: 'S2', text: 'The River Ash is still rising at Old Mill Bridge.' },
  ],
  facts: [{ id: 'F1', field: 'WHAT', text: 'The River Ash is still rising at Old Mill Bridge', sourceIds: ['S2'] }],
  rejected: [{ fact: { id: 'F2', field: 'DO THIS', text: 'Free buses leave every 10 minutes', sourceIds: [] }, reason: 'no source sentence' }],
  dropped: [],
  page,
  telegram: { text: 'SHUTTLE BUS STOP SEE P302', bytes: 114, facts: [] },
  checks: [
    { id: 'traced', label: 'Facts traced', ok: false, detail: '1 of 2 facts rejected: signing is blocked', blocking: true },
    { id: 'translations', label: 'Translations reviewed', ok: false, detail: 'None drafted', blocking: false },
  ],
  signable: false,
  approval: null,
};

describe('The Station', () => {
  it('keeps well-formed drafts and drops malformed ones from the fetched file', () => {
    expect(parseDrafts({ drafts: [draft, { source: 'x' }, null] })).toHaveLength(1);
    expect(parseDrafts('nonsense')).toEqual([]);
    const [d] = parseDrafts({ drafts: [draft] });
    expect(signingNote(d!)).toMatch(/^Blocked/);
    expect(signingNote({ ...d!, signable: true })).toMatch(/--approve <CALLSIGN> 302/);
    expect(signingNote({ ...d!, signable: true, approval: { by: 'LANTERN-3', at: '2026-12-04T00:00:00Z' } })).toMatch(/^Approved by LANTERN-3/);
  });

  it('wires facts to their sentences, flags the unsourced one, and never offers signing in the browser', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ drafts: [draft] }), { status: 200 })));
    const ctx: AppCtx = { edition: null, now: 0, variant: 'os98', openPage: () => {}, openApp: () => {} };
    render(<StationApp ctx={ctx} />);
    expect(await screen.findByText('FAIL · Facts traced')).toBeTruthy();
    expect(screen.getByText(/REJECTED: no source sentence/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /F1 WHAT/ }));
    expect(screen.getByText('The River Ash is still rising at Old Mill Bridge.').closest('li')?.className).toBe('is-lit');
    expect((screen.getByRole('button', { name: 'Sign & Broadcast' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText('DEMO / FICTION · NOT A REAL ALERT', { selector: 'p' })).toBeTruthy();
  });
});
