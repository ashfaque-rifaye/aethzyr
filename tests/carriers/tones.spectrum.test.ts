// safety.md: never generate the EAS/WEA attention signal (853 Hz + 960 Hz) or the 1050 Hz
// weather-radio tone, including shortened or distorted versions. This measures the audio we actually
// send (ggwave frames, with lead-in and tail) rather than trusting the protocol's documentation.
import fc from 'fast-check';
import { beforeAll, describe, expect, it } from 'vitest';
import { createModem, MIN_FRAME_BYTES } from '../../src/core/carriers/sound/modem.ts';
import type { Modem } from '../../src/core/carriers/sound/modem.ts';
import { FORBIDDEN_TONES_HZ, SIGN_ON_CHIME } from '../../src/core/carriers/sound/tones.ts';

const RATE = 48000;
/** 0.1 s analysis windows: 10 Hz frequency resolution. */
const WINDOW = 4800;
/** A window counts as containing a tone if more than this share of its energy is within ±10 Hz of it. */
const LIMIT = 0.01;

const HANN = Float64Array.from({ length: WINDOW }, (_, n) => 0.5 - 0.5 * Math.cos((2 * Math.PI * n) / (WINDOW - 1)));

/** Share of a window's energy near `hz` (Hann window + Goertzel; a pure tone at `hz` gives about 1). */
function share(samples: Float32Array, start: number, hz: number): number {
  let energy = 0;
  for (let n = 0; n < WINDOW; n++) {
    const v = (samples[start + n] ?? 0) * HANN[n]!;
    energy += v * v;
  }
  if (energy < 1e-9) return 0;
  let best = 0;
  for (const f of [hz - 10, hz, hz + 10]) {
    const coeff = 2 * Math.cos((2 * Math.PI * f) / RATE);
    let s1 = 0;
    let s2 = 0;
    for (let n = 0; n < WINDOW; n++) {
      const s0 = (samples[start + n] ?? 0) * HANN[n]! + coeff * s1 - s2;
      s2 = s1;
      s1 = s0;
    }
    const power = s1 * s1 + s2 * s2 - coeff * s1 * s2;
    best = Math.max(best, (3 * power) / (WINDOW * energy));
  }
  return best;
}

/** The loudest share each forbidden tone reaches in any window of the signal. */
function worst(samples: Float32Array): Record<number, number> {
  const out: Record<number, number> = {};
  for (const hz of FORBIDDEN_TONES_HZ) {
    let max = 0;
    for (let start = 0; start + WINDOW <= samples.length; start += WINDOW / 2) max = Math.max(max, share(samples, start, hz));
    out[hz] = max;
  }
  return out;
}

function sine(freqs: readonly number[], seconds: number): Float32Array {
  return Float32Array.from({ length: Math.round(RATE * seconds) }, (_, n) =>
    freqs.reduce((sum, f) => sum + Math.sin((2 * Math.PI * f * n) / RATE) / freqs.length, 0),
  );
}

let modem: Modem;
beforeAll(async () => {
  modem = await createModem(RATE);
});

describe('02-carriers tone safety', () => {
  it('the detector works: a synthetic 853 + 960 Hz pair is detected, and the chime is not an alert tone', () => {
    const alarm = worst(sine([853, 960], 1));
    expect(alarm[853]).toBeGreaterThan(0.3);
    expect(alarm[960]).toBeGreaterThan(0.3);
    const chime = worst(sine(SIGN_ON_CHIME.map((s) => s.hz), 1));
    for (const hz of FORBIDDEN_TONES_HZ) expect(chime[hz]).toBeLessThan(LIMIT);
  });

  it('02-carriers, Property 11 (added): no sound frame we send contains energy at 853, 960 or 1050 Hz', () => {
    let measured = 0;
    fc.assert(
      fc.property(fc.uint8Array({ minLength: MIN_FRAME_BYTES, maxLength: 140 }), (bytes) => {
        const levels = worst(modem.encode(bytes));
        measured = Math.max(measured, ...Object.values(levels));
        for (const hz of FORBIDDEN_TONES_HZ) expect(levels[hz]).toBeLessThan(LIMIT);
      }),
      { numRuns: 15 },
    );
    console.log(`tone safety: highest share at a forbidden frequency = ${(measured * 100).toFixed(4)}% (limit ${LIMIT * 100}%)`);
  }, 300_000);
});
