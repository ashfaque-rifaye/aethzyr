// Tone safety. Ghost Signal never generates the EAS/WEA attention signal (853 Hz + 960 Hz),
// shortened or distorted versions of it, or the 1050 Hz weather-radio alert tone.
// 47 CFR 11.45 bars simulated alert tones. Our chime is original.

export const FORBIDDEN_TONES_HZ = [853, 960, 1050] as const;
/** Keep every tone at least this far from a forbidden frequency. */
export const TONE_GUARD_HZ = 40;

export interface ToneStep {
  readonly hz: number;
  readonly ms: number;
}

export function isForbiddenTone(hz: number): boolean {
  return FORBIDDEN_TONES_HZ.some((forbidden) => Math.abs(hz - forbidden) < TONE_GUARD_HZ);
}

/** Ghost Signal's sign-on chime: a rising three-note figure (E6, G6, C7), well clear of alert tones. */
export const SIGN_ON_CHIME: readonly ToneStep[] = [
  { hz: 1318.5, ms: 140 },
  { hz: 1568, ms: 140 },
  { hz: 2093, ms: 260 },
];

/** Morse beep pitch (the original 600 Hz choice from the carriers design). */
export const MORSE_TONE_HZ = 600;

/** The intro's soft hum: two low sines, G2 and D3, far below the alert tones. */
export const HUM_HZ: readonly number[] = [98, 147];

/** Ghost Broadcast's test-card tone (off until turned on): A4, far below the alert tones. */
export const TEST_CARD_TONE_HZ = 440;

/** Throws if a tone sequence would come near an alert frequency. Every synthesiser calls this first. */
export function assertSafeTones(steps: readonly ToneStep[]): readonly ToneStep[] {
  const bad = steps.find((step) => isForbiddenTone(step.hz));
  if (bad) throw new Error(`Refusing to play ${bad.hz} Hz: too close to an emergency alert tone`);
  return steps;
}
