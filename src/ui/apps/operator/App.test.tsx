import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SignedPage } from '../../../core/page/model.ts';
import { OperatorApp } from './App.tsx';

afterEach(cleanup);
const NOW = 1_793_455_320 + 60;

const p310: SignedPage = {
  page: {
    header: { page: 310, title: 'Shelters', area: 'RIVERSIDE', event: 'SHL', issued: 1_793_455_320, expires: 1_793_498_520, issuer: 'CIVPROT', kid: '6e971fb8', lang: 'en', edition: 1, demo: true },
    body: { rows: ['^w P310 CIVPROT', '^B^w SHELTERS OPEN TONIGHT', '^g OPEN ^wNorth School Gym: pets welcome', '^w      Uphill on Hill Road.', 'DEMO / FICTION · NOT A REAL ALERT'] },
  },
  sig: new Uint8Array(64),
};

describe('Operator app', () => {
  it('answers from the signed page and cites it', () => {
    const onCite = vi.fn();
    render(<OperatorApp pages={[p310]} now={NOW} onCite={onCite} opening={['where can I sleep with my dog?']} />);
    expect(screen.getByText(/North School Gym: pets welcome/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /P310 ✓ signed/ }));
    expect(onCite).toHaveBeenCalledWith(310);
  });

  it('an answer quoting a demo page carries the DEMO label', () => {
    render(<OperatorApp pages={[p310]} now={NOW} onCite={() => {}} opening={['shelter with pets?']} />);
    expect(screen.getAllByText('DEMO / FICTION · NOT A REAL ALERT').length).toBeGreaterThan(0);
  });

  it('says so when no signed page covers the question, and cites nothing', () => {
    render(<OperatorApp pages={[p310]} now={NOW} onCite={() => {}} opening={['who won the football?']} />);
    expect(screen.getByText(/No signed page on this device answers that/)).toBeTruthy();
    expect(screen.getByText('No source: nothing was made up.')).toBeTruthy();
  });

  it('never quotes a page after it has expired', () => {
    render(<OperatorApp pages={[p310]} now={p310.page.header.expires} onCite={() => {}} opening={['where can I sleep with my dog?']} />);
    expect(screen.queryByText(/North School Gym/)).toBeNull();
    expect(screen.getByText(/No signed page on this device answers that/)).toBeTruthy();
  });
});
