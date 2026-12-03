import { describe, expect, it } from 'vitest';
import { levelOf, paceSeconds, VENUES } from './model.ts';

describe('Read On Air', () => {
  it('estimates a slow, clear reading pace', () => {
    expect(paceSeconds(['THIS IS GHOST SIGNAL, PAGE THREE ONE ZERO.', 'GO UPHILL NOW.'])).toBe(5);
    expect(paceSeconds([])).toBe(0);
  });

  it('turns microphone samples into a level and advice', () => {
    expect(levelOf(new Float32Array(256)).db).toBe(-60);
    expect(levelOf(new Float32Array(256).fill(0.1))).toEqual({ db: -20, advice: 'Good level. Keep the phone a hand away from your mouth.' });
    expect(levelOf(new Float32Array(256).fill(0.9)).advice).toMatch(/Too loud/);
    expect(VENUES.find((v) => v.id === 'radio')?.tip).toMatch(/Over/);
  });
});
