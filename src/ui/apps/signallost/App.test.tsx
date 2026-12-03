import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PageHeader, SignedPage } from '../../../core/page/model.ts';
import { useConnectionLost } from '../../data/online.ts';
import type { AppCtx } from '../types.ts';
import { SignalLostApp } from './App.tsx';
import { closesOnKey, offlineSummary } from './model.ts';

function Watcher({ onLost }: { onLost: () => void }) {
  useConnectionLost(onLost);
  return null;
}

afterEach(cleanup);
const NOW = 1_793_457_000;
function page(n: number, title: string, expires: number, sealed = false, issued = NOW - 600): SignedPage {
  const header: PageHeader = { page: n, title, area: 'RIVERSIDE', event: 'INFO', issued, expires, issuer: 'CIVPROT', kid: '6e971fb8', lang: 'en', edition: 1, demo: true };
  const body = sealed ? { sealed: { alg: 'PBKDF2-SHA256/AES-GCM-256' as const, iter: 1000, salt: 'AA', iv: 'AA', ct: 'AA' } } : { rows: ['DEMO / FICTION · NOT A REAL ALERT'] };
  return { page: { header, body }, sig: new Uint8Array(64) };
}

describe('Signal Lost', () => {
  it('lists fresh emergency pages, then sealed family pages, and skips expired ones', () => {
    const s = offlineSummary(
      [page(100, 'Index', NOW + 60), page(310, 'Shelters', NOW + 60), page(300, 'Flood warning', NOW + 60), page(320, 'Water', NOW - 1), page(712, 'Family page', NOW + 60, true, NOW - 10)],
      NOW,
    );
    expect(s.count).toBe(5);
    expect(s.newest).toBe(NOW - 10);
    expect(s.highlights).toEqual([expect.stringMatching(/^P300 Flood warning · fresh to /), expect.stringMatching(/^P310 Shelters · fresh to /), 'P712 Family page (sealed)']);
  });

  it('closes on any key except Tab, modifiers, and Enter or Space on a button', () => {
    expect(closesOnKey('Escape', false)).toBe(true);
    expect(closesOnKey('a', true)).toBe(true);
    expect(closesOnKey('Tab', false)).toBe(false);
    expect(closesOnKey('Shift', false)).toBe(false);
    expect(closesOnKey('Enter', true)).toBe(false);
    expect(closesOnKey(' ', true)).toBe(false);
  });

  it('opens each time the connection drops, and not on load', () => {
    const onLost = vi.fn();
    render(<Watcher onLost={onLost} />);
    expect(onLost).not.toHaveBeenCalled();
    window.dispatchEvent(new Event('offline'));
    window.dispatchEvent(new Event('online'));
    window.dispatchEvent(new Event('offline'));
    expect(onLost).toHaveBeenCalledTimes(2);
  });

  it('fills the desktop, and a key press or a button closes it and opens what was asked for', () => {
    const close = vi.fn();
    const openApp = vi.fn();
    const ctx: AppCtx = { edition: null, now: NOW, variant: 'p8', openPage: () => {}, openApp, close };
    render(<SignalLostApp ctx={ctx} />);
    expect(screen.getByRole('dialog', { name: 'SIGNAL LOST' })).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(close).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Morse beacon' }));
    expect(close).toHaveBeenCalledTimes(2);
    expect(openApp).toHaveBeenCalledWith('morse');
  });
});
