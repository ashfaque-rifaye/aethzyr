import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, parseSettings } from '../../data/settings.ts';
import type { AppCtx } from '../types.ts';
import { SetupApp } from './App.tsx';
import { COLOUR_BARS, firstStep, GREY_STEPS, stepMark } from './model.ts';

afterEach(cleanup);

describe('Setup', () => {
  it('draws eight evenly spaced grey steps from black to white, and the eight Teletext colours', () => {
    expect(GREY_STEPS).toHaveLength(8);
    expect(GREY_STEPS[0]).toBe('#000000');
    expect(GREY_STEPS[7]).toBe('#ffffff');
    const levels = GREY_STEPS.map((g) => parseInt(g.slice(1, 3), 16));
    levels.slice(1).forEach((v, i) => expect(v - levels[i]!).toBeGreaterThanOrEqual(36));
    expect(new Set(COLOUR_BARS).size).toBe(8);
  });

  it('marks finished, current and future steps, and the design link opens on the test card', () => {
    expect([0, 1, 2, 3].map((i) => stepMark(i, 2))).toEqual(['✓', '✓', '▸', '○']);
    expect(firstStep('OS98Setup')).toBe(2);
    expect(firstStep(null)).toBe(0);
  });

  it('keeps only known settings, so a damaged entry falls back to the defaults', () => {
    expect(parseSettings('{"area":"EAST","lang":"fr","setupDone":true}')).toEqual({ area: 'EAST', lang: 'fr', setupDone: true });
    expect(parseSettings('{"area":"51.5,-0.1","lang":"xx"}')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('not json')).toEqual(DEFAULT_SETTINGS);
  });

  it('walks from the test card to the drill, which opens P300 in Clear Channel, then finishes', () => {
    const openPage = vi.fn();
    const close = vi.fn();
    const ctx: AppCtx = { edition: null, now: 0, variant: 'os98', openPage, openApp: () => {}, close, screen: 'OS98Setup' };
    render(<SetupApp ctx={ctx} />);
    expect(screen.getByRole('heading', { name: 'Calibrate your receiver' })).toBeTruthy();
    expect(screen.getByRole('img', { name: /Ghost Signal test card/ })).toBeTruthy();
    expect(screen.getByText(/Area: Riverside/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Next >' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start practice drill' }));
    expect(openPage).toHaveBeenCalledWith(300);
    expect(screen.getByText('DEMO / FICTION · NOT A REAL ALERT')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
    expect(close).toHaveBeenCalled();
  });
});
