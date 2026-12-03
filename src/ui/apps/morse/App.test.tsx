import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { flashSchedule } from '../../../core/carriers/morse/morse.ts';
import type { AppCtx } from '../types.ts';
import { loopDelayMs, MorseApp } from './App.tsx';

afterEach(cleanup);
const ctx: AppCtx = { edition: null, now: 0, variant: 'os98', openPage: () => {}, openApp: () => {} };

describe('Morse Beacon', () => {
  it('shows the code and the flash-safety figure, and starts at 5 wpm', () => {
    render(<MorseApp ctx={ctx} />);
    expect(screen.getByLabelText('Morse code').textContent).toBe('··· ––– ··· / ·––· ···–– ·–––– –––––');
    expect(screen.getByText(/Speed 5 wpm/).textContent).toMatch(/peaks at [0-3] flashes in any second \(limit 3\)/);
  });

  it('never starts the next loop before the current message has finished', () => {
    const long = flashSchedule('PLEASE GO UPHILL TO NORTH SCHOOL GYM NOW');
    const duration = long.reduce((sum, s) => sum + s.ms, 0);
    expect(duration).toBeGreaterThan(30_000);
    expect(loopDelayMs(long)).toBeGreaterThanOrEqual(duration);
    expect(loopDelayMs(flashSchedule('SOS'))).toBe(30_000);
  });
});
