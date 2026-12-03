// Morse beacon: ITU-R M.1677 code table and PARIS timing (dot = 1200 / wpm ms).
// Screen flashes default to 5 wpm and are capped so they never exceed 3 flashes per second.

const TABLE: Readonly<Record<string, string>> = {
  A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---',
  K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-',
  U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..',
  '0': '-----', '1': '.----', '2': '..---', '3': '...--', '4': '....-', '5': '.....', '6': '-....',
  '7': '--...', '8': '---..', '9': '----.',
  '.': '.-.-.-', ',': '--..--', '?': '..--..', "'": '.----.', '/': '-..-.', '(': '-.--.', ')': '-.--.-',
  ':': '---...', '=': '-...-', '+': '.-.-.', '-': '-....-', '"': '.-..-.', '@': '.--.-.',
};
const REVERSE: Readonly<Record<string, string>> = Object.fromEntries(Object.entries(TABLE).map(([ch, code]) => [code, ch]));

export const MORSE_CHARS = Object.keys(TABLE).join('');
export const MAX_BEACON_CHARS = 40;
export const DEFAULT_FLASH_WPM = 5;
/** At 7 wpm a run of dots flashes 2.9 times a second; 7.2 wpm would reach 3. */
export const MAX_FLASH_WPM = 7;
export const LOOP_SECONDS = 30;

export function isMorseText(text: string): boolean {
  return [...text.toUpperCase()].every((ch) => ch === ' ' || ch in TABLE);
}

/** Text to Morse words: each word is a list of letter codes. Unsupported characters are dropped. */
export function toMorse(text: string): string[][] {
  return text
    .toUpperCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => [...word].map((ch) => TABLE[ch]).filter((code): code is string => code !== undefined))
    .filter((word) => word.length > 0);
}

export function fromMorse(words: readonly (readonly string[])[]): string {
  return words.map((word) => word.map((code) => REVERSE[code] ?? '?').join('')).join(' ');
}

export function toMorseString(text: string): string {
  return toMorse(text)
    .map((word) => word.join(' '))
    .join(' / ');
}

export interface Segment {
  readonly on: boolean;
  readonly ms: number;
}

export function dotMs(wpm: number): number {
  return 1200 / wpm;
}

/** On/off timing for a message, ending with a word gap so loops stay readable. */
export function timing(text: string, wpm: number): Segment[] {
  const dot = dotMs(wpm);
  const segments: Segment[] = [];
  const off = (units: number) => {
    const last = segments.at(-1);
    if (last && !last.on) segments[segments.length - 1] = { on: false, ms: last.ms + units * dot };
    else segments.push({ on: false, ms: units * dot });
  };
  for (const word of toMorse(text)) {
    word.forEach((code, letterIndex) => {
      if (letterIndex > 0) off(3);
      [...code].forEach((symbol, symbolIndex) => {
        if (symbolIndex > 0) off(1);
        segments.push({ on: true, ms: (symbol === '.' ? 1 : 3) * dot });
      });
    });
    off(7);
  }
  return segments;
}

export interface FlashOptions {
  readonly wpm?: number;
  /** The user asked for a faster flash. It is still capped below 3 flashes per second. */
  readonly optIn?: boolean;
}

/** Clamp the requested speed for screen and torch flashes. */
export function flashWpm(options: FlashOptions = {}): number {
  const requested = options.wpm ?? DEFAULT_FLASH_WPM;
  const cap = options.optIn ? MAX_FLASH_WPM : DEFAULT_FLASH_WPM;
  return Math.max(1, Math.min(requested, cap));
}

export function flashSchedule(text: string, options: FlashOptions = {}): Segment[] {
  return timing(text, flashWpm(options));
}

/** The most flash onsets in any 1-second window of a schedule (looped once, to cover the seam). */
export function maxFlashesPerSecond(segments: readonly Segment[]): number {
  const onsets: number[] = [];
  let t = 0;
  for (let pass = 0; pass < 2; pass++) {
    for (const segment of segments) {
      if (segment.on) onsets.push(t);
      t += segment.ms;
    }
  }
  let best = 0;
  let start = 0;
  for (let end = 0; end < onsets.length; end++) {
    while (onsets[end]! - onsets[start]! >= 1000) start++;
    best = Math.max(best, end - start + 1);
  }
  return best;
}
