// Browser audio for the sound carrier: play a telegram (original chime, then ggwave data) and
// listen on the microphone. The microphone is opened only while the Listen screen asks for it.
import { createModem, loadGGWave, modemFrom } from '../../core/carriers/sound/modem.ts';
import { assertSafeTones, SIGN_ON_CHIME } from '../../core/carriers/sound/tones.ts';

type AudioContextCtor = typeof AudioContext;

/**
 * Close an audio context. Closing one twice rejects with InvalidStateError, which surfaced as an
 * uncaught promise error when a stop ran twice (QA pass, 2026-12-04), so a second close is ignored.
 */
export function closeAudio(ctx: AudioContext): void {
  if (ctx.state === 'closed') return;
  ctx.close().catch(() => undefined);
}

export function audioContext(): AudioContext {
  const Ctor: AudioContextCtor | undefined =
    globalThis.AudioContext ?? (globalThis as unknown as { webkitAudioContext?: AudioContextCtor }).webkitAudioContext;
  if (!Ctor) throw new Error('This browser has no Web Audio support.');
  return new Ctor();
}

function scheduleChime(ctx: AudioContext, start: number): number {
  let t = start;
  for (const step of assertSafeTones(SIGN_ON_CHIME)) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = step.hz;
    const end = t + step.ms / 1000;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.25, t + 0.015);
    gain.gain.setValueAtTime(0.25, end - 0.03);
    gain.gain.linearRampToValueAtTime(0, end);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(end);
    t = end + 0.04;
  }
  return t;
}

/** Play Ghost Signal's original sign-on chime (setup test, never an alert tone). */
export async function playChime(): Promise<void> {
  const ctx = audioContext();
  await ctx.resume();
  const end = scheduleChime(ctx, ctx.currentTime + 0.05);
  await new Promise((done) => window.setTimeout(done, Math.max(0, (end - ctx.currentTime) * 1000) + 150));
  await ctx.close();
}

/** Schedule on/off tone segments (Morse) at `hz`, after the alert-tone guard. Returns the end time. */
export function scheduleTone(ctx: AudioContext, segments: readonly { on: boolean; ms: number }[], start: number, hz: number): number {
  assertSafeTones([{ hz, ms: 1 }]);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.value = hz;
  gain.gain.setValueAtTime(0, start);
  let t = start;
  for (const segment of segments) {
    const end = t + segment.ms / 1000;
    if (segment.on) {
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.2, t + 0.006);
      gain.gain.setValueAtTime(0.2, Math.max(t + 0.006, end - 0.006));
      gain.gain.linearRampToValueAtTime(0, end);
    }
    t = end;
  }
  osc.connect(gain).connect(ctx.destination);
  osc.start(start);
  osc.stop(t + 0.05);
  return t;
}

export type SendPhase = 'chime' | 'data';

/** Play one frame: the original chime, a short gap, then the ggwave data. Resolves when done. */
export async function playFrame(bytes: Uint8Array, onPhase?: (phase: SendPhase) => void): Promise<void> {
  const ctx = audioContext();
  await ctx.resume();
  try {
    const modem = await createModem(ctx.sampleRate);
    const samples = modem.encode(bytes, 40);
    modem.free();
    onPhase?.('chime');
    const dataStart = scheduleChime(ctx, ctx.currentTime + 0.05) + 0.3;
    const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
    buffer.getChannelData(0).set(samples);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    const ended = new Promise<void>((resolve) => {
      source.onended = () => resolve();
    });
    source.start(dataStart);
    window.setTimeout(() => onPhase?.('data'), Math.max(0, (dataStart - ctx.currentTime) * 1000));
    await ended;
  } finally {
    await ctx.close();
  }
}

/** Seconds of quiet between frames, so the listener's decoder can reset. */
const FRAME_GAP_SECONDS = 0.4;

/**
 * Play several frames in one go (a swap's carousel): the original chime once, then each frame with
 * a short gap. `onFrame` reports the frame now playing. Resolves when done, or early if `signal` aborts.
 */
export async function playFrames(frames: readonly Uint8Array[], onFrame?: (index: number) => void, signal?: AbortSignal): Promise<void> {
  if (frames.length === 0 || signal?.aborted) return;
  const ctx = audioContext();
  await ctx.resume();
  const timers: number[] = [];
  try {
    const modem = await createModem(ctx.sampleRate);
    const parts = frames.map((frame) => modem.encode(frame, 40));
    modem.free();
    const gap = Math.round(ctx.sampleRate * FRAME_GAP_SECONDS);
    const buffer = ctx.createBuffer(1, parts.reduce((n, part) => n + part.length + gap, 0), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    const starts: number[] = [];
    let at = 0;
    for (const part of parts) {
      starts.push(at / ctx.sampleRate);
      data.set(part, at);
      at += part.length + gap;
    }
    const dataStart = scheduleChime(ctx, ctx.currentTime + 0.05) + 0.3;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    const ended = new Promise<void>((resolve) => {
      source.onended = () => resolve();
    });
    const stop = () => {
      try {
        source.stop();
      } catch {
        // already stopped
      }
    };
    signal?.addEventListener('abort', stop, { once: true });
    starts.forEach((start, i) => timers.push(window.setTimeout(() => onFrame?.(i), Math.max(0, (dataStart + start - ctx.currentTime) * 1000))));
    source.start(dataStart);
    await ended;
    signal?.removeEventListener('abort', stop);
  } finally {
    timers.forEach((id) => window.clearTimeout(id));
    await ctx.close();
  }
}

/** Run bytes through the modem in memory, as a second phone would hear them, for a one-device test. */
export async function loopback(bytes: Uint8Array): Promise<Uint8Array | null> {
  const sender = await createModem(48000);
  const receiver = await createModem(48000);
  try {
    return receiver.decodeAll(sender.encode(bytes, 40)).at(-1) ?? null;
  } finally {
    sender.free();
    receiver.free();
  }
}

export interface Listener {
  stop(): void;
}

export async function listen(onFrame: (bytes: Uint8Array) => void, onLevel: (level: number) => void): Promise<Listener> {
  if (!globalThis.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    throw new Error('The microphone needs a secure page (https:// or localhost).');
  }
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  });
  const ctx = audioContext();
  await ctx.resume();
  const gg = await loadGGWave();
  let modem = modemFrom(gg, ctx.sampleRate);
  const source = ctx.createMediaStreamSource(stream);
  const processor = ctx.createScriptProcessor(1024, 1, 1);
  let stopped = false;
  processor.onaudioprocess = (event) => {
    if (stopped) return;
    const input = event.inputBuffer.getChannelData(0);
    let sum = 0;
    for (let i = 0; i < input.length; i++) sum += input[i]! * input[i]!;
    onLevel(Math.min(1, Math.sqrt(sum / input.length) * 6));
    const bytes = modem.decode(new Float32Array(input));
    if (bytes) {
      onFrame(bytes);
      // onFrame may have stopped the listener (the Mailbag stops once it hears a page list): then the
      // decoder is already freed, and a new one would never be.
      if (stopped) return;
      // A fresh decoder after each message, so no state carries into the next one.
      modem.free();
      modem = modemFrom(gg, ctx.sampleRate);
    }
  };
  source.connect(processor);
  processor.connect(ctx.destination);
  return {
    // Safe to call more than once: the microphone, the decoder and the context are released once.
    stop() {
      if (stopped) return;
      stopped = true;
      processor.onaudioprocess = null;
      processor.disconnect();
      source.disconnect();
      stream.getTracks().forEach((track) => track.stop());
      modem.free();
      closeAudio(ctx);
    },
  };
}
