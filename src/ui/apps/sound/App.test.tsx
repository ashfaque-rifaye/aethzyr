import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { TelegramVerdict } from '../../../core/carriers/telegram.ts';
import type { TrustedKey } from '../../../core/seal/keys.ts';
import { DemoLabel, SealBannerView } from './App.tsx';
import { bannerFor, freshLine, tabForScreen } from './model.ts';

const telegram = {
  page: 300,
  issued: 1_793_455_320,
  expires: 1_793_455_320 + 12 * 3600,
  kid: '6e971fb8',
  event: 'FLW' as const,
  area: 'RIVERSIDE',
  text: 'FLOOD WARNING STOP MOVE UPHILL NOW STOP SEE P310',
  demo: true,
};
const key = { kid: '6e971fb8', issuer: 'CIVPROT', demo: true } as unknown as TrustedKey;

describe('sound app', () => {
  it('shows SEAL OK for a genuine telegram and FORGED – REJECTED for a forged one', () => {
    const genuine: TelegramVerdict = { status: 'genuine', telegram, key };
    const forged: TelegramVerdict = { status: 'forged', telegram, key };
    expect(bannerFor(genuine, ['PYRGATE']).title).toBe('SEAL OK');
    expect(bannerFor(forged).title).toBe('FORGED – REJECTED');
    expect(bannerFor(forged).detail).toContain('does not match CIVPROT');
    expect(bannerFor({ status: 'unknown-issuer', telegram }).title).toBe('UNVERIFIED');
  });

  it('announces the verdict politely: demo alerts never use aria-live="assertive"', () => {
    render(<SealBannerView banner={bannerFor({ status: 'forged', telegram, key })} />);
    const status = screen.getByRole('status');
    expect(status.textContent).toContain('FORGED – REJECTED');
    expect(status.getAttribute('aria-live')).toBe('polite');
  });

  it('always shows the permanent demo label', () => {
    render(<DemoLabel />);
    expect(screen.getByText('DEMO / FICTION · NOT A REAL ALERT')).toBeTruthy();
  });

  it('reports freshness against the tape clock and picks the tab from the deep link', () => {
    expect(freshLine(telegram, telegram.issued + 60)).toBe('FRESH TO 02:02 · HOP 0/6');
    expect(freshLine(telegram, telegram.expires)).toBe('STALE SINCE 02:02');
    expect(tabForScreen('PDATelegram')).toBe('send');
    expect(tabForScreen('PDAListen')).toBe('listen');
  });
});
