// Read aloud with the Web Speech API, preferring a voice that works offline (localService).
export interface SpeakOptions {
  readonly onLine?: (index: number) => void;
  readonly onDone?: () => void;
  readonly rate?: number;
}

export function canSpeak(): boolean {
  return typeof globalThis.speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined';
}

/** Speak each line in turn. Returns false when this device has no speech synthesis. */
export function speakLines(lines: readonly string[], options: SpeakOptions = {}): boolean {
  if (!canSpeak() || lines.length === 0) return false;
  const synth = globalThis.speechSynthesis;
  synth.cancel();
  const voice = synth.getVoices().find((v) => v.localService && v.lang.toLowerCase().startsWith('en'));
  lines.forEach((line, index) => {
    const utterance = new SpeechSynthesisUtterance(line);
    if (voice) utterance.voice = voice;
    utterance.rate = options.rate ?? 0.9;
    utterance.onstart = () => options.onLine?.(index);
    if (index === lines.length - 1) utterance.onend = () => options.onDone?.();
    synth.speak(utterance);
  });
  return true;
}

export function stopSpeaking(): void {
  if (canSpeak()) globalThis.speechSynthesis.cancel();
}
