// Read On Air: pacing and venue tips for reading a page's script aloud.
export type Venue = 'radio' | 'phone' | 'loudspeaker' | 'station';

export const VENUES: readonly { id: Venue; label: string; tip: string }[] = [
  { id: 'radio', label: 'Walkie-talkie or CB radio', tip: 'Press to talk, wait one second, then speak. Say "Over" when you finish.' },
  { id: 'phone', label: 'Phone call to a relative', tip: 'Read slowly and ask them to repeat the shelter code back to you.' },
  { id: 'loudspeaker', label: 'Loudspeaker at the shelter', tip: 'Face the crowd, read every line twice and pause between lines.' },
  { id: 'station', label: 'Community radio station', tip: 'Read the whole script, then repeat it every 15 minutes.' },
];

/** Speaking time at a slow, clear pace of 2.2 words a second. */
export function paceSeconds(lines: readonly string[]): number {
  const words = lines.join(' ').split(/\s+/).filter(Boolean).length;
  return Math.round(words / 2.2);
}

/** A level in dBFS from microphone samples, and what to tell the reader. */
export function levelOf(samples: ArrayLike<number>): { db: number; advice: string } {
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i]! * samples[i]!;
  const rms = Math.sqrt(sum / Math.max(1, samples.length));
  const db = rms > 0 ? Math.max(-60, Math.round(20 * Math.log10(rms))) : -60;
  const advice = db > -5 ? 'Too loud: move the phone further away.' : db < -30 ? 'Too quiet: speak up a little.' : 'Good level. Keep the phone a hand away from your mouth.';
  return { db, advice };
}
